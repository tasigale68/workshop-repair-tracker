"use client";

import { useEffect } from "react";

/** Fire-and-forget open beacon. Never affects the demo page. */
export default function OpenTracker({ token }: { token: string }) {
  useEffect(() => {
    try {
      const path = window.location.pathname + window.location.search;
      if (!path.startsWith("/track/")) return;
      // Guard against React double-mount / quick re-renders in the same tab.
      const guardKey = "wrt_open_sent:" + path;
      const last = Number(sessionStorage.getItem(guardKey) ?? 0);
      if (Date.now() - last < 3000) return;
      sessionStorage.setItem(guardKey, String(Date.now()));

      let sid = localStorage.getItem("wrt_visitor");
      if (!sid) {
        sid = crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
        localStorage.setItem("wrt_visitor", sid);
      }
      const payload = JSON.stringify({
        path,
        referrer: document.referrer || null,
        session_id: sid,
        token,
        test: new URLSearchParams(window.location.search).get("wrt_test") === "1",
      });
      const blob = new Blob([payload], { type: "application/json" });
      const sent = navigator.sendBeacon ? navigator.sendBeacon("/api/track-open", blob) : false;
      if (!sent) {
        void fetch("/api/track-open", {
          method: "POST",
          body: payload,
          headers: { "Content-Type": "application/json" },
          keepalive: true,
        }).catch(() => {});
      }
    } catch {
      /* storage blocked etc: skip silently */
    }
  }, [token]);
  return null;
}
