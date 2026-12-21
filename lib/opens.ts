/**
 * Open tracking for the workshop demo links.
 * Server-only helpers: parse visitor details from Vercel request headers and
 * write/read public.workshop_tracker_opens in Supabase via the REST API
 * (service role key, never exposed to the browser).
 */

export interface OpenRow {
  path: string;
  token: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  latitude: string | null;
  longitude: string | null;
  ip: string | null;
  user_agent: string | null;
  device_type: string | null;
  browser: string | null;
  os: string | null;
  referrer: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  session_id: string | null;
  is_bot: boolean;
  is_test: boolean;
  source: string;
}

const BOT_RE =
  /bot\b|bot\/|bot;|crawl|spider|slurp|preview|facebookexternalhit|facebot|whatsapp|telegram|skypeuripreview|embedly|vkshare|curl\/|wget\/|python-requests|python-urllib|aiohttp|go-http-client|okhttp|java\/|libwww|httpclient|axios\/|node-fetch|undici|headlesschrome|phantomjs|puppeteer|playwright|lighthouse|pagespeed|pingdom|uptimerobot|statuscake|monitor|vercel-screenshot|vercel-favicon|google-inspectiontool|apis-google|mediapartners|feedfetch|bitlybot|duckduckgo|yandex|baiduspider|semrush|ahrefs|mj12bot|dotbot|petalbot|gptbot|chatgpt|claudebot|anthropic|perplexity|ccbot|bytespider|amazonbot|meta-externalagent|applebot|slackbot|twitterbot|linkedinbot|discordbot|pinterest|redditbot|iframely|safelinks|proofpoint|mimecast|barracuda/i;

export function isBotUA(ua: string | null | undefined): boolean {
  if (!ua || !ua.trim()) return true;
  return BOT_RE.test(ua);
}

