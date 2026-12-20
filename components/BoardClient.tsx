"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { Card, RegoPlate, StagePill } from "@/components/ui";
import { api, refreshAll, useBrand, useNow, usePolled } from "@/lib/client";
import { fmtDuration, moneyEx, moneyInc, toCents, money, incCents } from "@/lib/format";
import { approvalSms, newJobSms } from "@/lib/sms";
import { STAGES, type Job } from "@/lib/types";

const AUTH_KEY = "wrt_staff";

/* sessionStorage-backed auth flag (also mirrored to a cookie for convenience). */
const authListeners = new Set<() => void>();
const subscribeAuth = (cb: () => void) => {
  authListeners.add(cb);
  return () => void authListeners.delete(cb);
};
const readAuth = () => {
  try {
    return sessionStorage.getItem(AUTH_KEY);
  } catch {
    return null;
  }
};
function writeAuth(value: string | null) {
  try {
    if (value) sessionStorage.setItem(AUTH_KEY, value);
    else sessionStorage.removeItem(AUTH_KEY);
  } catch {
    /* storage blocked: fall back to cookie only */
  }
  document.cookie = value
    ? `${AUTH_KEY}=1; path=/; max-age=28800; samesite=lax`
    : `${AUTH_KEY}=; path=/; max-age=0; samesite=lax`;
  authListeners.forEach((l) => l());
}

type Filter = "all" | "waiting" | "progress" | "ready";

const waitingItem = (j: Job) => j.items.find((i) => i.status === "pending");
const isReady = (j: Job) => j.stage === "Ready for Pickup";

export default function BoardClient() {
  const staff = useSyncExternalStore(subscribeAuth, readAuth, () => "pending");
  if (staff === "pending") return <div className="mx-auto max-w-md p-6"><div className="h-64 animate-pulse rounded-2xl bg-slate-200" /></div>;
  if (!staff) return <LoginGate />;
  return <Board staff={staff} />;
}

function LoginGate() {
  const brand = useBrand();
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter your staff email address");
    if (!/^\d{4}$/.test(pin)) return setError("Your PIN is 4 digits");
    writeAuth(email.trim().toLowerCase());
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <Card className="space-y-5">
        <div className="text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-700">Staff only</p>
          <h1 className="mt-1 text-2xl font-extrabold">{brand.shop}</h1>
          <p className="text-sm text-slate-600">{brand.suburb} · Shop board sign-in</p>
        </div>

        <button
          type="button"
          onClick={() => writeAuth("demo@workshop.example")}
          className="min-h-14 w-full rounded-xl bg-amber px-4 py-3 text-lg font-extrabold text-slate-900 shadow-md shadow-amber/30 transition active:scale-[0.99]"
        >
          Demo Staff Login
        </button>
        <p className="-mt-3 text-center text-xs text-slate-500">One tap and you&apos;re straight in. No password needed for the demo.</p>

        <div className="flex items-center gap-3 text-xs font-semibold uppercase text-slate-400">
          <span className="h-px flex-1 bg-slate-200" /> or sign in <span className="h-px flex-1 bg-slate-200" />
        </div>

        <form onSubmit={submit} className="space-y-3" noValidate>
          <div>
            <label htmlFor="email" className="text-xs font-bold uppercase tracking-wide text-slate-500">Staff email</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@yourworkshop.com.au"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 outline-none focus:border-amber focus:ring-2 focus:ring-amber/30"
            />
          </div>
          <div>
            <label htmlFor="pin" className="text-xs font-bold uppercase tracking-wide text-slate-500">4-digit PIN</label>
            <input
              id="pin"
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              placeholder="••••"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 tracking-[0.5em] outline-none focus:border-amber focus:ring-2 focus:ring-amber/30"
            />
          </div>
          {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
          <button type="submit" className="w-full rounded-xl bg-slate-900 py-3 font-bold text-white">
            Sign in
          </button>
        </form>
      </Card>
    </div>
  );
}

