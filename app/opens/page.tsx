"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

interface Row {
  id: string;
  opened_at: string;
  path: string;
  token: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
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
  source: string | null;
}

const TZ = "Australia/Brisbane";

/** dd-mm-yyyy h:mm AM/PM AEST */
export function fmtAEST(iso: string): string {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(d);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const ap = g("dayPeriod").toUpperCase().replace(/\./g, "");
  return g("day") + "-" + g("month") + "-" + g("year") + " " + g("hour") + ":" + g("minute") + " " + ap + " AEST";
}

const REGION_NAMES: Record<string, string> = {
  QLD: "QLD", NSW: "NSW", VIC: "VIC", SA: "SA", WA: "WA", TAS: "TAS", NT: "NT", ACT: "ACT",
};

function place(r: Row): string {
  const bits = [r.city, r.region ? REGION_NAMES[r.region] ?? r.region : null, r.country].filter(Boolean);
  return bits.length ? bits.join(", ") : "Unknown location";
}

function sourceOf(r: Row): string {
  const utm = [r.utm_source, r.utm_medium, r.utm_campaign].filter(Boolean).join(" / ");
  if (utm) return "utm: " + utm;
  if (r.referrer) {
    try {
      return new URL(r.referrer).hostname;
    } catch {
      return r.referrer;
    }
  }
  // Personalised outreach links carry ?shop=...&suburb=...
  try {
    const sp = new URLSearchParams(r.path.split("?")[1] ?? "");
    const shop = sp.get("shop");
    if (shop) return "Link for " + shop + (sp.get("suburb") ? " (" + sp.get("suburb") + ")" : "");
  } catch {
    /* ignore */
  }
  return "Direct / SMS / typed";
}

function isQld(r: Row): boolean {
  return (r.country ?? "").toUpperCase() === "AU" && /^(QLD|Queensland)$/i.test(r.region ?? "");
}
function isBrisbane(r: Row): boolean {
  return isQld(r) && /brisbane/i.test(r.city ?? "");
}

