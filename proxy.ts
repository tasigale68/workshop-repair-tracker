import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { buildOpenRow, insertOpen, isBotUA } from "@/lib/opens";

/**
 * Link-preview bots and crawlers (iMessage, WhatsApp, Slack, Facebook, email
 * scanners...) fetch the HTML but never run JavaScript, so the client beacon
 * can't see them. Record those server-side here. Real browsers are recorded by
 * the client beacon (/api/track-open) so each human open is counted once.
 */
export function proxy(request: NextRequest, event: NextFetchEvent) {
  try {
    const ua = request.headers.get("user-agent");
    const isDoc =
      request.method === "GET" &&
      !request.headers.get("rsc") &&
      !request.headers.get("next-router-prefetch") &&
      !/prefetch/i.test(request.headers.get("sec-purpose") ?? request.headers.get("purpose") ?? "");
    if (isDoc && isBotUA(ua)) {
      const url = new URL(request.url);
      const path = url.pathname === "/" ? "/track/tok-hilux-842" + url.search : url.pathname + url.search;
      if (/^\/track\/[^/]+/.test(path)) {
        const row = buildOpenRow(request, { path, source: "server" });
        row.is_bot = true;
        event.waitUntil(insertOpen(row));
      }
    }
  } catch {
    /* never block the page */
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/track/:path*"],
};