function Board({ staff }: { staff: string }) {
  const brand = useBrand();
  const now = useNow(1000);
  const { data, reload } = usePolled<{ jobs: Job[] }>("/api/staff/jobs", 3000);
  const [filter, setFilter] = useState<Filter>("all");
  const [showNew, setShowNew] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const jobs = data?.jobs ?? [];
  const counts = {
    all: jobs.length,
    waiting: jobs.filter((j) => waitingItem(j)).length,
    progress: jobs.filter((j) => !waitingItem(j) && !isReady(j)).length,
    ready: jobs.filter(isReady).length,
  };
  const shown = jobs.filter((j) =>
    filter === "all" ? true : filter === "waiting" ? !!waitingItem(j) : filter === "ready" ? isReady(j) : !waitingItem(j) && !isReady(j),
  );

  async function advance(j: Job) {
    const next = STAGES[Math.min(STAGES.indexOf(j.stage) + 1, STAGES.length - 1)];
    if (next === j.stage) return;
    setError("");
    const r = await api(`/api/staff/jobs/${j.id}`, { method: "PATCH", body: { stage: next } });
    if (!r.ok) return setError(r.data.error ?? "Could not advance the stage");
    await reload();
    refreshAll();
  }

  async function copySms(j: Job) {
    const w = waitingItem(j);
    const url = brand.trackUrl(j.token);
    const text = w ? approvalSms(brand.shop, j, w, url) : newJobSms(brand.shop, j, url);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(j.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setError("Copy is blocked in this browser.");
    }
  }

  const tabs: { key: Filter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "waiting", label: "Waiting on Customer" },
    { key: "progress", label: "In Progress" },
    { key: "ready", label: "Ready" },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-3 py-4 sm:px-4 sm:py-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-700">Shop board · live</p>
          <h1 className="text-2xl font-extrabold">{brand.shop}</h1>
          <p className="text-sm text-slate-600">{brand.suburb} · signed in as {staff}</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShowNew(true)}
            className="rounded-xl bg-amber px-4 py-2.5 font-extrabold text-slate-900 shadow shadow-amber/30"
          >
            + New Job
          </button>
          <button
            type="button"
            onClick={() => writeAuth(null)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700"
          >
            Sign out
          </button>
        </div>
      </header>

      <div role="tablist" aria-label="Filter vehicles" className="-mx-3 flex gap-2 overflow-x-auto px-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={filter === t.key}
            type="button"
            onClick={() => setFilter(t.key)}
            className={`flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-bold ${
              filter === t.key ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700"
            }`}
          >
            {t.label}
            <span className={`rounded-full px-2 text-xs ${filter === t.key ? "bg-white/20" : "bg-slate-100"}`}>{counts[t.key]}</span>
          </button>
        ))}
      </div>

      {error && <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-2 text-sm font-semibold text-red-800">{error}</p>}

      {!data ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="h-60 animate-pulse rounded-2xl bg-slate-200" />)}
        </div>
      ) : shown.length === 0 ? (
        <Card className="py-10 text-center text-slate-600">No vehicles in this view right now.</Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {shown.map((j) => {
            const w = waitingItem(j);
            const stageIdx = STAGES.indexOf(j.stage);
            const pendingCents = j.items.filter((i) => i.status === "pending").reduce((s, i) => s + toCents(i.price), 0);
            return (
              <Card key={j.id} as="article" className={w ? "border-amber/70 ring-2 ring-amber/30" : ""}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Bay {j.bay}</p>
                    <h2 className="text-lg font-extrabold leading-tight">{j.year} {j.make} {j.model}</h2>
                    <p className="text-sm text-slate-600">{j.customer}</p>
                  </div>
                  <RegoPlate rego={j.rego} small />
                </div>
                <p className="mt-2 text-sm font-medium text-slate-800">{j.service}</p>

                <div className="mt-3 flex items-center gap-2">
                  <StagePill stage={j.stage} waiting={!!w} />
                  <span className="text-xs text-slate-500">{stageIdx + 1}/{STAGES.length}</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                  <div
                    className={`h-full rounded-full transition-all duration-700 ${isReady(j) ? "bg-emerald" : "bg-amber"}`}
                    style={{ width: `${((stageIdx + 1) / STAGES.length) * 100}%` }}
                  />
                </div>

                {w && (
                  <div className="flash-badge mt-3 rounded-xl px-3 py-2 text-slate-900" role="status">
                    <p className="text-sm font-extrabold tracking-wide">⏳ WAITING ON CUSTOMER</p>
                    <p className="text-xs font-semibold">
                      Waiting {fmtDuration(((now - (w.rq ?? now)) / 1000))} · {money(pendingCents)} ex. GST ({money(incCents(pendingCents))} inc.)
                    </p>
                  </div>
                )}

                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[13px] font-bold">
                  <button
                    type="button"
                    onClick={() => advance(j)}
                    disabled={isReady(j)}
                    className="rounded-lg bg-slate-900 px-2 py-2.5 text-white disabled:opacity-40"
                  >
                    {isReady(j) ? "Done ✓" : "Advance →"}
                  </button>
                  <Link
                    href={brand.href(`/track/${j.token}`)}
                    className="grid place-items-center rounded-lg border border-slate-300 px-2 py-2.5"
                  >
                    Open tracker
                  </Link>
                  <button
                    type="button"
                    onClick={() => copySms(j)}
                    className="rounded-lg border border-slate-300 px-2 py-2.5"
                  >
                    {copiedId === j.id ? "Copied ✓" : "Copy SMS"}
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {showNew && (
        <NewJobModal
          onClose={() => setShowNew(false)}
          onCreated={async () => {
            await reload();
            refreshAll();
          }}
        />
      )}
    </div>
  );
}

function NewJobModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => Promise<void> }) {
  const brand = useBrand();
  const [f, setF] = useState({ customer: "", phone: "", year: "", make: "", model: "", rego: "", service: "", basePrice: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<Job | null>(null);
  const [copied, setCopied] = useState("");

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const r = await api<{ job: Job }>("/api/staff/jobs", {
      method: "POST",
      body: { ...f, year: Number(f.year), basePrice: Number(f.basePrice) },
    });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Could not create the job");
    setCreated(r.data.job);
    await onCreated();
  }

  async function copy(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(""), 1800);
    } catch {
      setError("Copy is blocked in this browser.");
    }
  }

  const url = created ? brand.trackUrl(created.token) : "";
  const sms = created ? newJobSms(brand.shop, created, url) : "";
  const input = "mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 outline-none focus:border-amber focus:ring-2 focus:ring-amber/30";
  const lbl = "text-xs font-bold uppercase tracking-wide text-slate-500";

  return (
    <div className="fixed inset-0 z-[60] grid place-items-end bg-slate-900/60 p-0 sm:place-items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="newjob-title">
      <div className="pop-in max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <h2 id="newjob-title" className="text-xl font-extrabold">{created ? "Job created ✓" : "+ New Job"}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full px-3 py-1 text-xl text-slate-500 hover:bg-slate-100">×</button>
        </div>

        {!created ? (
          <form onSubmit={submit} className="mt-3 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><label className={lbl} htmlFor="nj-name">Customer name</label><input id="nj-name" required className={input} value={f.customer} onChange={set("customer")} autoComplete="off" /></div>
              <div><label className={lbl} htmlFor="nj-mobile">Mobile</label><input id="nj-mobile" required inputMode="tel" placeholder="04xx xxx xxx" className={input} value={f.phone} onChange={set("phone")} /></div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div><label className={lbl} htmlFor="nj-year">Year</label><input id="nj-year" required inputMode="numeric" placeholder="2020" className={input} value={f.year} onChange={set("year")} /></div>
              <div><label className={lbl} htmlFor="nj-make">Make</label><input id="nj-make" required placeholder="Toyota" className={input} value={f.make} onChange={set("make")} /></div>
              <div><label className={lbl} htmlFor="nj-model">Model</label><input id="nj-model" required placeholder="Camry" className={input} value={f.model} onChange={set("model")} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={lbl} htmlFor="nj-rego">Rego</label><input id="nj-rego" required placeholder="123-ABC" className={`${input} uppercase`} value={f.rego} onChange={set("rego")} /></div>
              <div><label className={lbl} htmlFor="nj-price">Base price (A$ ex. GST)</label><input id="nj-price" required inputMode="decimal" placeholder="350.00" className={input} value={f.basePrice} onChange={set("basePrice")} /></div>
            </div>
            <div><label className={lbl} htmlFor="nj-service">Service description</label><input id="nj-service" required className={input} placeholder="Logbook service & safety check" value={f.service} onChange={set("service")} /></div>
            {Number(f.basePrice) > 0 && (
              <p className="text-sm text-slate-600">Customer sees {moneyEx(Number(f.basePrice))} + GST ({moneyInc(Number(f.basePrice))} inc. GST)</p>
            )}
            {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
            <button type="submit" disabled={busy} className="w-full rounded-xl bg-amber py-3 text-lg font-extrabold text-slate-900 disabled:opacity-60">
              {busy ? "Creating…" : "Create job & generate customer link"}
            </button>
          </form>
        ) : (
          <div className="mt-3 space-y-4">
            <div>
              <p className={lbl}>Customer tracking link</p>
              <p className="mt-1 break-all rounded-xl bg-slate-100 px-3 py-2 font-mono text-[13px]">{url}</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button type="button" onClick={() => copy("url", url)} className="rounded-xl border border-slate-300 py-2.5 font-bold">{copied === "url" ? "Copied ✓" : "Copy link"}</button>
                <Link href={brand.href(`/track/${created.token}`)} className="rounded-xl bg-slate-900 py-2.5 text-center font-bold text-white">Open tracker →</Link>
              </div>
            </div>
            <div>
              <p className={lbl}>SMS preview · to {created.phone}</p>
              <div className="mt-1 max-w-sm break-words [overflow-wrap:anywhere] rounded-2xl rounded-bl-sm bg-slate-200 px-4 py-3 text-[15px] leading-snug">{sms}</div>
              <button type="button" onClick={() => copy("sms", sms)} className="mt-2 w-full rounded-xl border border-slate-300 py-2.5 font-bold">{copied === "sms" ? "Copied ✓" : "Copy SMS"}</button>
            </div>
            {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
            <button type="button" onClick={onClose} className="w-full rounded-xl bg-amber py-3 font-extrabold text-slate-900">Done</button>
          </div>
        )}
      </div>
    </div>
  );
}
