/**
 * Deterministic Australian-English mechanic-shorthand translator.
 *
 * Hard rule: this module NEVER reads, outputs or alters pricing. Any dollar
 * amounts in the input are stripped before parsing and reported only as a flag.
 */

export interface TranslateResult {
  plainEnglish: string;
  findings: string[];
  recognised: boolean;
  ignoredPricing: boolean;
  pricing: "untouched";
}

const PRICE_PATTERNS: RegExp[] = [
  /\b(?:A?\$|AUD\s?)\s*\d[\d,]*(?:\.\d+)?/gi,
  /\b\d[\d,]*(?:\.\d+)?\s*(?:dollars?|bucks|aud)\b/gi,
  /\b(?:price|quote|cost|total)\s*[:=-]?\s*\d[\d,]*(?:\.\d+)?/gi,
];

export function stripPricing(input: string): { text: string; stripped: boolean } {
  let text = input;
  let stripped = false;
  for (const re of PRICE_PATTERNS) {
    text = text.replace(re, () => {
      stripped = true;
      return " ";
    });
  }
  // Any stray currency symbol left over is removed too.
  if (/[$]/.test(text)) {
    stripped = true;
    text = text.replace(/\$/g, " ");
  }
  return { text: text.replace(/\s{2,}/g, " ").trim(), stripped };
}

interface Rule {
  test: (t: string) => boolean;
  say: (t: string) => string;
}

