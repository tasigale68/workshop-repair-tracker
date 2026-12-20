export default function AygBanner() {
  return (
    <aside
      aria-label="Ask Yr Grandpa"
      className="no-print mt-10 border-t border-slate-200 bg-white/70 px-4 py-6 text-center text-[13px] text-slate-600"
    >
      <p className="font-semibold text-slate-800">
        Custom-built for your workshop by Ask Yr Grandpa —{" "}
        <a
          href="mailto:a4@askyrgrandpa.com?subject=Free%2015-min%20call%20-%20Workshop%20Repair%20Tracker"
          className="text-amber-700 underline decoration-amber/60 underline-offset-2 hover:text-amber-800"
        >
          Book a free 15-min call
        </a>
      </p>
      <p className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
        <span>Kelly (Gus&apos;s AI Exec Agent)</span>
        <span aria-hidden>•</span>
        <a href="tel:0468071489" className="hover:underline">0468 071 489</a>
        <span aria-hidden>•</span>
        <a href="mailto:kelly@askyrgrandpa.com" className="hover:underline">kelly@askyrgrandpa.com</a>
        <span aria-hidden>•</span>
        <a href="mailto:a4@askyrgrandpa.com" className="hover:underline">a4@askyrgrandpa.com</a>
      </p>
    </aside>
  );
}
