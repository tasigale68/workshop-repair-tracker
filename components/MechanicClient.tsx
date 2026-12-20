"use client";

import Link from "next/link";
import { useState } from "react";
import { Card, InspectionPhoto, RegoPlate } from "@/components/ui";
import { api, refreshAll, usePolled, useBrand } from "@/lib/client";
import { gstCents, incCents, money, toCents } from "@/lib/format";
import { approvalSms } from "@/lib/sms";
import { PHOTO_KEYS, PHOTOS, STAGES, type ExtraItem, type Job, type PhotoKey } from "@/lib/types";

interface TranslateResponse {
  plainEnglish: string;
  recognised: boolean;
  ignoredPricing: boolean;
}

export default function MechanicClient() {
  const brand = useBrand();
  const { data, reload } = usePolled<{ jobs: Job[] }>("/api/staff/jobs", 4000);
  const jobs = data?.jobs ?? [];

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const job = jobs.find((j) => j.id === selectedId) ?? jobs[0];

  const [photo, setPhoto] = useState<PhotoKey>("brake-rotor");
  const [shorthand, setShorthand] = useState("");
  const [plain, setPlain] = useState("");
  const [priceText, setPriceText] = useState("");
  const [translating, setTranslating] = useState(false);
  const [translateNote, setTranslateNote] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<{ job: Job; item: ExtraItem } | null>(null);
  const [copied, setCopied] = useState(false);

  const price = Number.parseFloat(priceText.replace(/[^\d.]/g, ""));
  const priceOk = Number.isFinite(price) && price > 0;
  const exC = priceOk ? toCents(price) : 0;
  const canSend = !!job && priceOk && shorthand.trim() !== "" && plain.trim() !== "" && !sending;

  function pick(id: string) {
    setSelectedId(id);
    setSent(null);
    setError("");
  }

  async function setStage(stage: string) {
    if (!job || stage === job.stage) return;
    setError("");
    const r = await api<{ job: Job }>(`/api/staff/jobs/${job.id}`, { method: "PATCH", body: { stage } });
    if (!r.ok) return setError(r.data.error ?? "Could not update the stage");
    await reload();
    refreshAll();
  }

  async function translate() {
    if (!shorthand.trim()) return setError("Type or tap a shorthand note first");
    setError("");
    setTranslating(true);
    const r = await api<TranslateResponse>("/api/translate", { method: "POST", body: { shorthand } });
    setTranslating(false);
    if (!r.ok) return setError(r.data.error ?? "Translation failed");
    setPlain(r.data.plainEnglish);
    setTranslateNote(
      r.data.ignoredPricing
        ? "Dollar amounts were ignored. You set the price below."
        : r.data.recognised
          ? "Translated. Edit the wording if you like."
          : "No known terms found, so we kept your wording. Please edit before sending.",
    );
  }

  async function send() {
    if (!job || !canSend) return;
    setSending(true);
    setError("");
    const r = await api<{ job: Job }>(`/api/staff/jobs/${job.id}/extra-work`, {
      method: "POST",
      body: { photo, note: shorthand, plain, price },
    });
    setSending(false);
    if (!r.ok) return setError(r.data.error ?? "Could not send the request");
    const item = r.data.job.items[r.data.job.items.length - 1];
    setSent({ job: r.data.job, item });
    setShorthand("");
    setPlain("");
    setPriceText("");
    setTranslateNote("");
    await reload();
    refreshAll();
  }

  async function copySms(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Copy is blocked in this browser. Select the text instead.");
    }
  }

  if (!job) {
    return <div className="mx-auto max-w-md p-6" aria-busy="true"><div className="h-40 animate-pulse rounded-2xl bg-slate-200" /></div>;
  }

  const stageIdx = STAGES.indexOf(job.stage);
  const trackUrl = brand.trackUrl(job.token);

  return (
    <div className="mx-auto max-w-2xl space-y-4 px-3 py-4 sm:py-6">
      <header>
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-700">Mechanic mobile</p>
        <h1 className="text-2xl font-extrabold">{brand.shop}</h1>
        <p className="text-sm text-slate-600">{brand.suburb} · Bay screen</p>
      </header>

      {/* Vehicle selector */}
      <nav aria-label="Select vehicle" className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {jobs.map((j) => {
          const active = j.id === job.id;
          const waiting = j.items.some((i) => i.status === "pending");
          return (
            <button
              key={j.id}
              type="button"
              onClick={() => pick(j.id)}
              aria-pressed={active}
              className={`relative shrink-0 rounded-full border px-4 py-2.5 text-sm font-bold transition ${
                active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700"
              }`}
            >
              Bay {j.bay} {j.model.split(" ")[0]}
              {waiting && <span className="absolute -right-0.5 -top-0.5 size-3 animate-pulse rounded-full bg-amber ring-2 ring-white" aria-label="Waiting on customer" />}
            </button>
          );
        })}
      </nav>

      {/* Vehicle + stage stepper */}
      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold">{job.year} {job.make} {job.model}</h2>
            <p className="text-sm text-slate-600">{job.customer} · {job.phone}</p>
            <p className="mt-1 text-sm font-medium">{job.service}</p>
          </div>
          <RegoPlate rego={job.rego} small />
        </div>

        <h3 className="mt-4 text-xs font-bold uppercase tracking-wide text-slate-500">Live stage (tap to update instantly)</h3>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {STAGES.map((s, i) => (
            <button
              key={s}
              type="button"
              onClick={() => setStage(s)}
              aria-pressed={i === stageIdx}
              className={`min-h-12 rounded-xl border px-2 py-2 text-[13px] font-bold leading-tight transition ${
                i === stageIdx
                  ? "border-amber bg-amber text-slate-900 shadow"
                  : i < stageIdx
                    ? "border-emerald/40 bg-emerald/10 text-emerald-900"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-400"
              }`}
            >
              {i < stageIdx ? "✓ " : `${i + 1}. `}
              {s}
            </button>
          ))}
        </div>
        {stageIdx < STAGES.length - 1 && (
          <button
            type="button"
            onClick={() => setStage(STAGES[stageIdx + 1])}
            className="mt-3 w-full rounded-xl bg-slate-900 py-3 font-bold text-white active:scale-[0.99]"
          >
            Next: {STAGES[stageIdx + 1]} →
          </button>
        )}
      </Card>

      {/* Existing requests */}
      {job.items.length > 0 && (
        <Card>
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Extra work on this job</h3>
          <ul className="mt-2 divide-y divide-slate-100">
            {job.items.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 truncate font-medium">{i.note}</span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${
                    i.status === "approved" ? "bg-emerald/15 text-emerald-800" : i.status === "declined" ? "bg-danger/10 text-red-800" : "bg-amber/20 text-amber-900"
                  }`}
                >
                  {i.status === "pending" ? "Waiting on customer" : i.status}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Add extra work */}
      <Card>
        <h2 className="text-lg font-extrabold">Add Extra Work / Send Approval Request</h2>
        <p className="text-sm text-slate-600">Snap it, say it, price it. Your customer approves in one tap, with no phone tag.</p>

        <fieldset className="mt-4">
          <legend className="text-xs font-bold uppercase tracking-wide text-slate-500">1. Inspection photo</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {PHOTO_KEYS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setPhoto(k)}
                aria-pressed={photo === k}
                className={`overflow-hidden rounded-xl border-2 text-left transition ${
                  photo === k ? "border-amber ring-2 ring-amber/40" : "border-slate-200"
                }`}
              >
                <InspectionPhoto photoKey={k} alt={PHOTOS[k].alt} className="rounded-none" />
                <span className="block px-2 py-1.5 text-xs font-bold leading-tight">{PHOTOS[k].label}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <div className="mt-4">
          <label htmlFor="shorthand" className="text-xs font-bold uppercase tracking-wide text-slate-500">
            2. Mechanic shorthand
          </label>
          <input
            id="shorthand"
            value={shorthand}
            onChange={(e) => setShorthand(e.target.value)}
            maxLength={140}
            placeholder="e.g. front pads 2mm, rotors scored"
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 text-base outline-none focus:border-amber focus:ring-2 focus:ring-amber/30"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            {PHOTO_KEYS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setShorthand(PHOTOS[k].chip);
                  setPhoto(k);
                }}
                className="rounded-full border border-slate-300 bg-slate-50 px-3 py-1.5 text-left text-xs font-semibold text-slate-700 hover:border-amber hover:bg-amber/10"
              >
                &ldquo;{PHOTOS[k].chip}&rdquo;
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={translate}
            disabled={translating}
            className="mt-3 w-full rounded-xl bg-slate-900 py-3 font-bold text-white disabled:opacity-60"
          >
            {translating ? "Translating…" : "✨ Translate to Plain English"}
          </button>
        </div>

        <div className="mt-4">
          <label htmlFor="plain" className="text-xs font-bold uppercase tracking-wide text-slate-500">
            3. Plain English for the customer (edit freely)
          </label>
          <textarea
            id="plain"
            value={plain}
            onChange={(e) => setPlain(e.target.value)}
            maxLength={420}
            rows={5}
            placeholder="Tap “Translate to Plain English” or write your own explanation."
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 text-base leading-relaxed outline-none focus:border-amber focus:ring-2 focus:ring-amber/30"
          />
          {translateNote && <p className="mt-1 text-xs font-medium text-slate-600">{translateNote}</p>}
        </div>

        <div className="mt-4">
          <label htmlFor="price" className="text-xs font-bold uppercase tracking-wide text-slate-500">
            4. Exact price (A$ ex. GST)
          </label>
          <div className="mt-1 flex items-center rounded-xl border border-slate-300 focus-within:border-amber focus-within:ring-2 focus-within:ring-amber/30">
            <span className="pl-3 font-bold text-slate-500">A$</span>
            <input
              id="price"
              inputMode="decimal"
              value={priceText}
              onChange={(e) => setPriceText(e.target.value)}
              placeholder="480.00"
              className="w-full rounded-xl bg-transparent px-2 py-3 text-lg font-bold outline-none"
            />
          </div>
          <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm tabular-nums text-slate-700 ring-1 ring-slate-200" aria-live="polite">
            {money(exC)} + 10% GST ({money(gstCents(exC))}) = <strong>Total {money(incCents(exC))}</strong>
          </p>
          <p className="mt-1 text-xs font-semibold text-emerald-800">🔒 You set the exact price. AI never touches pricing.</p>
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-semibold text-red-800">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={send}
          disabled={!canSend}
          className="mt-4 min-h-14 w-full rounded-xl bg-amber px-4 py-3 text-lg font-extrabold text-slate-900 shadow-md shadow-amber/30 transition disabled:cursor-not-allowed disabled:opacity-50"
        >
          {sending ? "Sending…" : "Send Approval Request to Customer"}
        </button>
        {!canSend && !sending && (
          <p className="mt-1 text-center text-xs text-slate-500">Add shorthand, a plain-English explanation and a price to send.</p>
        )}
      </Card>

      {/* SMS preview */}
      {sent && (
        <Card className="pop-in border-emerald/50 bg-emerald/5">
          <h2 className="font-extrabold text-emerald-900">✓ Approval request sent. {sent.job.customer} just received:</h2>
          <div className="mt-3 max-w-sm break-words [overflow-wrap:anywhere] rounded-2xl rounded-bl-sm bg-slate-200 px-4 py-3 text-[15px] leading-snug text-slate-900 shadow-inner">
            {approvalSms(brand.shop, sent.job, sent.item, brand.trackUrl(sent.job.token))}
          </div>
          <p className="mt-1 text-xs text-slate-500">SMS preview · to {sent.job.phone} · stage moved to Awaiting Approval</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <Link
              href={brand.href(`/track/${sent.job.token}`)}
              className="rounded-xl bg-slate-900 px-4 py-3 text-center font-bold text-white"
            >
              Preview Customer Screen →
            </Link>
            <button
              type="button"
              onClick={() => copySms(approvalSms(brand.shop, sent.job, sent.item, brand.trackUrl(sent.job.token)))}
              className="rounded-xl border border-slate-300 bg-white px-4 py-3 font-bold"
            >
              {copied ? "Copied ✓" : "Copy SMS"}
            </button>
          </div>
        </Card>
      )}

      <p className="text-center text-xs text-slate-500">
        Customer link for this job: <span className="break-all font-mono">{trackUrl}</span>
      </p>
    </div>
  );
}