const has = (t: string, ...words: RegExp[]) => words.some((w) => w.test(t));
const mm = (t: string, near: RegExp): number | null => {
  const m = new RegExp(`${near.source}[^\\d]{0,14}(\\d+(?:\\.\\d+)?)\\s*mm`, "i").exec(t);
  if (m) return parseFloat(m[1]);
  const m2 = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*mm[^,;.]{0,14}${near.source}`, "i").exec(t);
  return m2 ? parseFloat(m2[1]) : null;
};
const axle = (t: string) => (/\brear\b/i.test(t) ? "rear" : /\bfront\b|\bfr\b/i.test(t) ? "front" : "");
const the = (a: string, word: string) => (a ? `${a} ${word}` : word);

const RULES: Rule[] = [
  {
    test: (t) => has(t, /\bpads?\b/i),
    say: (t) => {
      const a = axle(t);
      const thick = mm(t, /pads?/i);
      if (thick !== null) {
        const state =
          thick <= 3
            ? "worn down to the minimum safe limit, with the metal backing close to touching the disc"
            : thick <= 5
              ? "getting low and close to the minimum safe limit"
              : "wearing down";
        return `Your ${the(a, "brake pads")} are only ${thick}mm thick (new pads start at around 10 to 12mm), so they are ${state}`;
      }
      return `Your ${the(a, "brake pads")} are worn and need replacing so your car keeps stopping safely`;
    },
  },
  {
    test: (t) => has(t, /\brotors?\b/i, /\bdiscs?\b/i),
    say: (t) => {
      const bits: string[] = [];
      if (/scor(ed|ing)|grooved?/i.test(t)) bits.push("deep grooves");
      if (/lipped|lip\b/i.test(t)) bits.push("a raised lip around the edge");
      if (/warp(ed)?|pulsat/i.test(t)) bits.push("warping that causes shuddering when you brake");
      if (/crack(ed)?/i.test(t)) bits.push("cracks");
      if (/rust(ed|y)?|pitted/i.test(t)) bits.push("rust pitting");
      const detail = bits.length ? ` have ${listJoin(bits)}` : " are worn beyond their service limit";
      return `The brake ${/\bdiscs\b/i.test(t) ? "discs" : "rotors"}${detail}, which reduces braking grip and wears new pads out quickly`;
    },
  },
  {
    test: (t) => has(t, /\b(?:serpentine|drive|fan|aux(?:iliary)?|accessory)?\s*belt\b/i) && !/\b(?:timing|seat)\s*belt\b/i.test(t),
    say: (t) => {
      const bits: string[] = [];
      if (/crack(ed|ing|s)?/i.test(t)) bits.push("visible cracks");
      if (/glaz(ed|ing)/i.test(t)) bits.push("a shiny, glazed surface that slips");
      if (/fray(ed|ing)/i.test(t)) bits.push("frayed edges");
      if (/worn|perished|stretch/i.test(t)) bits.push("general wear");
      const detail = bits.length ? ` has ${listJoin(bits)}` : " is worn";
      return `The engine drive belt${detail}. If it snaps you can lose power steering and battery charging without warning`;
    },
  },
  {
    test: (t) => has(t, /\btensioner\b/i, /\bidler\b/i, /\bpulley\b/i),
    say: (t) =>
      /noisy|noise|rattl|squeal|chirp|whin|bearing/i.test(t)
        ? "The belt tensioner pulley is noisy, which means its bearing is wearing out and should be replaced with the belt"
        : "The belt tensioner needs replacing so the new belt stays at the right tension",
  },
  {
    test: (t) => has(t, /\bhoses?\b/i),
    say: (t) => {
      const which = /top|upper/i.test(t) ? "top radiator hose" : /bottom|lower/i.test(t) ? "bottom radiator hose" : /heater/i.test(t) ? "heater hose" : "coolant hose";
      const bits: string[] = [];
      if (/weep(ing|s)?|seep(ing)?/i.test(t)) bits.push("is weeping coolant");
      else if (/leak(ing|s)?/i.test(t)) bits.push("is leaking coolant");
      if (/clamp/i.test(t)) bits.push("around the clamp");
      if (/swollen|soft|spongy/i.test(t)) bits.push("and has gone soft and swollen");
      if (/perish(ed)?|crack(ed)?|split/i.test(t)) bits.push("and is perished or cracked");
      const detail = bits.length ? bits.join(" ") : "is showing signs of wear";
      return `The ${which} ${detail}. Left alone it can burst and cause the engine to overheat`;
    },
  },
  {
    test: (t) => has(t, /\bcoolant\b/i, /\bradiator\b/i) && !/\bhoses?\b/i.test(t),
    say: (t) =>
      /low|top(ped)?\s*up|leak|weep/i.test(t)
        ? "Your coolant level is low or leaking, which risks the engine overheating"
        : /dirty|rusty|contaminat|sludge/i.test(t)
          ? "Your coolant is dirty and has lost its protection, so the cooling system should be flushed and refilled"
          : "Your cooling system needs attention to keep the engine at a safe temperature",
  },
  {
    test: (t) => has(t, /\bbattery\b/i, /\bcca\b/i, /\bload test\b/i),
    say: (t) => {
      const cca = /(\d{2,4})\s*cca/i.exec(t);
      const fail = /fail(ed)?|weak|dead|poor|low/i.test(t);
      let s = fail
        ? "Your battery failed its load test, so it may not start the car reliably, especially on a cold morning"
        : "Your battery is showing signs of age and should be checked";
      if (cca) s += ` (it delivered only ${cca[1]} cold cranking amps, well under what it should)`;
      return s;
    },
  },
  {
    test: (t) => has(t, /\bterminals?\b/i) || (/corrod/i.test(t) && /batt|terminal/i.test(t)),
    say: () =>
      "The battery terminals are corroded, which chokes the electrical flow and can cause hard starting or flat batteries",
  },
  {
    test: (t) => has(t, /\bshocks?\b/i, /\bstruts?\b/i, /\bdampers?\b/i),
    say: (t) => {
      const w = /\bstruts?\b/i.test(t) ? "struts" : "shock absorbers";
      return /leak|weep|oil|seep/i.test(t)
        ? `Your ${the(axle(t), w)} are leaking oil, so they no longer control the bounce of the car and handling and braking suffer`
        : `Your ${the(axle(t), w)} are worn, which makes the ride bouncy and can lengthen braking distances`;
    },
  },
  {
    test: (t) => has(t, /\bbush(es|ing|ings)?\b/i),
    say: (t) =>
      /split|crack|perish|torn|worn|play/i.test(t)
        ? "The suspension bushes are split or worn, which causes clunking noises and sloppy steering"
        : "The suspension bushes need attention to keep steering tight and tyres wearing evenly",
  },
  {
    test: (t) => has(t, /\btyres?\b/i, /\btires?\b/i, /\btread\b/i),
    say: (t) => {
      const depth = mm(t, /tread|tyres?|tires?/i);
      if (depth !== null) {
        return depth <= 1.5
          ? `Your tyre tread is down to ${depth}mm, at or below the legal minimum of 1.5mm, so the tyres need replacing before they are unsafe in the wet`
          : `Your tyre tread is down to ${depth}mm and getting close to the legal minimum of 1.5mm, which reduces wet-weather grip`;
      }
      return "Your tyres are worn and need replacing for safe grip, especially in the wet";
    },
  },
  {
    test: (t) => has(t, /\boil\s*leak/i, /\brocker\s*cover\b/i, /\bvalve\s*cover\b/i, /\bsump\b/i, /\bgasket\b/i),
    say: (t) => {
      const where = /rocker|valve cover/i.test(t) ? "rocker cover gasket" : /sump/i.test(t) ? "sump gasket" : /rear main/i.test(t) ? "rear main seal" : "engine";
      return `There is an oil leak from the ${where}. It is dirtying the engine bay and, if it keeps going, can leave the engine low on oil`;
    },
  },
  {
    test: (t) => has(t, /\balternator\b/i),
    say: (t) =>
      /not charging|low output|weak|fail(ed|ing)?|dead/i.test(t)
        ? "The alternator is not charging properly, so the battery will keep going flat and the car can stall"
        : /bearing|noisy|noise|whin/i.test(t)
          ? "The alternator bearing is noisy and wearing out, and it should be replaced before it stops charging the battery"
          : "The alternator needs attention so your battery keeps charging",
  },
  {
    test: (t) => has(t, /\bwheel\s*bearings?\b/i),
    say: () => "A wheel bearing is worn and humming, which gets louder over time and can eventually let the wheel loosen",
  },
  {
    test: (t) => has(t, /\bcv\s*boots?\b/i, /\bcv\s*joints?\b/i),
    say: () => "A CV boot is split and leaking grease, which will destroy the CV joint if it is not fixed soon",
  },
  {
    test: (t) => has(t, /\bball\s*joints?\b/i, /\btie\s*rod\b/i, /\btrack\s*rod\b/i),
    say: () => "A steering or suspension joint has play in it, which affects steering accuracy and tyre wear and is a safety item",
  },
  {
    test: (t) => has(t, /\bbrake\s*fluid\b/i),
    say: () => "Your brake fluid is due for replacement. It absorbs moisture over time, which weakens braking under heavy use",
  },
  {
    test: (t) => has(t, /\bspark\s*plugs?\b/i),
    say: () => "The spark plugs are worn, which can cause rough running and higher fuel use",
  },
  {
    test: (t) => has(t, /\bair\s*filter\b/i),
    say: () => "The air filter is clogged and restricting airflow, which can reduce performance and fuel economy",
  },
];

function listJoin(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function translateShorthand(input: string): TranslateResult {
  const { text, stripped } = stripPricing(String(input ?? "").slice(0, 400));
  const clean = text.replace(/\s+/g, " ").trim();
  const findings: string[] = [];
  for (const rule of RULES) {
    if (rule.test(clean)) findings.push(cap(rule.say(clean)));
  }

  let body: string;
  if (findings.length) {
    body = findings.map((f) => `${f}.`).join(" ");
    body += " Getting this done today keeps your vehicle safe on the road and avoids a bigger repair later.";
  } else if (clean) {
    body = `While inspecting your vehicle, your mechanic noted: "${clean}". They recommend attending to this today to keep your vehicle safe and reliable and to avoid a bigger repair later.`;
  } else {
    body = "";
  }
  return {
    plainEnglish: sanitiseOutput(body),
    findings: findings.map(sanitiseOutput),
    recognised: findings.length > 0,
    ignoredPricing: stripped,
    pricing: "untouched",
  };
}

/** Belt and braces: the output can never contain a currency amount. */
function sanitiseOutput(s: string): string {
  return s.replace(/\$/g, "").replace(/\bAUD\b/gi, "");
}
