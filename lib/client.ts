"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

export const DEFAULT_SHOP = "Northside Auto & Mechanical";
export const DEFAULT_SUBURB = "Geebung, QLD";
export const DEMO_TOKEN = "tok-hilux-842";
export const REFRESH_EVENT = "wrt:refresh";

const clean = (v: string | null, fallback: string) => {
  const t = (v ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  return t || fallback;
};

export interface Brand {
  shop: string;
  suburb: string;
  /** Query string ("?shop=..&suburb=..") preserving exactly what the visitor arrived with. */
  qs: string;
  /** Build an internal link that keeps the personalisation. */
  href: (path: string) => string;
  /** Absolute customer tracking URL (always explicit shop + suburb). */
  trackUrl: (token: string) => string;
}

export function useBrand(): Brand {
  const sp = useSearchParams();
  const shop = clean(sp.get("shop"), DEFAULT_SHOP);
  const suburb = clean(sp.get("suburb"), DEFAULT_SUBURB);
  const keep = new URLSearchParams();
  if (sp.has("shop")) keep.set("shop", shop);
  if (sp.has("suburb")) keep.set("suburb", suburb);
  const q = keep.toString();
  const qs = q ? `?${q}` : "";
  const full = new URLSearchParams({ shop, suburb }).toString();
  return {
    shop,
    suburb,
    qs,
    href: (path) => `${path}${qs}`,
    trackUrl: (token) =>
      `${typeof window === "undefined" ? "" : window.location.origin}/track/${token}?${full}`,
  };
}

export function refreshAll() {
  window.dispatchEvent(new Event(REFRESH_EVENT));
}

/** Poll a JSON endpoint; refetches on the shared refresh event and when the tab regains focus. */
export function usePolled<T>(url: string, intervalMs = 3000) {
  const [data, setData] = useState<T | null>(null);
  const [status, setStatus] = useState<number | null>(null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch(url, { cache: "no-store" });
      const body = res.ok ? ((await res.json()) as T) : null;
      if (!alive.current) return;
      setStatus(res.status);
      setData(body);
    } catch {
      /* transient network error: keep the last good data */
    }
  }, [url]);

  useEffect(() => {
    alive.current = true;
    const first = setTimeout(() => void load(), 0);
    const id = setInterval(() => void load(), intervalMs);
    const onRefresh = () => void load();
    window.addEventListener(REFRESH_EVENT, onRefresh);
    window.addEventListener("focus", onRefresh);
    return () => {
      alive.current = false;
      clearTimeout(first);
      clearInterval(id);
      window.removeEventListener(REFRESH_EVENT, onRefresh);
      window.removeEventListener("focus", onRefresh);
    };
  }, [load, intervalMs]);

  return { data, status, reload: load, setData };
}

export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export async function api<T>(
  url: string,
  init?: { method?: string; body?: unknown },
): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  const res = await fetch(url, {
    method: init?.method ?? "GET",
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  return { ok: res.ok, status: res.status, data };
}
