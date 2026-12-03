"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { Check, Minus, Pause, Play, Plus, Power, RotateCcw, SkipForward, Square } from "lucide-react";
import { cToF, fToC, type CueEngine, type CueState } from "@/lib/cue/engine";
import { useCue } from "@/lib/cue/useCue";
import { programById } from "@/lib/data/programs";
import { CUSTOM_POWER, CUSTOM_TEMP, MODES, type CookMode } from "@/lib/data/modes";
import { cookwareSensorLabel } from "@/lib/cue/protocol";
import { fmtClock, fmtF, fmtTempUnit, heatTint } from "@/lib/format";
import { useNow } from "@/lib/useNow";
import { ZoneRing } from "./ZoneRing";
import { TempTrace } from "./TempTrace";

export function CookScreen() {
  const [s, engine] = useCue();
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
      <section aria-label="Pan" className="flex flex-col gap-4">
        <ZoneRing s={s} />
        <Readouts s={s} />
      </section>
      <section aria-label="Control" className="flex flex-col gap-4">
        {engine && <Control s={s} engine={engine} />}
      </section>
      <section className="plate p-4 lg:col-span-2">
        <h2 className="mb-2 text-[15px] font-semibold text-steel-700">Last 15 minutes</h2>
        <TempTrace s={s} />
      </section>
    </div>
  );
}

function Readouts({ s }: { s: CueState }) {
  const now = useNow();
  const unit = s.settings.unit;
  const cookware = s.cookware.find((c) => c.id === s.linkedId);
  const items: [string, string][] = [
    ["Burner power", s.status ? `${s.status.currentPct}%` : "–"],
    ["Drawing", s.watts != null ? `${Math.round(s.watts)} W` : "–"],
    ["Glass", s.glassC != null ? fmtTempUnit(s.glassC, unit) : "–"],
    ["Timer", s.timer ? fmtClock((s.timer.endsAt - now) / 1000) : "–"],
  ];
  return (
    <div className="plate grid grid-cols-2 gap-px overflow-hidden p-0 sm:grid-cols-4">
      {items.map(([k, v]) => (
        <div key={k} className="bg-steel-50 px-4 py-3">
          <div className="numeric text-[26px] font-semibold leading-tight">{v}</div>
          <div className="text-[13px] text-steel-500">{k}</div>
        </div>
      ))}
      <div className="col-span-2 bg-steel-50 px-4 py-2.5 text-[13px] text-steel-500 sm:col-span-4">
        {cookware?.name ?? (s.linkedId && s.linkedId !== "00:00:00:00:00:00" ? "Cue cookware" : "No cookware linked")}
        {s.status && ` · sensor ${cookwareSensorLabel[s.status.cookwareSensor]?.toLowerCase() ?? s.status.cookwareSensor}`}
        {s.status && !s.status.cookwarePresent && " · nothing on the zone"}
      </div>
    </div>
  );
}

function Control({ s, engine }: { s: CueState; engine: CueEngine }) {
  const program = s.program ? programById(s.program.id) : null;
  const now = useNow();
  const panAwake = s.panAt > 0 && now - s.panAt < 12_000;
  const ready = s.phase === "connected" && s.status?.control === 7;
  return (
    <>
      {(!ready || !panAwake) && <GetReady s={s} engine={engine} />}
      {program && s.program ? <ProgramRunner s={s} engine={engine} /> : <Freestyle s={s} engine={engine} ready={ready} />}
      {s.phase === "connected" && (
        <button className="key key-signal w-full py-4 text-lg tracking-wide" onClick={() => engine.off()}>
          <Power size={20} aria-hidden /> Off
        </button>
      )}
    </>
  );
}

