import type { ReactNode } from "react";
import { STAGES, type ExtraItem, type Stage } from "@/lib/types";

export function RegoPlate({ rego, small = false }: { rego: string; small?: boolean }) {
  return (
    <span
      className={`inline-flex shrink-0 flex-col items-center whitespace-nowrap rounded-md border-2 border-[#7f1d1d] bg-gradient-to-b from-white to-stone-100 px-3 leading-none shadow-sm ${
        small ? "py-0.5" : "py-1"
      }`}
      aria-label={`Registration ${rego}`}
    >
      <span className="text-[8px] font-bold uppercase tracking-[0.2em] text-[#7f1d1d]">Queensland</span>
      <span
        className={`font-mono font-extrabold tracking-[0.12em] text-[#7f1d1d] ${small ? "text-base" : "text-xl"}`}
      >
        {rego}
      </span>
      <span className="text-[7px] font-semibold uppercase tracking-[0.18em] text-[#7f1d1d]/80">Sunshine State</span>
    </span>
  );
}

export function StageSteps({ stageIndex }: { stageIndex: number }) {
  return (
    <ol className="mt-4 grid gap-2 sm:grid-cols-3 lg:grid-cols-6" aria-label="Repair stages">
      {STAGES.map((name, i) => {
        const state = i < stageIndex ? "done" : i === stageIndex ? "active" : "todo";
        const tone =
          state === "done"
            ? "border-emerald/40 bg-emerald/10 text-emerald-900"
            : state === "active"
              ? stageIndex === STAGES.length - 1
                ? "border-emerald bg-emerald text-white"
                : "border-amber bg-amber/15 text-amber-950 ring-2 ring-amber/40"
              : "border-slate-200 bg-white text-slate-400";
        return (
          <li
            key={name}
            aria-current={state === "active" ? "step" : undefined}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[13px] font-semibold ${tone}`}
          >
            <span
              className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-extrabold ${
                state === "done" ? "bg-emerald text-white" : state === "active" ? "bg-slate-900 text-white" : "bg-slate-100"
              }`}
            >
              {state === "done" ? "✓" : i + 1}
            </span>
            {name}
          </li>
        );
      })}
    </ol>
  );
}

export function StagePill({ stage, waiting }: { stage: Stage; waiting?: boolean }) {
  const ready = stage === "Ready for Pickup";
  const tone = waiting
    ? "bg-amber/15 text-amber-900 border-amber/50"
    : ready
      ? "bg-emerald/15 text-emerald-900 border-emerald/50"
      : "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${tone}`}>
      <span
        className={`size-2 rounded-full ${waiting ? "bg-amber" : ready ? "bg-emerald" : "bg-slate-400"}`}
        aria-hidden
      />
      {stage}
    </span>
  );
}

export function StatusBadge({ status }: { status: ExtraItem["status"] }) {
  const map = {
    pending: "bg-amber/15 text-amber-900 border-amber/60",
    approved: "bg-emerald/15 text-emerald-900 border-emerald/60",
    declined: "bg-danger/10 text-red-800 border-danger/50",
  } as const;
  return (
    <span
      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold capitalize ${map[status]}`}
    >
      {status}
    </span>
  );
}

export function Card({
  children,
  className = "",
  as: Tag = "section",
}: {
  children: ReactNode;
  className?: string;
  as?: "section" | "div" | "article";
}) {
  return (
    <Tag className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 ${className}`}>
      {children}
    </Tag>
  );
}

export function InspectionPhoto({
  photoKey,
  alt,
  className = "",
}: {
  photoKey: string;
  alt: string;
  className?: string;
}) {
  return (
    // Bundled SVGs are already optimised; next/image adds nothing for vector assets.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/images/${photoKey}.svg`}
      alt={alt}
      width={800}
      height={600}
      loading="lazy"
      className={`aspect-[4/3] w-full rounded-xl bg-slate-900 object-cover ${className}`}
    />
  );
}
