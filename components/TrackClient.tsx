"use client";

import Link from "next/link";
import { useState } from "react";
import Gauge from "@/components/Gauge";
import { Card, InspectionPhoto, RegoPlate, StageSteps, StatusBadge } from "@/components/ui";
import { api, DEMO_TOKEN, usePolled, useBrand } from "@/lib/client";
import { incCents, money, moneyEx, moneyInc, stampWithAt, toCents } from "@/lib/format";
import { PHOTOS, type CustomerJob, type ExtraItem, type PhotoKey } from "@/lib/types";

export default function TrackClient({ token }: { token: string }) {
  const brand = useBrand();
  const { data, status, setData } = usePolled<{ job: CustomerJob }>(`/api/jobs/${encodeURIComponent(token)}`, 4000);
  const [busyItem, setBusyItem] = useState<string | null>(null);
  const [error, setError] = useState("");

  if (status === 404) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-5xl" aria-hidden>🔧</p>
        <h1 className="mt-4 text-2xl font-extrabold">Tracking link not found</h1>
        <p className="mt-2 text-slate-600">
          This link may have expired or been mistyped. Check the SMS from your workshop, or call them for a fresh link.
        </p>
        <Link
          href={brand.href(`/track/${DEMO_TOKEN}`)}
          className="mt-6 inline-block rounded-xl bg-slate-900 px-5 py-3 font-bold text-white"
        >
          Open the demo tracker
        </Link>
      </div>
    );
  }

  const job = data?.job;
  if (!job) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-4" aria-busy="true">
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  const pending = job.items.filter((i) => i.status === "pending");
  const approvedCents = job.items.filter((i) => i.status === "approved").reduce((s, i) => s + toCents(i.price), 0);
  const totalExCents = toCents(job.basePrice) + approvedCents;
  const totalInc = incCentsSum(job);

  async function respond(item: ExtraItem, decision: "approved" | "declined") {
    setBusyItem(item.id);
    setError("");
    const r = await api<{ job: CustomerJob }>(`/api/jobs/${encodeURIComponent(token)}/approve`, {
      method: "POST",
      body: { itemId: item.id, decision },
    });
    setBusyItem(null);
    if (r.ok) setData({ job: r.data.job });
    else setError(r.data.error ?? "Something went wrong. Please try again.");
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4 px-3 py-4 sm:px-4 sm:py-6">
      {/* Workshop header */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#0f172a] p-4 text-white shadow-md sm:p-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber">Live repair tracker</p>
          <h1 className="text-xl font-extrabold leading-tight sm:text-2xl">{brand.shop}</h1>
          <p className="text-sm text-slate-300">{brand.suburb}</p>
        </div>
        <span
          className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-bold ${
            pending.length ? "flash-badge text-slate-900" : job.stage === "Ready for Pickup" ? "bg-emerald text-white" : "bg-white/10"
          }`}
        >
          <span className={`size-2 rounded-full ${pending.length ? "bg-slate-900" : "bg-emerald-400"} `} aria-hidden />
          {pending.length ? "Your approval needed" : job.stage === "Ready for Pickup" ? "Ready for pickup" : `Live: ${job.stage}`}
        </span>
      </header>

      {/* Gauge */}
      <Card>
        <Gauge stageIndex={job.stageIndex} />
        <StageSteps stageIndex={job.stageIndex} />
      </Card>

      {/* Vehicle summary */}
      <Card className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-center">
        <div>
          <h2 className="text-lg font-extrabold">
            {job.year} {job.make} {job.model}
          </h2>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <Info label="Customer" value={job.customer} />
            <Info label="Bay" value={`Bay ${job.bay}`} />
            <Info label="Service" value={job.service} wide />
            <Info label="Estimated ready" value={job.eta} />
            <Info label="Service price" value={`${moneyEx(job.basePrice)} + GST`} />
          </dl>
        </div>
        <RegoPlate rego={job.rego} />
      </Card>

      {error && (
        <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm font-semibold text-red-800">
          {error}
        </p>
      )}

      {/* Extra work */}
      {job.items.length > 0 && (
        <section aria-labelledby="extra-work" className="space-y-4">
          <h2 id="extra-work" className="px-1 text-lg font-extrabold">
            Extra work found on your vehicle
          </h2>
          {job.items.map((item) => (
            <ExtraWorkCard key={item.id} item={item} busy={busyItem === item.id} onRespond={respond} />
          ))}
        </section>
      )}

      {/* Running total */}
      <Card>
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Your job so far</h2>
        <dl className="mt-2 space-y-1 text-sm">
          <Row label="Base service (ex. GST)" value={moneyEx(job.basePrice)} />
          <Row label="Approved extra work (ex. GST)" value={money(approvedCents)} />
          <Row label="Subtotal (ex. GST)" value={money(totalExCents)} />
          <Row label="GST (10%)" value={money(totalInc - totalExCents)} />
          <div className="flex items-baseline justify-between border-t border-slate-200 pt-2 text-base font-extrabold">
            <dt>Total (inc. GST)</dt>
            <dd>{money(totalInc)}</dd>
          </div>
        </dl>
        <p className="mt-2 text-xs text-slate-500">Declined and pending work is not included.</p>
      </Card>
    </div>
  );
}

/** Total inc GST using per-line GST so it always matches the invoice. */
function incCentsSum(job: CustomerJob): number {
  const lines = [toCents(job.basePrice), ...job.items.filter((i) => i.status === "approved").map((i) => toCents(i.price))];
  return lines.reduce((s, c) => s + incCents(c), 0);
}

function Info({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2" : ""}>
      <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between text-slate-700">
      <dt>{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function ExtraWorkCard({
  item,
  busy,
  onRespond,
}: {
  item: ExtraItem;
  busy: boolean;
  onRespond: (item: ExtraItem, d: "approved" | "declined") => void;
}) {
  const photo = PHOTOS[item.photo as PhotoKey];
  const inc = moneyInc(item.price);
  return (
    <Card as="article" className="overflow-hidden p-0!">
      <InspectionPhoto photoKey={item.photo} alt={photo?.alt ?? "Inspection photo"} className="rounded-none" />
      <div className="space-y-4 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-extrabold sm:text-lg">{photo?.label ?? "Extra work"}</h3>
          <StatusBadge status={item.status} />
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-amber-700">What your mechanic found</p>
          <p className="mt-1 text-[17px] leading-relaxed text-slate-900">{item.plain}</p>
          <details className="mt-2 text-sm text-slate-600">
            <summary className="cursor-pointer font-semibold text-slate-700">View mechanic&apos;s technical note</summary>
            <p className="mt-1 rounded-lg bg-slate-100 px-3 py-2 font-mono text-[13px]">{item.note}</p>
          </details>
        </div>

        <div className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
          <p className="text-2xl font-extrabold tracking-tight">
            {moneyEx(item.price)} <span className="text-base font-bold text-slate-500">+ GST</span>
          </p>
          <p className="text-sm font-semibold text-slate-700">({inc} inc. GST)</p>
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald/10 px-2.5 py-1 text-xs font-bold text-emerald-800 ring-1 ring-emerald/30">
            🔒 Fixed workshop quote • AI never alters pricing
          </p>
        </div>

        {item.status === "pending" ? (
          <div className="grid gap-2 sm:grid-cols-[2fr_1fr]">
            <button
              type="button"
              disabled={busy}
              onClick={() => onRespond(item, "approved")}
              className="min-h-14 rounded-xl bg-emerald px-4 py-3 text-lg font-extrabold text-white shadow-md shadow-emerald/30 transition active:scale-[0.99] hover:bg-emerald-600 disabled:opacity-60"
            >
              {busy ? "Sending…" : `Approve Work (${inc} inc. GST)`}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onRespond(item, "declined")}
              className="min-h-14 rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-lg font-bold text-slate-700 transition hover:border-danger hover:text-danger disabled:opacity-60"
            >
              Decline
            </button>
          </div>
        ) : item.status === "approved" ? (
          <div role="status" className="pop-in rounded-xl border border-emerald/50 bg-emerald/10 p-4">
            <p className="font-extrabold text-emerald-900">✓ Approved on {stampWithAt(item.respondedAt ?? "")}</p>
            <p className="mt-1 text-sm text-emerald-900/90">
              Your mechanic has been notified and is getting straight onto it.
            </p>
          </div>
        ) : (
          <div role="status" className="pop-in rounded-xl border border-danger/40 bg-danger/10 p-4">
            <p className="font-extrabold text-red-900">Declined on {stampWithAt(item.respondedAt ?? "")}</p>
            <p className="mt-1 text-sm text-red-900/90">
              No problem. Your mechanic has been notified and will carry on with the original service only.
            </p>
          </div>
        )}
      </div>
    </Card>
  );
}