/** The three things that must be true before this page can heat anything. */
function GetReady({ s, engine }: { s: CueState; engine: CueEngine }) {
  const now = useNow();
  const connected = s.phase === "connected";
  const on = connected && (s.status?.control ?? 0) > 0;
  const linked = !!s.linkedId && s.linkedId !== "00:00:00:00:00:00";
  const steps = [
    {
      done: connected,
      text: "Connect to the cooktop",
      action: !connected && (
        <button className="key key-dark mt-2 py-1.5 text-sm" onClick={() => engine.connect()} disabled={!s.bluetooth}>
          Connect cooktop
        </button>
      ),
    },
    { done: on, text: "Turn the cooktop on" },
    { done: connected && s.status?.control === 7, text: "Press the Cue button on the front-right zone" },
    {
      done: connected && s.panAt > 0 && now - s.panAt < 12_000,
      text: "Wake the pan: double-tap the end of its handle",
      action: connected && !(s.panAt > 0 && now - s.panAt < 12_000) && (
        <button className="key mt-2 py-1.5 text-sm" onClick={() => engine.relinkPan()}>
          Reconnect the pan
        </button>
      ),
    },
  ];
  return (
    <div className="plate p-5">
      <h2 className="font-display text-[22px] font-semibold">Before you cook</h2>
      <ol className="mt-3 space-y-3">
        {steps.map((st, i) => (
          <li key={st.text} className="flex gap-3">
            <span className={`mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full text-[13px] font-semibold ${st.done ? "bg-ok text-white" : "border border-steel-300 text-steel-500"}`}>
              {st.done ? <Check size={14} aria-hidden /> : i + 1}
            </span>
            <div className={st.done ? "text-steel-500" : ""}>
              {st.text}
              {st.action}
            </div>
          </li>
        ))}
      </ol>
      {connected && !linked && (
        <p className="mt-4 text-[14px] text-caution">
          The cooktop isn&apos;t linked to a pan yet. <Link className="underline" href="/cookware">Link your cookware</Link> so it can read the pan&apos;s temperature.
        </p>
      )}
      {!s.bluetooth && <p className="mt-4 text-[14px] text-caution">This browser can&apos;t use Bluetooth. Open the site in Chrome on your Mac.</p>}
    </div>
  );
}

const TIMER_CHOICES = [0, 60, 120, 180, 300, 600, 900, 1200, 1800, 2700, 3600];

function Freestyle({ s, engine, ready }: { s: CueState; engine: CueEngine; ready: boolean }) {
  const unit = s.settings.unit;
  const [mode, setMode] = useState<CookMode>(MODES[1]);
  const [value, setValue] = useState(MODES[1].value);
  const [timer, setTimer] = useState(0);
  const [onEnd, setOnEnd] = useState<"off" | "warm">("off");

  const pick = (m: CookMode) => {
    setMode(m);
    setValue(m.value);
  };
  const step = mode.kind === "temp" ? 5 : 1;
  const clamp = (v: number) => Math.max(mode.min, Math.min(Math.min(mode.max, mode.kind === "temp" ? s.settings.maxF : 100), v));
  const active = !!s.heat;

  const start = () => {
    if (mode.kind === "temp") void engine.setHeat({ kind: "temp", c: fToC(value), cap: mode.cap }, mode.name);
    else void engine.setHeat({ kind: "power", pct: value }, mode.name);
    if (timer) engine.startTimer(timer, onEnd);
    else if (s.timer) engine.cancelTimer();
    engine.requestNotifications();
  };

  return (
    <div className="plate p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-[22px] font-semibold">Freestyle</h2>
        <Link href="/programs" className="text-[14px] text-steel-500 underline-offset-4 hover:underline">
          Or follow a program
        </Link>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Cooking mode">
        {[...MODES, CUSTOM_TEMP, CUSTOM_POWER].map((m) => {
          const on = m.id === mode.id;
          return (
            <button
              key={m.id}
              role="radio"
              aria-checked={on}
              onClick={() => pick(m)}
              className={`rounded-xl border px-3 py-2 text-left transition-colors ${on ? "border-graphite bg-graphite text-white" : "border-steel-200 bg-white hover:border-steel-400"}`}
            >
              <div className="text-[15px] font-semibold leading-tight">{m.name}</div>
              <div className={`text-[12.5px] leading-snug ${on ? "text-steel-300" : "text-steel-500"}`}>
                {m.kind === "temp" ? fmtF(m.value, unit) : `${m.value}% power`}
                {m.vessel === "pot" ? " · Chef's Pot" : ""}
              </div>
            </button>
          );
        })}
      </div>
      <p className="mt-2 min-h-5 text-[14px] text-steel-500">{mode.hint}</p>

      <div className="mt-4 flex items-center gap-3">
        <button className="key h-14 w-14 p-0" aria-label="Lower" onClick={() => setValue((v) => clamp(v - step))}>
          <Minus size={20} aria-hidden />
        </button>
        <div className="flex-1 text-center">
          <div className="numeric text-[56px] font-semibold leading-none" style={{ color: mode.kind === "temp" ? heatTint(value) : undefined }}>
            {mode.kind === "temp" ? fmtF(value, unit) : `${value}%`}
          </div>
          <div className="mt-1 text-[13px] text-steel-500">{mode.kind === "temp" ? "pan temperature" : "burner power"}</div>
        </div>
        <button className="key h-14 w-14 p-0" aria-label="Higher" onClick={() => setValue((v) => clamp(v + step))}>
          <Plus size={20} aria-hidden />
        </button>
      </div>
      <input
        type="range"
        className="mt-4 w-full"
        min={mode.min}
        max={Math.min(mode.max, mode.kind === "temp" ? s.settings.maxF : 100)}
        step={step}
        value={value}
        onChange={(e) => setValue(Number(e.target.value))}
        aria-label={mode.kind === "temp" ? "Pan temperature" : "Burner power"}
      />

      <div className="mt-4 flex flex-wrap items-center gap-2 text-[15px]">
        <label htmlFor="timer" className="text-steel-700">
          Timer
        </label>
        <select id="timer" className="rounded-lg border border-steel-300 bg-white px-2 py-1.5" value={timer} onChange={(e) => setTimer(Number(e.target.value))}>
          {TIMER_CHOICES.map((t) => (
            <option key={t} value={t}>
              {t === 0 ? "None" : t < 60 ? `${t} s` : `${t / 60} min`}
            </option>
          ))}
        </select>
        {timer > 0 && (
          <>
            <span className="text-steel-500">then</span>
            <select className="rounded-lg border border-steel-300 bg-white px-2 py-1.5" value={onEnd} onChange={(e) => setOnEnd(e.target.value as "off" | "warm")}>
              <option value="off">turn off</option>
              <option value="warm">keep warm</option>
            </select>
          </>
        )}
      </div>

      <button className="key key-dark mt-5 w-full py-3.5 text-[17px]" onClick={start} disabled={s.phase !== "connected"}>
        <Play size={18} aria-hidden /> {active ? "Change to this" : "Start"}
      </button>
      {s.phase === "connected" && !ready && <p className="mt-2 text-center text-[13px] text-steel-500">It starts as soon as you press Cue on the cooktop.</p>}
      {active && s.heatLabel && (
        <p className="mt-3 text-center text-[14px] text-steel-700">
          Now: {s.heatLabel} · {s.heat?.kind === "temp" ? fmtF(cToF(s.heat.c), unit) : `${s.heat?.pct}%`}
        </p>
      )}
    </div>
  );
}

