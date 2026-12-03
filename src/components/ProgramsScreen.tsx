"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Clock, Play } from "lucide-react";
import { useCue } from "@/lib/cue/useCue";
import { PROGRAMS, type Program } from "@/lib/data/programs";
import { fmtF, heatTint } from "@/lib/format";
import type { Unit } from "@/lib/cue/engine";

export function ProgramsScreen() {
  const [s, engine] = useCue();
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(PROGRAMS[0].id);
  const unit = s.settings.unit;

  const start = (p: Program) => {
    engine?.startProgram(p.id);
    router.push("/");
  };

  return (
    <div>
      <div className="mb-5 max-w-[62ch]">
        <h1 className="font-display text-[34px] font-semibold leading-tight">Programs</h1>
        <p className="mt-1 text-[16px] text-steel-700">
          Step-by-step cooks. Each step sets the burner for you, waits for the pan to heat, times what needs timing and tells you when to move on.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {PROGRAMS.map((p) => {
          const expanded = open === p.id;
          return (
            <article key={p.id} className={`plate overflow-hidden ${expanded ? "md:col-span-2" : ""}`}>
              <button className="flex w-full text-left" onClick={() => setOpen(expanded ? null : p.id)} aria-expanded={expanded}>
                <div className="relative w-36 flex-none self-stretch bg-glass sm:w-44">
                  {p.image ? <Image src={p.image} alt="" fill sizes="176px" className="object-cover" /> : <HeatProfile p={p} />}
                </div>
                <div className="min-w-0 flex-1 p-4">
                  <h2 className="font-display text-[22px] font-semibold leading-tight">{p.title}</h2>
                  <p className="mt-1 text-[14.5px] text-steel-700">{p.summary}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-steel-500">
                    <span className="flex items-center gap-1">
                      <Clock size={13} aria-hidden /> about {p.minutes} min
                    </span>
                    <span>{p.vessel === "pot" ? "Chef's Pot" : "Fry pan"}</span>
                    <span>{p.steps.length} steps</span>
                  </div>
                </div>
              </button>
              {expanded && <Details p={p} unit={unit} onStart={() => start(p)} />}
            </article>
          );
        })}
      </div>
    </div>
  );
}

function Details({ p, unit, onStart }: { p: Program; unit: Unit; onStart: () => void }) {
  return (
    <div className="grid gap-6 border-t border-steel-200 p-5 md:grid-cols-[1fr_1.4fr]">
      <div>
        {p.image && (
          <div className="relative mb-4 aspect-[4/3] overflow-hidden rounded-xl">
            <Image src={p.image} alt={`${p.title} ingredients`} fill sizes="(min-width: 768px) 40vw, 100vw" className="object-cover" />
          </div>
        )}
        {p.finishImage && (
          <>
            <h3 className="text-[15px] font-semibold">How it should look</h3>
            <div className="relative mb-4 mt-1 aspect-[4/3] overflow-hidden rounded-xl">
              <Image src={p.finishImage} alt={`Finished ${p.title.toLowerCase()}`} fill sizes="(min-width: 768px) 40vw, 100vw" className="object-cover" />
            </div>
          </>
        )}
        {p.ingredients && (
          <>
            <h3 className="text-[15px] font-semibold">You&apos;ll need</h3>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[15px] text-steel-700">
              {p.ingredients.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </>
        )}
        {p.note && <p className="mt-3 text-[13px] text-steel-500">{p.note}</p>}
      </div>
      <div>
        <h3 className="text-[15px] font-semibold">Steps</h3>
        <ol className="mt-2 space-y-3">
          {p.steps.map((st, i) => (
            <li key={i} className="flex gap-3">
              <span className="numeric mt-0.5 w-5 flex-none text-right text-[15px] font-semibold text-steel-500">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">{st.title}</span>
                  <span className="numeric whitespace-nowrap text-[14px] font-semibold" style={{ color: st.heat.kind === "temp" ? heatTint(st.heat.f) : undefined }}>
                    {st.prep ? "prep" : st.heat.kind === "temp" ? fmtF(st.heat.f, unit) : st.heat.kind === "power" ? `${st.heat.pct}%` : "off"}
                    {st.seconds ? ` · ${st.seconds >= 60 ? `${Math.round(st.seconds / 60)} min` : `${st.seconds}s`}` : st.preheat ? " · until hot" : ""}
                  </span>
                </div>
                <p className="text-[14.5px] leading-relaxed text-steel-700">{st.detail}</p>
              </div>
            </li>
          ))}
        </ol>
        <button className="key key-dark mt-5 w-full py-3.5 text-[17px]" onClick={onStart}>
          <Play size={18} aria-hidden /> Start {p.title.toLowerCase()}
        </button>
      </div>
    </div>
  );
}

/** The program's temperature plan drawn on glass, in place of a photo. */
function HeatProfile({ p }: { p: Program }) {
  const W = 176;
  const H = 140;
  const weights = p.steps.map((s) => Math.max(1, Math.min(6, (s.seconds ?? 90) / 90)));
  const total = weights.reduce((a, b) => a + b, 0);
  const temps = p.steps.map((s) => (s.heat.kind === "temp" ? s.heat.f : s.heat.kind === "power" ? 180 + s.heat.pct * 2.5 : 70));
  const Y = (f: number) => H - 18 - ((f - 70) / (480 - 70)) * (H - 36);
  const starts = weights.map((_, i) => 10 + ((W - 20) * weights.slice(0, i).reduce((a, b) => a + b, 0)) / total);
  const segs = p.steps.map((_, i) => ({ x1: starts[i], x2: starts[i] + ((W - 20) * weights[i]) / total, y: Y(temps[i]), f: temps[i] }));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" aria-hidden preserveAspectRatio="none">
      <circle cx={W / 2} cy={H / 2} r={H / 2 - 8} fill="none" stroke="#33383d" strokeWidth="1" />
      {segs.map((s, i) => (
        <g key={i}>
          {i > 0 && <line x1={s.x1} y1={segs[i - 1].y} x2={s.x1} y2={s.y} stroke="#5c636a" strokeWidth="1.5" />}
          <line x1={s.x1} y1={s.y} x2={s.x2} y2={s.y} stroke={heatTint(s.f)} strokeWidth="4" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  );
}
