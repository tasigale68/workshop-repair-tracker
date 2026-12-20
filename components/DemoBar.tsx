"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { api, DEMO_TOKEN, refreshAll, useBrand } from "@/lib/client";
import { SEED_TOKENS } from "@/lib/seed";

export default function DemoBar() {
  const brand = useBrand();
  const pathname = usePathname();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");

  const onTrack = pathname.startsWith("/track/");
  const customerPath = onTrack ? pathname : `/track/${DEMO_TOKEN}`;
  const links = [
    { label: "Customer View", path: customerPath, active: onTrack },
    { label: "Mechanic Mobile", path: "/mechanic", active: pathname === "/mechanic" },
    { label: "Shop Board", path: "/board", active: pathname === "/board" },
    { label: "Owner Billing", path: "/owner", active: pathname === "/owner" },
  ];

  async function reset() {
    setBusy(true);
    const r = await api("/api/demo/reset", { method: "POST" });
    setBusy(false);
    if (!r.ok) {
      setToast("Reset failed, please try again");
    } else {
      const token = pathname.split("/")[2];
      if (onTrack && !(SEED_TOKENS as readonly string[]).includes(token)) {
        router.push(brand.href(`/track/${DEMO_TOKEN}`));
      }
      refreshAll();
      setToast("Demo reset to clean jobs");
    }
    setTimeout(() => setToast(""), 2500);
  }

  return (
    <header className="no-print sticky top-0 z-50 bg-[#0f172a] text-white shadow-lg shadow-slate-900/20">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
        <div className="flex w-full min-w-0 items-center gap-1.5 sm:w-auto sm:flex-1">
          <span className="mr-1 hidden shrink-0 text-sm font-extrabold tracking-tight sm:inline">
            <span className="text-amber">●</span> Demo
          </span>
          <nav aria-label="Demo switcher" className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto sm:flex-none sm:gap-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {links.map((l) => (
              <Link
                key={l.label}
                href={brand.href(l.path)}
                aria-current={l.active ? "page" : undefined}
                className={`whitespace-nowrap rounded-full px-2 py-1.5 text-[12px] font-semibold transition sm:px-3 sm:text-[13px] ${
                  l.active ? "bg-amber text-slate-900" : "text-slate-200 hover:bg-white/10"
                }`}
              >
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
        <button
          type="button"
          onClick={reset}
          disabled={busy}
          className="shrink-0 whitespace-nowrap rounded-full border border-white/25 px-2.5 py-1.5 text-[12px] sm:px-3 sm:text-[13px] font-semibold text-slate-100 transition hover:bg-white/10 disabled:opacity-60"
        >
          {busy ? "Resetting…" : "↺ Reset Demo"}
        </button>
        <a
          href="tel:0468071489"
          className="min-w-0 flex-1 truncate rounded-full bg-white/10 px-3 py-1.5 text-center text-[12px] font-medium text-slate-200 transition hover:bg-white/20 sm:flex-none"
        >
          <span className="sm:hidden"><strong className="text-white">Ask Yr Grandpa</strong> • Free 15-min call</span>
          <span className="hidden sm:inline">Built by <strong className="text-white">Ask Yr Grandpa</strong> • Free 15-min call (0468 071 489)</span>
        </a>
      </div>
      <div role="status" aria-live="polite" className="pointer-events-none absolute inset-x-0 top-full flex justify-center">
        {toast && (
          <span className="pop-in mt-2 rounded-full bg-emerald px-4 py-1.5 text-sm font-semibold text-white shadow-lg">
            {toast}
          </span>
        )}
      </div>
    </header>
  );
}