function ProgramRunner({ s, engine }: { s: CueState; engine: CueEngine }) {
  const now = useNow();
  const run = s.program!;
  const p = programById(run.id)!;
  const step = p.steps[run.step];
  const unit = s.settings.unit;
  const panF = s.panC == null ? null : cToF(s.panC);
  const elapsed = (now - run.stepStartedAt) / 1000;
  const remaining = step.seconds ? Math.max(0, step.seconds - elapsed) : 0;
  const isLast = run.step === p.steps.length - 1;
  const nextStep = p.steps[run.step + 1];

  let status: React.ReactNode = null;
  if (run.paused) {
    status = (
      <div className="rounded-xl border border-[#d9b66b] bg-[#fbf3e2] p-3 text-[14px] text-[#5f430e]">
        <div className="flex items-center gap-2 font-semibold">
          <Pause size={16} aria-hidden /> Paused
        </div>
        <p className="mt-1">{run.paused}</p>
        <button className="key mt-2 py-1.5 text-sm" onClick={() => engine.resume()} disabled={s.status?.control !== 7}>
          Resume this step
        </button>
      </div>
    );
  } else if (step.preheat && step.heat.kind === "temp") {
    const pct = panF == null ? 0 : Math.max(0, Math.min(1, (panF - 70) / (step.heat.f - 70)));
    const soakLeft = run.preheatReachedAt && step.soakSeconds ? Math.max(0, step.soakSeconds - (now - run.preheatReachedAt) / 1000) : 0;
    status = run.stepDone ? (
      <Banner tone="ok">
        Pan is ready at {fmtF(step.heat.f, unit)}. {step.readyCheck ? `${step.readyCheck} ` : ""}Press Next{nextStep ? ` to ${nextStep.title.toLowerCase()}` : ""}.
      </Banner>
    ) : run.preheatReachedAt ? (
      <Meter label={fmtClock(soakLeft)} value={`letting the heat spread · ${panF == null ? "" : fmtF(panF, unit)}`} pct={1 - soakLeft / (step.soakSeconds || 1)} color={heatTint(panF)} big />
    ) : (
      <Meter label={`Preheating to ${fmtF(step.heat.f, unit)}`} value={panF == null ? "waiting for the pan" : `${fmtF(panF, unit)} now`} pct={pct} color={heatTint(panF)} />
    );
  } else if (step.seconds) {
    status = run.stepDone ? (
      <Banner tone="ok">Time&apos;s up. {nextStep ? `Next: ${nextStep.title.toLowerCase()}.` : ""}</Banner>
    ) : (
      <Meter label={fmtClock(remaining)} value={`of ${fmtClock(step.seconds)}`} pct={1 - remaining / step.seconds} color="#1f2326" big />
    );
  } else if (!isLast) {
    status = <Banner tone="info">Press Next when you&apos;re ready.</Banner>;
  }

  return (
    <div className="plate overflow-hidden">
      <div className="flex gap-4 border-b border-steel-200 p-4">
        {p.image && (
          <div className="relative h-16 w-20 flex-none overflow-hidden rounded-lg">
            <Image src={p.image} alt="" fill sizes="80px" className="object-cover" />
          </div>
        )}
        <div className="min-w-0">
          <div className="text-[13px] text-steel-500">
            Step {run.step + 1} of {p.steps.length}
          </div>
          <h2 className="font-display text-[20px] font-semibold leading-tight">{p.title}</h2>
        </div>
      </div>
      <div className="p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-display text-[30px] font-semibold leading-tight">{step.title}</h3>
          <span className="numeric whitespace-nowrap text-[18px] font-semibold" style={{ color: step.heat.kind === "temp" ? heatTint(step.heat.f) : undefined }}>
            {step.prep ? "Prep" : step.heat.kind === "temp" ? fmtF(step.heat.f, unit) : step.heat.kind === "power" ? `${step.heat.pct}%` : "Burner off"}
          </span>
        </div>
        <p className="mt-2 max-w-[60ch] text-[16px] leading-relaxed text-steel-700">{step.detail}</p>
        {isLast && p.finishImage && (
          <div className="relative mt-4 aspect-[4/3] overflow-hidden rounded-xl">
            <Image src={p.finishImage} alt={`Finished ${p.title.toLowerCase()}`} fill sizes="(min-width: 1024px) 40vw, 100vw" className="object-cover" />
          </div>
        )}
        <div className="mt-4">{status}</div>
        <div className="mt-5 flex flex-wrap gap-2">
          <button className="key key-dark flex-1 py-3.5 text-[17px]" onClick={() => engine.next()}>
            {isLast ? (
              <>
                <Check size={18} aria-hidden /> Finish
              </>
            ) : (
              <>
                <SkipForward size={18} aria-hidden /> Next
              </>
            )}
          </button>
          {step.repeatFrom != null && (
            <button className="key py-3.5" onClick={() => engine.again()}>
              <RotateCcw size={17} aria-hidden /> Another batch
            </button>
          )}
          <button className="key py-3.5" onClick={() => engine.stopProgram()}>
            <Square size={15} aria-hidden /> Stop
          </button>
        </div>
        <p className="mt-2 text-[13px] text-steel-500">The Next button on the cooktop works too.</p>
      </div>
      {nextStep && (
        <ol className="border-t border-steel-200 bg-steel-100/60 px-5 py-3 text-[14px] text-steel-500" start={run.step + 2}>
          {p.steps.slice(run.step + 1).map((st, i) => (
            <li key={i} className="flex justify-between gap-3 py-0.5">
              <span>
                {run.step + 2 + i}. {st.title}
              </span>
              <span className="numeric">{st.prep ? "prep" : st.heat.kind === "temp" ? fmtF(st.heat.f, unit) : st.heat.kind === "power" ? `${st.heat.pct}%` : "off"}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Meter({ label, value, pct, color, big }: { label: string; value: string; pct: number; color: string; big?: boolean }) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className={`numeric font-semibold ${big ? "text-[40px] leading-none" : "text-[18px]"}`}>{label}</span>
        <span className="text-[14px] text-steel-500">{value}</span>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-steel-200">
        <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.round(Math.max(0, Math.min(1, pct)) * 100)}%`, background: color }} />
      </div>
    </div>
  );
}

function Banner({ tone, children }: { tone: "ok" | "info"; children: React.ReactNode }) {
  return <div className={`rounded-xl border p-3 text-[15px] ${tone === "ok" ? "border-[#9cc7ad] bg-[#eaf5ee] text-[#1f5435]" : "border-steel-300 bg-white text-steel-700"}`}>{children}</div>;
}
