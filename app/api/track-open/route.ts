import { json } from "@/lib/api";
import { buildOpenRow, insertOpen } from "@/lib/opens";

export const dynamic = "force-dynamic";

/** Records one open of a /track/* demo link (sent by the browser via sendBeacon/fetch). */
export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    const text = await req.text();
    if (text) {
      const b = JSON.parse(text);
      if (b && typeof b === "object" && !Array.isArray(b)) body = b as Record<string, unknown>;
    }
  } catch {
    /* ignore malformed body */
  }
  const path = typeof body.path === "string" ? body.path : null;
  if (!path || !/^\/track\/[^/?#]+/.test(path.split("?")[0])) return json({ ok: false }, 400);
  const row = buildOpenRow(req, {
    path,
    referrer: typeof body.referrer === "string" ? body.referrer : null,
    session_id: typeof body.session_id === "string" ? body.session_id : null,
    source: "client",
    test: body.test === true,
  });
  // Bots that run JS are already recorded once by proxy.ts on the page request.
  if (row.is_bot) return json({ ok: true, skipped: 'bot' });
  const ok = await insertOpen(row);
  return json({ ok }, ok ? 200 : 202);
}
