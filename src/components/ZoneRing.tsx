"use client";

import { cToF, type CueState } from "@/lib/cue/engine";
import { fmtTemp, heatTint } from "@/lib/format";
import { useNow } from "@/lib/useNow";

const MIN_F = 60;
const MAX_F = 500;
const R = 178;
const SWEEP = 270;
const C = 2 * Math.PI * R;
const ARC = (C * SWEEP) / 360;

const angleFor = (f: number) => 135 + (SWEEP * Math.max(0, Math.min(1, (f - MIN_F) / (MAX_F - MIN_F))));

/** The Cue zone as it looks on the cooktop glass, with the live pan temperature inside. */
export function ZoneRing({ s }: { s: CueState }) {
  const now = useNow(2000);
  const unit = s.settings.unit;
  const panF = s.panC == null ? null : cToF(s.panC);
  const targetF = s.heat?.kind === "temp" ? cToF(s.heat.c) : null;
  const frac = panF == null ? 0 : Math.max(0, Math.min(1, (panF - MIN_F) / (MAX_F - MIN_F)));
  const stale = s.panAt > 0 && now - s.panAt > 10_000;
  const heating = !!s.heat && s.status?.control === 7;
  const tint = heatTint(panF);

  let caption = "Pan temperature";
  if (s.phase !== "connected") caption = "Not connected";
  else if (panF == null) caption = "Waiting for the pan";
  else if (stale) caption = "Pan reading is old";
  else if (s.heat?.kind === "temp" && targetF != null) caption = Math.abs(panF - targetF) <= 6 ? `Holding ${fmtTemp(s.heat.c, unit)}°` : panF < targetF ? `Heating to ${fmtTemp(s.heat.c, unit)}°` : `Cooling to ${fmtTemp(s.heat.c, unit)}°`;
  else if (s.heat?.kind === "power") caption = `Fixed power ${s.heat.pct}%`;

  const tick = (f: number, len: number, width: number, color: string) => {
    const a = (angleFor(f) * Math.PI) / 180;
    const r1 = R + 16;
    const r2 = R + 16 + len;
    return <line x1={200 + r1 * Math.cos(a)} y1={200 + r1 * Math.sin(a)} x2={200 + r2 * Math.cos(a)} y2={200 + r2 * Math.sin(a)} stroke={color} strokeWidth={width} strokeLinecap="round" />;
  };

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[440px]">
      <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full" role="img" aria-label={`${caption}: ${fmtTemp(s.panC, unit)} degrees ${unit}`}>
        <defs>
          <radialGradient id="glass" cx="38%" cy="30%" r="80%">
            <stop offset="0" stopColor="#2a2e33" />
            <stop offset="0.55" stopColor="#17191c" />
            <stop offset="1" stopColor="#0f1012" />
          </radialGradient>
          <radialGradient id="warmth" cx="50%" cy="50%" r="50%">
            <stop offset="0.55" stopColor={tint} stopOpacity={0} />
            <stop offset="1" stopColor={tint} stopOpacity={heating ? 0.22 : 0} />
          </radialGradient>
        </defs>
        <rect x="2" y="2" width="396" height="396" rx="28" fill="url(#glass)" stroke="#0b0c0d" />
        <rect x="2" y="2" width="396" height="396" rx="28" fill="url(#warmth)" />
        {/* printed zone markings */}
        <circle cx="200" cy="200" r="150" fill="none" stroke="#4a5057" strokeWidth="1.25" />
        <circle cx="200" cy="200" r="142" fill="none" stroke="#33383d" strokeWidth="0.75" />
        {/* scale */}
        <circle cx="200" cy="200" r={R} fill="none" stroke="#2c3035" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${ARC} ${C}`} transform="rotate(135 200 200)" />
        {frac > 0.002 && (
          <circle
            cx="200"
            cy="200"
            r={R}
            fill="none"
            stroke={tint}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={`${ARC * frac} ${C}`}
            transform="rotate(135 200 200)"
            style={{ transition: "stroke-dasharray 900ms ease, stroke 900ms ease" }}
          />
        )}
        {[100, 200, 300, 400, 500].map((f) => (
          <g key={f}>{tick(f, 6, 1.5, "#5c636a")}</g>
        ))}
        {targetF != null && tick(targetF, 14, 3.5, "#ffffff")}
        <text x="200" y="384" textAnchor="middle" fontSize="11" fill="#6e767d" letterSpacing="2" fontFamily="var(--font-display)">
          CUE
        </text>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
        <div className="numeric flex items-start font-semibold leading-none" style={{ fontSize: "clamp(72px, 16vw, 128px)" }}>
          <span>{fmtTemp(s.panC, unit)}</span>
          <span className="mt-[0.12em] text-[0.3em] font-medium text-steel-300">°{unit}</span>
        </div>
        <div className="mt-2 text-[15px] text-steel-300">{caption}</div>
      </div>
    </div>
  );
}
