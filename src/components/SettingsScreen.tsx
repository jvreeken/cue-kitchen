"use client";

import { useState, useSyncExternalStore } from "react";
import { useCue } from "@/lib/cue/useCue";
import { DEFAULT_PID, burnerModeLabel, controlStateLabel, cookwareSensorLabel } from "@/lib/cue/protocol";

export function SettingsScreen() {
  const [s, engine] = useCue();
  const set = engine?.updateSettings.bind(engine);
  const [pidText, setPidText] = useState<string | null>(null);
  const st = s.status;
  const notifState = useSyncExternalStore(
    () => () => undefined,
    () => (typeof Notification === "undefined" ? "unsupported" : Notification.permission),
    () => "unsupported",
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="space-y-4">
        <h1 className="font-display text-[34px] font-semibold leading-tight">Settings</h1>

        <div className="plate divide-y divide-steel-200">
          <Row label="Temperature unit">
            <div className="inline-flex overflow-hidden rounded-lg border border-steel-300">
              {(["F", "C"] as const).map((u) => (
                <button key={u} className={`px-4 py-1.5 font-semibold ${s.settings.unit === u ? "bg-graphite text-white" : "bg-white"}`} onClick={() => set?.({ unit: u })} aria-pressed={s.settings.unit === u}>
                  °{u}
                </button>
              ))}
            </div>
          </Row>
          <Row label="Highest temperature allowed" hint="The app won't set the pan hotter than this. It turns the burner off by itself if the pan ever passes 500°F.">
            <select className="rounded-lg border border-steel-300 bg-white px-2 py-1.5" value={s.settings.maxF} onChange={(e) => set?.({ maxF: Number(e.target.value) })}>
              {[350, 400, 425, 450, 475].map((f) => (
                <option key={f} value={f}>
                  {f}°F
                </option>
              ))}
            </select>
          </Row>
          <Row label="Command lifetime" hint="Each heat command expires unless the app renews it. If the page closes or Bluetooth drops, the burner stops within this time.">
            <select className="rounded-lg border border-steel-300 bg-white px-2 py-1.5" value={s.settings.leaseS} onChange={(e) => set?.({ leaseS: Number(e.target.value) })}>
              {[60, 90, 120, 180].map((v) => (
                <option key={v} value={v}>
                  {v} seconds
                </option>
              ))}
            </select>
          </Row>
          <Row
            label="Temperature control"
            hint={
              s.settings.control === "smooth"
                ? "This app sets the burner power from the pan's reading, eases into the target and never goes over each step's power cap."
                : "The cooktop's own temperature hold. It runs at full power until close to the target, so it overshoots."
            }
          >
            <div className="inline-flex overflow-hidden rounded-lg border border-steel-300 text-sm">
              {(
                [
                  ["smooth", "Smooth"],
                  ["cooktop", "Cooktop"],
                ] as const
              ).map(([v, label]) => (
                <button key={v} className={`px-3 py-1.5 font-semibold ${s.settings.control === v ? "bg-graphite text-white" : "bg-white"}`} onClick={() => set?.({ control: v })} aria-pressed={s.settings.control === v}>
                  {label}
                </button>
              ))}
            </div>
          </Row>
          <Row label="Sounds" hint="Chime when a step or timer finishes.">
            <Toggle on={s.settings.sound} onChange={(v) => set?.({ sound: v })} />
          </Row>
          <Row label="Desktop notifications" hint={notifState === "denied" ? "Blocked in Chrome's site settings." : "Alerts you when the tab is in the background."}>
            {notifState === "default" ? (
              <button className="key py-1.5 text-sm" onClick={() => engine?.requestNotifications()}>
                Allow
              </button>
            ) : (
              <Toggle on={s.settings.notify && notifState === "granted"} onChange={(v) => set?.({ notify: v })} disabled={notifState !== "granted"} />
            )}
          </Row>
        </div>

        <details className="plate p-4">
          <summary className="cursor-pointer font-semibold">Cooktop hold tuning</summary>
          <p className="mt-2 text-[14px] text-steel-700">
            Only used when Temperature control is set to Cooktop. These are Hestan&apos;s defaults from the original app.
          </p>
          <input
            className="mt-3 w-full rounded-lg border border-steel-300 bg-white px-3 py-2 font-mono text-[14px]"
            value={pidText ?? s.settings.pid.join(", ")}
            onChange={(e) => setPidText(e.target.value)}
            onBlur={() => {
              const nums = (pidText ?? "").split(",").map((x) => Number(x.trim()));
              if (nums.length === 6 && nums.every(Number.isFinite)) set?.({ pid: nums });
              setPidText(null);
            }}
            aria-label="Six PID gains, comma separated"
          />
          <button className="mt-2 text-[14px] text-steel-500 underline" onClick={() => set?.({ pid: DEFAULT_PID })}>
            Reset to defaults
          </button>
        </details>

        {s.simulated && (
          <div className="plate p-4">
            <h2 className="font-semibold">Demo cooktop</h2>
            <p className="mt-1 text-[14px] text-steel-700">Pretend to touch the cooktop.</p>
            <div className="mt-2 flex gap-2">
              <button className="key py-1.5 text-sm" onClick={() => engine?.demoTouch()}>
                Touch the controls
              </button>
              <button className="key py-1.5 text-sm" onClick={() => engine?.demoNext()}>
                Press Next
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-[22px] font-semibold lg:mt-[52px]">Cooktop details</h2>
        <div className="plate grid grid-cols-2 gap-x-6 gap-y-2 p-4 text-[14px]">
          <K k="Connection" v={s.phase === "connected" ? s.deviceName ?? "Connected" : s.phase} />
          <K k="Control" v={st ? controlStateLabel[st.control] ?? String(st.control) : "–"} />
          <K k="Command" v={s.mode ? `${burnerModeLabel[s.mode.mode] ?? s.mode.mode}${s.mode.timeoutS ? `, ${s.mode.timeoutS}s` : ""}` : "–"} />
          <K k="Power target / actual" v={st ? `${st.targetPct}% / ${st.currentPct}%` : "–"} />
          <K k="Cookware on zone" v={st ? (st.cookwarePresent ? "Yes" : "No") : "–"} />
          <K k="Cookware sensor" v={st ? cookwareSensorLabel[st.cookwareSensor] ?? String(st.cookwareSensor) : "–"} />
          <K k="Linked cookware" v={s.linkedId ?? "–"} />
          <K k="Pan battery (raw)" v={s.battery != null ? String(s.battery) : "–"} />
          <K k="Smooth control asking" v={s.commandPct != null ? `${s.commandPct}%` : "–"} />
        </div>
        <h2 className="font-display text-[22px] font-semibold">Activity</h2>
        <div className="plate max-h-[420px] overflow-auto p-3 font-mono text-[12.5px] leading-relaxed">
          {s.log.length === 0 && <div className="text-steel-500">Nothing yet.</div>}
          {s.log.map((l, i) => (
            <div key={i} className={l.level === "error" ? "text-signal" : l.level === "warn" ? "text-caution" : l.level === "ok" ? "text-ok" : "text-steel-700"}>
              <span className="text-steel-400">{new Date(l.t).toLocaleTimeString()}</span> {l.text}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 p-4">
      <div>
        <div className="font-medium">{label}</div>
        {hint && <div className="max-w-[44ch] text-[13px] text-steel-500">{hint}</div>}
      </div>
      {children}
    </div>
  );
}

function Toggle({ on, onChange, disabled }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative h-7 w-12 flex-none rounded-full border transition-colors disabled:opacity-40 ${on ? "border-graphite bg-graphite" : "border-steel-300 bg-steel-200"}`}
    >
      <span className={`absolute top-0.5 h-5.5 w-5.5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

function K({ k, v }: { k: string; v: string }) {
  return (
    <>
      <div className="text-steel-500">{k}</div>
      <div className="font-medium">{v}</div>
    </>
  );
}
