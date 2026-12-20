#!/usr/bin/env node
/**
 * Verification script. Usage:
 *   npm run build && npm start        (in one terminal)
 *   node scripts/verify.mjs [baseUrl]  (default http://localhost:3000)
 *
 * Acts like a browser: keeps the `wrt_state` cookie between calls.
 */
const BASE = (process.argv[2] || process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");

let passed = 0;
let failed = 0;
const jar = new Map();

function storeCookies(res) {
  for (const line of res.headers.getSetCookie?.() ?? []) {
    const [pair] = line.split(";");
    const i = pair.indexOf("=");
    const name = pair.slice(0, i).trim();
    const value = pair.slice(i + 1).trim();
    if (/max-age=0/i.test(line) || value === "") jar.delete(name);
    else jar.set(name, value);
  }
}

async function call(method, path, body, { cookies = true, redirect = "follow" } = {}) {
  const headers = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (cookies && jar.size) headers.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect,
  });
  storeCookies(res);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { status: res.status, json, text, headers: res.headers };
}

function check(name, ok, detail = "") {
  if (ok) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}${detail ? `\n        ${detail}` : ""}`);
  }
}

async function main() {
  console.log(`Verifying ${BASE}\n`);

  console.log("Reset");
  const reset = await call("POST", "/api/demo/reset");
  check("POST /api/demo/reset returns 200", reset.status === 200, `status ${reset.status}`);

  console.log("\nToken isolation");
  const hilux = await call("GET", "/api/jobs/tok-hilux-842");
  const body = hilux.text;
  check("GET /api/jobs/tok-hilux-842 returns 200", hilux.status === 200, `status ${hilux.status}`);
  check("returns the Hilux job", hilux.json?.job?.token === "tok-hilux-842" && hilux.json?.job?.rego === "842-KLM");
  check(
    "leaks no other jobs, customers or staff data",
    !/tok-cx5|tok-ranger|Sarah|Mitchell|Dave|Kowalski|319-VPR|504-BGT|0421|0438|"jobs"/.test(body),
    body.slice(0, 200),
  );
  check("response is a single job object (not a list)", !Array.isArray(hilux.json?.job) && !("jobs" in (hilux.json ?? {})));

  const bad = await call("GET", "/api/jobs/invalid-token-999");
  check("GET /api/jobs/invalid-token-999 returns 404", bad.status === 404, `status ${bad.status}`);
  check('404 body is { error: "Tracking link not found" }', bad.json?.error === "Tracking link not found", bad.text);

  const cross = await call("POST", "/api/jobs/tok-cx5-319/approve", { itemId: "item-hilux-brakes", decision: "approved" });
  check("POST /api/jobs/tok-cx5-319/approve with Hilux item returns 403/404", cross.status === 403 || cross.status === 404, `status ${cross.status}`);
  const stillPending = await call("GET", "/api/jobs/tok-hilux-842");
  check(
    "cross-job attempt did NOT change the Hilux item",
    stillPending.json?.job?.items?.[0]?.status === "pending" && stillPending.json?.job?.stage === "Awaiting Approval",
  );
  const unknownTok = await call("POST", "/api/jobs/nope/approve", { itemId: "item-hilux-brakes", decision: "approved" });
  check("approve on unknown token returns 404", unknownTok.status === 404, `status ${unknownTok.status}`);
  const badDecision = await call("POST", "/api/jobs/tok-hilux-842/approve", { itemId: "item-hilux-brakes", decision: "maybe" });
  check("invalid decision returns 400", badDecision.status === 400, `status ${badDecision.status}`);

  console.log("\nTranslator");
  const tr = await call("POST", "/api/translate", { shorthand: "front pads 2mm, rotors scored" });
  const plain = tr.json?.plainEnglish ?? "";
  check("POST /api/translate returns 200", tr.status === 200, `status ${tr.status}`);
  check("returns a plain-English explanation", plain.length > 60 && /brake pads/i.test(plain) && /2mm/.test(plain), plain);
  check("contains no dollar amounts", !/\$|\bAUD\b|\bdollars?\b/i.test(tr.text), tr.text);
  const trPrice = await call("POST", "/api/translate", { shorthand: "front pads 2mm, rotors scored, price $999 A$1,200" });
  check(
    "ignores any price typed into the shorthand",
    trPrice.status === 200 && !/\$|999|1,?200/.test(trPrice.json?.plainEnglish ?? "") && trPrice.json?.ignoredPricing === true,
    trPrice.text,
  );
  for (const s of ["drive belt cracked, tensioner noisy", "top radiator hose weeping at clamp", "battery failed load test 280CCA, terminals corroded"]) {
    const r = await call("POST", "/api/translate", { shorthand: s });
    check(`translates "${s}"`, r.status === 200 && r.json?.recognised === true && !/\$/.test(r.text), r.text);
  }

  console.log("\nApproval flow");
  const ok = await call("POST", "/api/jobs/tok-hilux-842/approve", { itemId: "item-hilux-brakes", decision: "approved" });
  check("POST /api/jobs/tok-hilux-842/approve returns 200", ok.status === 200, `status ${ok.status} ${ok.text}`);
  const item = ok.json?.job?.items?.find((i) => i.id === "item-hilux-brakes");
  check("item is approved with an AEST timestamp", item?.status === "approved" && /^\d{2}-\d{2}-\d{4} \d{2}:\d{2} AEST$/.test(item?.respondedAt ?? ""), JSON.stringify(item));
  check("stage advanced to Repairing", ok.json?.job?.stage === "Repairing", ok.json?.job?.stage);
  const after = await call("GET", "/api/jobs/tok-hilux-842");
  check("state persists across requests (cookie store)", after.json?.job?.stage === "Repairing" && after.json?.job?.items?.[0]?.status === "approved");
  const again = await call("POST", "/api/jobs/tok-hilux-842/approve", { itemId: "item-hilux-brakes", decision: "declined" });
  check("a decided item cannot be changed again (409)", again.status === 409, `status ${again.status}`);
  const cookie = jar.get("wrt_state") ?? "";
  check(`wrt_state cookie stays compact (${cookie.length} bytes < 3500)`, cookie.length > 0 && cookie.length < 3500);

  console.log("\nStaff endpoints");
  const staff = await call("GET", "/api/staff/jobs");
  check("GET /api/staff/jobs lists all 3 seeded jobs", staff.status === 200 && staff.json?.jobs?.length === 3, staff.text.slice(0, 120));

  const created = await call("POST", "/api/staff/jobs", {
    customer: "Priya Nair", phone: "0400 111 222", year: 2018, make: "Subaru", model: "Outback",
    rego: "111-ABC", service: "Brake inspection", basePrice: 150,
  });
  const nj = created.json?.job;
  check("POST /api/staff/jobs creates a job with a unique tok- token", created.status === 201 && /^tok-[a-z0-9]{6,}$/.test(nj?.token ?? ""), created.text);

  const stage = await call("PATCH", `/api/staff/jobs/${nj?.id}`, { stage: "Diagnosing" });
  check("PATCH /api/staff/jobs/[id] advances the stage", stage.status === 200 && stage.json?.job?.stage === "Diagnosing", stage.text);

  const extra = await call("POST", `/api/staff/jobs/${nj?.id}/extra-work`, {
    photo: "coolant-hose", note: "top radiator hose weeping at clamp", plain: "The top radiator hose is weeping coolant.", price: 220,
  });
  check("POST /api/staff/jobs/[id]/extra-work stores the mechanic's exact price", extra.status === 201 && extra.json?.job?.items?.[0]?.price === 220, extra.text);
  check("...and moves the job to Awaiting Approval", extra.json?.job?.stage === "Awaiting Approval");

  const mine = await call("GET", `/api/jobs/${nj?.token}`);
  check("new job's token returns only that job", mine.status === 200 && mine.json?.job?.rego === "111-ABC" && !/842-KLM|Henderson/.test(mine.text));
  const crossNew = await call("POST", `/api/jobs/${nj?.token}/approve`, { itemId: "item-cx5-belt", decision: "approved" });
  check("new job cannot approve another job's item", crossNew.status === 403 || crossNew.status === 404, `status ${crossNew.status}`);
  const noPrice = await call("POST", `/api/staff/jobs/${nj?.id}/extra-work`, { photo: "coolant-hose", note: "x", plain: "y" });
  check("extra work without a mechanic-set price is rejected (400)", noPrice.status === 400, `status ${noPrice.status}`);

  console.log("\nPages & personalisation");
  const root = await call("GET", "/?shop=Bayside+Mechanical&suburb=Wynnum,+QLD", undefined, { redirect: "manual" });
  const loc = root.headers.get("location") ?? "";
  check("/ redirects to /track/tok-hilux-842", [307, 308].includes(root.status) && loc.includes("/track/tok-hilux-842"), `${root.status} ${loc}`);
  const q = new URL(loc, BASE).searchParams;
  check("redirect preserves ?shop=&suburb=", q.get("shop") === "Bayside Mechanical" && q.get("suburb") === "Wynnum, QLD", loc);
  for (const path of ["/track/tok-hilux-842", "/mechanic", "/board", "/owner"]) {
    const r = await call("GET", `${path}?shop=Bayside+Mechanical&suburb=Wynnum,+QLD`, undefined, { cookies: false });
    check(`GET ${path} renders (200)`, r.status === 200, `status ${r.status}`);
  }
  for (const f of ["brake-rotor", "serpentine-belt", "coolant-hose", "battery-terminal"]) {
    const r = await call("GET", `/images/${f}.svg`, undefined, { cookies: false });
    check(`/images/${f}.svg served as SVG`, r.status === 200 && /image\/svg\+xml/.test(r.headers.get("content-type") ?? "") && r.text.includes("<svg"));
  }
  const home = await call("GET", "/track/tok-hilux-842", undefined, { cookies: false });
  check("pages never contain a personal email address", !/gmail\.com/i.test(home.text));

  console.log("\nReset");
  const reset2 = await call("POST", "/api/demo/reset");
  const clean = await call("GET", "/api/jobs/tok-hilux-842");
  check(
    "Reset Demo restores the seeded Hilux job",
    reset2.status === 200 && clean.json?.job?.stage === "Awaiting Approval" && clean.json?.job?.items?.[0]?.status === "pending",
  );
  const gone = await call("GET", `/api/jobs/${nj?.token}`);
  check("Reset Demo removes jobs created during the session", gone.status === 404, `status ${gone.status}`);

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error("\nCould not reach the server. Is `npm start` running?\n", e.message);
  process.exit(2);
});