export function parseUA(ua: string | null | undefined): { device_type: string; browser: string; os: string } {
  const u = ua ?? "";
  if (isBotUA(u)) {
    let name = "Bot";
    const m = u.match(/(facebookexternalhit|Facebot|meta-externalagent|Slackbot|Googlebot|bingbot|Applebot|Twitterbot|LinkedInBot|WhatsApp|TelegramBot|Discordbot|HeadlessChrome|curl|python-requests|GPTBot|ClaudeBot|Google-InspectionTool)/i);
    if (m) name = m[1];
    return { device_type: "bot", browser: name, os: "" };
  }
  let os = "Unknown";
  if (/iPhone|iPad|iPod/i.test(u)) os = "iOS";
  else if (/Android/i.test(u)) os = "Android";
  else if (/Windows NT/i.test(u)) os = "Windows";
  else if (/Mac OS X|Macintosh/i.test(u)) os = "macOS";
  else if (/CrOS/i.test(u)) os = "ChromeOS";
  else if (/Linux/i.test(u)) os = "Linux";

  let device_type = "desktop";
  if (/iPad|Tablet|PlayBook|Silk/i.test(u) || (/Android/i.test(u) && !/Mobile/i.test(u))) device_type = "tablet";
  else if (/Mobi|iPhone|iPod|Android.*Mobile|Windows Phone/i.test(u)) device_type = "mobile";

  let browser = "Other";
  if (/Edg(e|A|iOS)?\//i.test(u)) browser = "Edge";
  else if (/OPR\/|Opera/i.test(u)) browser = "Opera";
  else if (/SamsungBrowser/i.test(u)) browser = "Samsung Internet";
  else if (/Firefox\/|FxiOS/i.test(u)) browser = "Firefox";
  else if (/Chrome\/|CriOS/i.test(u)) browser = "Chrome";
  else if (/Safari\//i.test(u)) browser = "Safari";
  else if (/MSIE|Trident/i.test(u)) browser = "Internet Explorer";
  if (/FBAN|FBAV/i.test(u)) browser = "Facebook app";
  else if (/Instagram/i.test(u)) browser = "Instagram app";
  else if (/LinkedInApp/i.test(u)) browser = "LinkedIn app";
  else if (/GSA\//i.test(u)) browser = "Google app";

  return { device_type, browser, os };
}

const dec = (v: string | null): string | null => {
  if (!v) return null;
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
};

const clip = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const t = v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
  return t || null;
};

export function clientIp(h: Headers): string | null {
  const xff = h.get("x-forwarded-for");
  const ip = h.get("x-real-ip") || (xff ? xff.split(",")[0] : null) || h.get("x-vercel-forwarded-for");
  return clip(ip, 64);
}

/** Build a row from the incoming request. extra carries client-supplied path/referrer/session. */
export function buildOpenRow(
  req: Request,
  extra: { path?: string | null; referrer?: string | null; session_id?: string | null; source: string; test?: boolean },
): OpenRow {
  const h = req.headers;
  const ua = clip(h.get("user-agent"), 500);
  const parsed = parseUA(ua);
  let path = clip(extra.path, 300) ?? "/";
  let search = "";
  const qi = path.indexOf("?");
  if (qi >= 0) {
    search = path.slice(qi + 1);
    path = path.slice(0, qi) || "/";
  }
  const sp = new URLSearchParams(search);
  const seg = path.split("/").filter(Boolean);
  const token = seg[0] === "track" && seg[1] ? clip(seg[1], 80) : null;
  sp.delete("key");
  const test = !!extra.test || sp.get("wrt_test") === "1" || h.get("x-wrt-test") === "1";
  sp.delete("wrt_test");
  const cleanSearch = sp.toString();
  return {
    path: (path + (cleanSearch ? "?" + cleanSearch : "")).slice(0, 300),
    token,
    city: clip(dec(h.get("x-vercel-ip-city")), 120),
    region: clip(h.get("x-vercel-ip-country-region"), 60),
    country: clip(h.get("x-vercel-ip-country"), 10),
    latitude: clip(h.get("x-vercel-ip-latitude"), 30),
    longitude: clip(h.get("x-vercel-ip-longitude"), 30),
    ip: clientIp(h),
    user_agent: ua,
    device_type: parsed.device_type,
    browser: parsed.browser,
    os: parsed.os || null,
    referrer: clip(extra.referrer ?? h.get("referer"), 500),
    utm_source: clip(sp.get("utm_source"), 120),
    utm_medium: clip(sp.get("utm_medium"), 120),
    utm_campaign: clip(sp.get("utm_campaign"), 120),
    session_id: clip(extra.session_id, 80),
    is_bot: isBotUA(ua),
    is_test: test,
    source: extra.source,
  };
}

function sb(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const key =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    DEFAULT_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return { url: url.replace(/\/$/, ""), key };
}

// The publishable key is safe to ship: the table itself is locked to the service role.
// Writes go through workshop_tracker_record_open(); reads need the dashboard key and go
// through workshop_tracker_list_opens(), which checks its SHA-256 inside the database.
const DEFAULT_SUPABASE_URL = "https://rmxntozexivscuqxpxxo.supabase.co";
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_zEyW7VqbWgaq4iYxVVXTug_Z5Ay_Ino";

export async function insertOpen(row: OpenRow): Promise<boolean> {
  const c = sb();
  if (!c) return false;
  try {
    const res = await fetch(c.url + "/rest/v1/rpc/workshop_tracker_record_open", {
      method: "POST",
      headers: {
        apikey: c.key,
        Authorization: "Bearer " + c.key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p: row }),
    });
    if (!res.ok) console.warn("[opens] insert failed", res.status, (await res.text()).slice(0, 200));
    return res.ok;
  } catch (e) {
    console.warn("[opens] insert error", e instanceof Error ? e.message : e);
    return false;
  }
}

export interface StoredOpen extends OpenRow {
  id: string;
  opened_at: string;
}

/** Returns rows, "unauthorised" for a wrong key, or null on failure. */
export async function listOpens(key: string, limit = 3000): Promise<StoredOpen[] | "unauthorised" | null> {
  const c = sb();
  if (!c) return null;
  const res = await fetch(c.url + "/rest/v1/rpc/workshop_tracker_list_opens", {
    method: "POST",
    headers: {
      apikey: c.key,
      Authorization: "Bearer " + c.key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_key: key, p_limit: limit }),
    cache: "no-store",
  });
  if (res.status === 401 || res.status === 403) return "unauthorised";
  if (!res.ok) return null;
  return (await res.json()) as StoredOpen[];
}

