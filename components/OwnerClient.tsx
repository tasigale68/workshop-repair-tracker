"use client";

import { useState } from "react";
import { Card, RegoPlate, StatusBadge } from "@/components/ui";
import { useBrand, useNow, usePolled } from "@/lib/client";
import { fmtDate, fmtDuration, gstCents, incCents, money, parseStamp, stampWithAt, toCents } from "@/lib/format";
import type { ExtraItem, Job } from "@/lib/types";

interface Row {
  job: Job;
  item: ExtraItem;
  at: number;
}

export default function OwnerClient() {
  const brand = useBrand();
  const { data } = usePolled<{ jobs: Job[] }>("/api/staff/jobs", 3000);
  const jobs = data?.jobs;
  const [pickedId, setPickedId] = useState<string | null>(null);

  if (!jobs) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 p-4" aria-busy="true">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-32 animate-pulse rounded-2xl bg-slate-200" />)}</div>
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  const rows: Row[] = jobs
    .flatMap((job) => job.items.map((item) => ({ job, item, at: parseStamp(item.respondedAt ?? item.requestedAt) })))
    .sort((a, b) => (b.at || 0) - (a.at || 0));

  const approved = rows.filter((r) => r.item.status === "approved");
  const responded = rows.filter((r) => r.item.status !== "pending");
  const approvedExC = approved.reduce((s, r) => s + toCents(r.item.price), 0);
  const approvedIncC = approved.reduce((s, r) => s + incCents(toCents(r.item.price)), 0);
  const secs = approved.map((r) => r.item.responseSeconds ?? 0).filter((n) => n > 0);
  const avgSecs = secs.length ? secs.reduce((a, b) => a + b, 0) / secs.length : null;
  const rate = responded.length ? Math.round((approved.length / responded.length) * 100) : null;
  const waiting = jobs.filter((j) => j.items.some((i) => i.status === "pending")).length;
  const ready = jobs.filter((j) => j.stage === "Ready for Pickup").length;
  const inProgress = jobs.length - waiting - ready;

  const invoiceJob = jobs.find((j) => j.id === pickedId) ?? jobs[0];

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-3 py-4 sm:px-4 sm:py-6">
      <header>
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-700">Owner billing</p>
        <h1 className="text-2xl font-extrabold">{brand.shop}</h1>
        <p className="text-sm text-slate-600">{brand.suburb} · live numbers, no spreadsheets</p>
      </header>

      <section aria-label="Key numbers" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          label="Approved Extra Work Today"
          value={money(approvedExC)}
          sub={`ex. GST · ${money(approvedIncC)} inc. GST`}
          note={`${approved.length} approved ${approved.length === 1 ? "item" : "items"}`}
          tone="emerald"
        />
        <Kpi
          label="Avg Approval Time"
          value={avgSecs === null ? "–" : fmtDuration(avgSecs)}
          sub="vs 3.5 hrs avg phone tag"
          note={avgSecs === null ? "Waiting on the first approval" : "From request sent to customer tap"}
          tone="amber"
        />
        <Kpi
          label="Vehicles in Workshop"
          value={String(jobs.length)}
          sub={`${waiting} waiting · ${inProgress} in progress · ${ready} ready`}
          note="Live from the shop board"
          tone="slate"
        />
        <Kpi
          label="Approval Rate"
          value={rate === null ? "–" : `${rate}%`}
          sub={`${approved.length} of ${responded.length} responded approved`}
          note={rows.length - responded.length > 0 ? `${rows.length - responded.length} still pending` : "No requests pending"}
          tone="emerald"
        />
      </section>

      <Card className="p-0! overflow-hidden">
        <div className="border-b border-slate-200 p-4 sm:p-5">
          <h2 className="text-lg font-extrabold">Customer Approval Audit Log</h2>
          <p className="text-sm text-slate-600">Every extra-work request, timestamped (AEST). Proof of consent if a customer ever asks.</p>
        </div>
        {rows.length === 0 ? (
          <p className="p-8 text-center text-slate-500">No extra-work requests yet. Send one from the Mechanic screen.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Date / Time (AEST)</th>
                  <th className="px-4 py-2.5">Vehicle &amp; Rego</th>
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Work Description</th>
                  <th className="px-4 py-2.5 text-right">Ex. GST</th>
                  <th className="px-4 py-2.5 text-right">Inc. GST</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(({ job, item }) => (
                  <tr key={item.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[13px]">
                      {item.respondedAt ?? item.requestedAt}
                      {item.respondedAt && <div className="text-[11px] text-slate-500">requested {item.requestedAt}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{job.year} {job.make} {job.model}</div>
                      <div className="font-mono text-xs text-slate-500">{job.rego}</div>
                    </td>
                    <td className="px-4 py-3">{job.customer}</td>
                    <td className="max-w-[280px] px-4 py-3 text-slate-700">{item.note}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{money(toCents(item.price))}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums">{money(incCents(toCents(item.price)))}</td>
                    <td className="px-4 py-3"><StatusBadge status={item.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <section aria-labelledby="inv-title" className="space-y-3">
        <div className="no-print flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="inv-title" className="text-lg font-extrabold">Itemised Final Invoice Preview</h2>
            <p className="text-sm text-slate-600">Base service plus every approved extra, ready to print or save as PDF.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="inv-job" className="sr-only">Vehicle</label>
            <select
              id="inv-job"
              value={invoiceJob.id}
              onChange={(e) => setPickedId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-semibold"
            >
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>{j.year} {j.make} {j.model} · {j.rego}</option>
              ))}
            </select>
            <button type="button" onClick={() => window.print()} className="rounded-xl bg-slate-900 px-4 py-2.5 font-bold text-white">
              🖨 Print Invoice
            </button>
          </div>
        </div>
        <Invoice job={invoiceJob} shop={brand.shop} suburb={brand.suburb} />
      </section>
    </div>
  );
}

function Kpi({ label, value, sub, note, tone }: { label: string; value: string; sub: string; note: string; tone: "emerald" | "amber" | "slate" }) {
  const bar = tone === "emerald" ? "bg-emerald" : tone === "amber" ? "bg-amber" : "bg-slate-700";
  return (
    <Card as="div" className="relative overflow-hidden">
      <span className={`absolute inset-y-0 left-0 w-1.5 ${bar}`} aria-hidden />
      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-extrabold tabular-nums tracking-tight">{value}</p>
      <p className="mt-0.5 text-sm font-semibold text-slate-700">{sub}</p>
      <p className="mt-1 text-xs text-slate-500">{note}</p>
    </Card>
  );
}

function Invoice({ job, shop, suburb }: { job: Job; shop: string; suburb: string }) {
  const now = useNow(60_000);
  const approved = job.items.filter((i) => i.status === "approved");
  const lines = [
    { key: "base", desc: job.service, sub: "Base service", ex: toCents(job.basePrice) },
    ...approved.map((i) => ({
      key: i.id,
      desc: i.note.charAt(0).toUpperCase() + i.note.slice(1),
      sub: `Extra work, approved ${stampWithAt(i.respondedAt ?? "")}`,
      ex: toCents(i.price),
    })),
  ];
  const subtotal = lines.reduce((s, l) => s + l.ex, 0);
  const gst = lines.reduce((s, l) => s + gstCents(l.ex), 0);
  const total = subtotal + gst;
  const invNo = `INV-${job.token.replace(/^tok-/, "").toUpperCase()}`;
  const skipped = job.items.length - approved.length;

  return (
    <article id="invoice" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
        <div>
          <h3 className="text-2xl font-extrabold">{shop}</h3>
          <p className="text-sm text-slate-600">{suburb}</p>
          <p className="text-sm text-slate-600">ABN 00 000 000 000 (add your ABN)</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-extrabold uppercase tracking-wide">Tax Invoice</p>
          <p className="font-mono text-sm">{invNo}</p>
          <p className="text-sm">Date: <strong>{fmtDate(now)}</strong></p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Bill to</p>
          <p className="font-semibold">{job.customer}</p>
          <p className="text-sm text-slate-600">{job.phone}</p>
        </div>
        <div className="sm:text-right">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Vehicle</p>
          <p className="font-semibold">{job.year} {job.make} {job.model}</p>
          <div className="mt-1 sm:flex sm:justify-end"><RegoPlate rego={job.rego} small /></div>
        </div>
      </div>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="border-y border-slate-300 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Description</th>
              <th className="px-3 py-2 text-right">Ex. GST</th>
              <th className="px-3 py-2 text-right">GST</th>
              <th className="px-3 py-2 text-right">Inc. GST</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lines.map((l) => (
              <tr key={l.key}>
                <td className="px-3 py-3">
                  <div className="font-semibold">{l.desc}</div>
                  <div className="text-xs text-slate-500">{l.sub}</div>
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{money(l.ex)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{money(gstCents(l.ex))}</td>
                <td className="px-3 py-3 text-right tabular-nums">{money(incCents(l.ex))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="ml-auto mt-4 w-full max-w-xs space-y-1 text-sm">
        <div className="flex justify-between"><dt>Subtotal (ex. GST)</dt><dd className="tabular-nums">{money(subtotal)}</dd></div>
        <div className="flex justify-between"><dt>GST (10%)</dt><dd className="tabular-nums">{money(gst)}</dd></div>
        <div className="flex justify-between border-t-2 border-slate-900 pt-2 text-lg font-extrabold"><dt>Total Due (A$ inc. GST)</dt><dd className="tabular-nums">{money(total)}</dd></div>
      </dl>

      <p className="mt-6 text-xs text-slate-500">
        All amounts in Australian dollars. Extra work was approved by the customer via their tracking link, with timestamps recorded.
        {skipped > 0 && ` ${skipped} declined or pending ${skipped === 1 ? "item is" : "items are"} not included.`} Payment due on vehicle pickup.
      </p>
    </article>
  );
}