function Dashboard() {
  const sp = useSearchParams();
  const urlKey = sp.get("key") ?? "";
  const [storedKey, setStoredKey] = useState<string | null>(null);
  const key = storedKey ?? urlKey;
  const [entry, setEntry] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [showBots, setShowBots] = useState(false);
  const [showTests, setShowTests] = useState(false);
  const [auto, setAuto] = useState(true);
  const [updated, setUpdated] = useState<string | null>(null);

  useEffect(() => {
    if (urlKey || storedKey !== null) return;
    const t = setTimeout(() => setStoredKey(sessionStorage.getItem('wrt_opens_key') ?? ''), 0);
    return () => clearTimeout(t);
  }, [urlKey, storedKey]);

  const load = useCallback(async () => {
    if (!key || (storedKey === null && !urlKey)) return;
    setLoading(true);
    try {
      const res = await fetch("/api/opens?key=" + encodeURIComponent(key), { cache: "no-store" });
      if (res.status === 401) {
        setErr("Wrong access key.");
        setRows(null);
        sessionStorage.removeItem("wrt_opens_key");
        setStoredKey("");
        return;
      }
      if (!res.ok) {
        setErr("Could not load opens. Try Refresh.");
        return;
      }
      const data = (await res.json()) as { rows: Row[]; generated_at: string };
      setRows(data.rows);
      setUpdated(data.generated_at);
      setErr("");
      sessionStorage.setItem("wrt_opens_key", key);
    } catch {
      setErr("Network error. Try Refresh.");
    } finally {
      setLoading(false);
    }
  }, [key, storedKey, urlKey]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    if (!auto || !key) return;
    const id = setInterval(() => void load(), 15000);
    return () => clearInterval(id);
  }, [auto, key, load]);

  const visible = useMemo(
    () => (rows ?? []).filter((r) => (showBots || !r.is_bot) && (showTests || !r.is_test)),
    [rows, showBots, showTests],
  );

  const stats = useMemo(() => {
    const humans = (rows ?? []).filter((r) => !r.is_bot && (showTests || !r.is_test));
    const uniq = new Set(humans.map((r) => r.session_id || r.ip || r.id));
    const qld = humans.filter(isQld).length;
    const bne = humans.filter(isBrisbane).length;
    const last = humans[0]?.opened_at ?? null;
    const bots = (rows ?? []).filter((r) => r.is_bot && (showTests || !r.is_test)).length;
    const cities = new Map<string, { opens: number; visitors: Set<string> }>();
    for (const r of humans) {
      const k = [r.city ?? "Unknown", r.region ?? "", r.country ?? ""].join("|");
      const c = cities.get(k) ?? { opens: 0, visitors: new Set<string>() };
      c.opens++;
      c.visitors.add(r.session_id || r.ip || r.id);
      cities.set(k, c);
    }
    const breakdown = [...cities.entries()]
      .map(([k, v]) => {
        const [city, region, country] = k.split("|");
        return { label: [city, region, country].filter(Boolean).join(", "), opens: v.opens, visitors: v.visitors.size };
      })
      .sort((a, b) => b.opens - a.opens);
    return { total: humans.length, unique: uniq.size, qld, bne, last, bots, breakdown };
  }, [rows, showTests]);

  if (!key) {
    return (
      <div className="mx-auto max-w-sm px-4 py-16">
        <form
          className="space-y-3 rounded-2xl bg-white p-6 shadow"
          onSubmit={(e) => {
            e.preventDefault();
            if (entry.trim()) setStoredKey(entry.trim());
          }}
        >
          <h1 className="text-xl font-extrabold">Workshop tracker opens</h1>
          <p className="text-sm text-slate-600">Enter the access key to view the live open log.</p>
          <input
            type="password"
            value={entry}
            onChange={(e) => setEntry(e.target.value)}
            placeholder="Access key"
            className="w-full rounded-xl border border-slate-300 px-3 py-2"
            autoFocus
          />
          {err && <p className="text-sm text-red-600">{err}</p>}
          <button className="w-full rounded-xl bg-slate-900 px-4 py-2 font-bold text-white">Open dashboard</button>
        </form>
      </div>
    );
  }

  const cards = [
    { label: "Total opens", value: String(stats.total), sub: "people, excl. bots" },
    { label: "Unique visitors", value: String(stats.unique), sub: "by browser / IP" },
    { label: "QLD opens", value: String(stats.qld), sub: stats.bne + " from Brisbane" },
    { label: "Last opened", value: stats.last ? fmtAEST(stats.last) : "—", sub: stats.bots + " bot / preview hits" },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-3 py-4 sm:px-4 sm:py-6">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#0f172a] p-4 text-white shadow-md">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-400">Live open tracker</p>
          <h1 className="text-xl font-extrabold sm:text-2xl">Workshop Repair Tracker opens</h1>
          <p className="text-sm text-slate-300">
            {updated ? "Updated " + fmtAEST(updated) : "Loading…"}
            {auto ? " · auto-refresh every 15s" : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => void load()}
            className="rounded-xl bg-amber-400 px-4 py-2 text-sm font-bold text-slate-900 disabled:opacity-60"
            disabled={loading}
          >
            {loading ? "Refreshing…" : "↻ Refresh"}
          </button>
          <button
            onClick={() => setAuto((a) => !a)}
            className="rounded-xl bg-white/10 px-4 py-2 text-sm font-bold"
            aria-pressed={auto}
          >
            Auto-refresh: {auto ? "On" : "Off"}
          </button>
        </div>
      </header>

      {err && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl bg-white p-4 shadow">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{c.label}</p>
            <p className="mt-1 text-lg font-extrabold leading-tight sm:text-2xl">{c.value}</p>
            <p className="text-xs text-slate-500">{c.sub}</p>
          </div>
        ))}
      </section>

      <section className="rounded-2xl bg-white p-4 shadow">
        <h2 className="text-lg font-extrabold">Where opens came from</h2>
        {stats.breakdown.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No opens recorded yet.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {stats.breakdown.map((b) => {
              const pct = stats.total ? Math.round((b.opens / stats.total) * 100) : 0;
              return (
                <li key={b.label}>
                  <div className="flex justify-between text-sm">
                    <span className="font-semibold">{b.label}</span>
                    <span className="text-slate-600">
                      {b.opens} open{b.opens === 1 ? "" : "s"} · {b.visitors} visitor{b.visitors === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-slate-100">
                    <div className="h-2 rounded-full bg-amber-400" style={{ width: pct + "%" }} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="rounded-2xl bg-white p-4 shadow">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold">Open log ({visible.length})</h2>
          <div className="flex flex-wrap gap-3 text-sm">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={showBots} onChange={(e) => setShowBots(e.target.checked)} />
              Show bots & link previews
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={showTests} onChange={(e) => setShowTests(e.target.checked)} />
              Show test hits
            </label>
          </div>
        </div>

        {/* Mobile cards */}
        <ul className="mt-3 space-y-2 md:hidden">
          {visible.map((r) => (
            <li key={r.id} className={"rounded-xl border p-3 " + (r.is_bot ? "border-slate-200 bg-slate-50" : "border-slate-200")}>
              <div className="flex items-start justify-between gap-2">
                <p className="font-bold">{fmtAEST(r.opened_at)}</p>
                {r.is_bot && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold">BOT</span>}
                {r.is_test && <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[11px] font-bold text-purple-700">TEST</span>}
              </div>
              <p className="text-sm">📍 {place(r)}</p>
              <p className="text-sm text-slate-600">
                {[r.device_type, r.browser, r.os].filter(Boolean).join(" · ")}
              </p>
              <p className="text-sm text-slate-600">Source: {sourceOf(r)}</p>
              <p className="break-all text-xs text-slate-400">
                {r.path}
                {r.ip ? " · " + r.ip : ""}
              </p>
            </li>
          ))}
        </ul>

        {/* Desktop table */}
        <div className="mt-3 hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-3">When (AEST)</th>
                <th className="py-2 pr-3">Where</th>
                <th className="py-2 pr-3">Device</th>
                <th className="py-2 pr-3">Source</th>
                <th className="py-2 pr-3">Link</th>
                <th className="py-2 pr-3">IP</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id} className={"border-t border-slate-100 " + (r.is_bot ? "text-slate-500" : "")}>
                  <td className="whitespace-nowrap py-2 pr-3 font-semibold">
                    {fmtAEST(r.opened_at)}
                    {r.is_bot && <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold">BOT</span>}
                    {r.is_test && <span className="ml-2 rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-700">TEST</span>}
                  </td>
                  <td className="py-2 pr-3">{place(r)}</td>
                  <td className="py-2 pr-3">{[r.device_type, r.browser, r.os].filter(Boolean).join(" · ")}</td>
                  <td className="py-2 pr-3">{sourceOf(r)}</td>
                  <td className="max-w-[220px] truncate py-2 pr-3" title={r.path}>{r.path}</td>
                  <td className="whitespace-nowrap py-2 pr-3 font-mono text-xs">{r.ip ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows && visible.length === 0 && <p className="mt-3 text-sm text-slate-500">No opens to show yet.</p>}
      </section>
    </div>
  );
}

export default function OpensPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-slate-500">Loading…</div>}>
      <Dashboard />
    </Suspense>
  );
}
