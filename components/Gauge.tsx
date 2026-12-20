"use client";

import { useEffect, useState } from "react";
import { STAGES } from "@/lib/types";

const CX = 200;
const CY = 200;
const R = 150;
const W = 24;

const polar = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return [CX + r * Math.cos(a), CY + r * Math.sin(a)] as const;
};

function arc(r: number, a1: number, a2: number) {
  const [x1, y1] = polar(r, a1);
  const [x2, y2] = polar(r, a2);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

const SEG = 180 / STAGES.length;
const needleDeg = (i: number) => -90 + SEG / 2 + i * SEG;

export default function Gauge({ stageIndex }: { stageIndex: number }) {
  const target = needleDeg(stageIndex);
  // Start parked at the far left so the needle visibly sweeps to the live stage.
  const [shown, setShown] = useState(-90);
  useEffect(() => {
    let id2 = 0;
    const id1 = requestAnimationFrame(() => {
      id2 = requestAnimationFrame(() => setShown(target));
    });
    return () => {
      cancelAnimationFrame(id1);
      cancelAnimationFrame(id2);
    };
  }, [target]);

  const ready = stageIndex === STAGES.length - 1;
  const activeColour = ready ? "#10b981" : "#f59e0b";

  return (
    <figure className="mx-auto w-full max-w-[460px]">
      <svg
        viewBox="0 0 400 250"
        role="img"
        aria-label={`Repair progress: stage ${stageIndex + 1} of ${STAGES.length}, ${STAGES[stageIndex]}`}
        className="w-full"
      >
        <defs>
          <radialGradient id="hub" cx="40%" cy="35%" r="75%">
            <stop offset="0" stopColor="#475569" />
            <stop offset="1" stopColor="#0f172a" />
          </radialGradient>
          <filter id="needleShadow" x="-50%" y="-20%" width="200%" height="140%">
            <feDropShadow dx="0" dy="2" stdDeviation="2" floodOpacity=".35" />
          </filter>
        </defs>

        <path d={arc(R + W / 2 + 10, 180, 360)} fill="none" stroke="#e2e8f0" strokeWidth="2" />
        {STAGES.map((name, i) => {
          const a1 = 180 + i * SEG + 1.5;
          const a2 = 180 + (i + 1) * SEG - 1.5;
          const done = i < stageIndex;
          const active = i === stageIndex;
          const stroke = done ? "#10b981" : active ? activeColour : "#cbd5e1";
          const [lx, ly] = polar(R - W / 2 - 16, 180 + i * SEG + SEG / 2);
          return (
            <g key={name}>
              <path d={arc(R, a1, a2)} fill="none" stroke={stroke} strokeWidth={W} strokeLinecap="butt">
                <title>{`${i + 1}. ${name}`}</title>
              </path>
              <text
                x={lx}
                y={ly + 5}
                textAnchor="middle"
                fontSize="15"
                fontWeight="800"
                fill={done || active ? "#0f172a" : "#94a3b8"}
              >
                {i + 1}
              </text>
            </g>
          );
        })}

        {/* needle */}
        <g transform={`translate(${CX} ${CY})`}>
          <g
            className="gauge-needle"
            style={{
              transform: `rotate(${shown}deg)`,
              transition: "transform 1.4s cubic-bezier(0.34, 1.45, 0.64, 1)",
            }}
            filter="url(#needleShadow)"
          >
            <path d="M-7 4 L0 -138 L7 4 Z" fill="#ef4444" />
            <path d="M0 -138 L7 4 L0 4 Z" fill="#b91c1c" />
          </g>
          <circle r="17" fill="url(#hub)" stroke="#0f172a" strokeWidth="2" />
          <circle r="5" fill="#f59e0b" />
        </g>

        <text x={CX} y={CY + 40} textAnchor="middle" fontSize="12" fontWeight="700" fill="#64748b" letterSpacing="1.5">
          STAGE {stageIndex + 1} OF {STAGES.length}
        </text>
      </svg>
      <figcaption className="text-center text-xl font-extrabold tracking-tight text-slate-900">
        {STAGES[stageIndex]}
      </figcaption>
    </figure>
  );
}
