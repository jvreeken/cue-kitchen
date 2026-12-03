import {
  ControlState,
  DEFAULT_PID,
  EV,
  EVENTS,
  PRODUCTS,
  decodeEvent,
  decodeMode,
  decodeStatus,
  encodeCookwareLink,
  encodeHoldTemp,
  encodeMode,
  encodeOff,
  encodePower,
  BurnerMode,
  hexToId,
  idToHex,
  linkedIdFrom,
  toHex,
  type ModeState,
  type ZoneStatus,
} from "./protocol";
import { BleCooktop, bluetoothAvailable, scanCookware, type CooktopTransport } from "./transport";
import { SimulatedCooktop } from "./simulator";
import { PROGRAMS, programById, type Heat, type Program, type ProgramStep } from "../data/programs";

/* ------------------------------------------------------------------ types */

export type Unit = "F" | "C";
/** cap: highest burner power (%) the smooth controller may use for this hold. */
export type HeatRequest = { kind: "temp"; c: number; cap?: number } | { kind: "power"; pct: number };

export interface Settings {
  unit: Unit;
  maxF: number;
  pid: number[];
  leaseS: number;
  sound: boolean;
  notify: boolean;
  /** smooth: this app regulates power from the pan reading; cooktop: the cooktop's built-in hold. */
  control: "smooth" | "cooktop";
}

export interface Cookware {
  id: string; // aa:bb:cc:dd:ee:ff as read from the cookware
  product: number | null;
  name: string;
  addedAt: number;
}

export interface TimerState {
  endsAt: number;
  totalS: number;
  onEnd: "off" | "warm" | "alert";
}

export interface ProgramRun {
  id: string;
  step: number;
  stepStartedAt: number;
  preheatReachedAt: number | null;
  stepDone: boolean;
  lastReminder: number;
  paused: string | null;
}

export interface LogEntry {
  t: number;
  text: string;
  level: "info" | "ok" | "warn" | "error";
}

export interface Toast {
  id: number;
  text: string;
  level: "info" | "ok" | "warn" | "error";
}

export interface CueState {
  phase: "idle" | "choosing" | "connecting" | "connected" | "reconnecting";
  deviceName: string | null;
  simulated: boolean;
  bluetooth: boolean;
  status: ZoneStatus | null;
  mode: ModeState | null;
  panC: number | null;
  panAt: number;
  battery: number | null;
  watts: number | null;
  glassC: number | null;
  linkedId: string | null;
  heat: HeatRequest | null;
  heatLabel: string | null;
  heatSince: number;
  /** Power the smooth controller is currently asking for. */
  commandPct: number | null;
  lastWriteAt: number;
  timer: TimerState | null;
  program: ProgramRun | null;
  history: { t: number; c: number; targetC: number | null }[];
  log: LogEntry[];
  toast: Toast | null;
  settings: Settings;
  cookware: Cookware[];
}

/* -------------------------------------------------------------- constants */

const RENEW_MS = 6_000; // fixed-power commands are renewed this often (they live settings.leaseS seconds)
const STALE_MS = 30_000; // no pan reading this long while holding a temperature → off
const FRESH_MS = 12_000; // a reading this recent counts as "pan awake"
const EMERGENCY_C = 260; // 500°F
const HISTORY_MS = 20 * 60_000;
const PREHEAT_BAND_F = 6;
const KEEP_WARM_F = 160;

export const cToF = (c: number) => (c * 9) / 5 + 32;
export const fToC = (f: number) => ((f - 32) * 5) / 9;

const DEFAULT_SETTINGS: Settings = { unit: "F", maxF: 475, pid: DEFAULT_PID, leaseS: 20, sound: true, notify: true, control: "smooth" };

/**
 * Smooth hold: predictive PI on the pan's base temperature (°F), output = burner %.
 * Tuned in simulation against a pan model fitted to the first real cook.
 * Each command lives only LEASE seconds, so if this page stops, heat stops quickly.
 */
const SMOOTH = { kp: 2.0, ki: 0.06, leadS: 4, integrateBandF: 30, leaseS: 15, refreshMs: 8000, deadbandPct: 1.5, defaultCap: 85 };

export const INITIAL_STATE: CueState = {
  phase: "idle",
  deviceName: null,
  simulated: false,
  bluetooth: true,
  status: null,
  mode: null,
  panC: null,
  panAt: 0,
  battery: null,
  watts: null,
  glassC: null,
  linkedId: null,
  heat: null,
  heatLabel: null,
  heatSince: 0,
  commandPct: null,
  lastWriteAt: 0,
  timer: null,
  program: null,
  history: [],
  log: [],
  toast: null,
  settings: DEFAULT_SETTINGS,
  cookware: [],
};

const store = {
  get<T>(key: string, fallback: T): T {
    try {
      const v = localStorage.getItem(`cue.${key}`);
      return v ? (JSON.parse(v) as T) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(`cue.${key}`, JSON.stringify(value));
    } catch {
      /* storage can be unavailable */
    }
  },
};

/* ----------------------------------------------------------------- engine */

export class CueEngine {
  private state: CueState;
  private listeners = new Set<() => void>();
  private transport: CooktopTransport | null = null;
  private disconnectedAt = 0;
  private toastSeq = 0;
  private audio: AudioContext | null = null;
  private ctl = { lastF: null as number | null, lastAt: 0, rate: 0, integ: 0, sentPct: -1 };

  constructor() {
    this.state = {
      ...INITIAL_STATE,
      bluetooth: bluetoothAvailable(),
      settings: migrateSettings({ ...DEFAULT_SETTINGS, ...store.get<Partial<Settings>>("settings", {}) }),
      cookware: store.get<Cookware[]>("cookware", []),
    };
    setInterval(() => this.tick(), 1000);
    window.addEventListener("pagehide", () => {
      if (this.state.heat && this.transport) void this.transport.writeMode(encodeOff()).catch(() => undefined);
    });
  }

  /* ---------- store plumbing */
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = () => this.state;
  private set(patch: Partial<CueState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  private log(text: string, level: LogEntry["level"] = "info") {
    this.set({ log: [{ t: Date.now(), text, level }, ...this.state.log].slice(0, 250) });
  }

  toast(text: string, level: Toast["level"] = "info") {
    this.set({ toast: { id: ++this.toastSeq, text, level } });
  }

  /** Something the cook needs to know now: toast, chime, desktop notification. */
  private alert(text: string, level: Toast["level"] = "info") {
    this.toast(text, level);
    this.log(text, level === "error" ? "error" : level === "warn" ? "warn" : "ok");
    if (this.state.settings.sound) this.chime(level === "error" || level === "warn");
    if (this.state.settings.notify && typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
      try {
        new Notification("Cue Kitchen", { body: text, tag: "cue", silent: true });
      } catch {
        /* ignore */
      }
    }
  }

  private chime(urgent: boolean) {
    try {
      this.audio ??= new AudioContext();
      const a = this.audio;
      const notes = urgent ? [880, 660, 880, 660] : [784, 988, 1175];
      notes.forEach((f, i) => {
        const o = a.createOscillator();
        const g = a.createGain();
        const t = a.currentTime + i * 0.18;
        o.type = "sine";
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
        o.connect(g).connect(a.destination);
        o.start(t);
        o.stop(t + 0.5);
      });
    } catch {
      /* audio may be blocked until a click */
    }
  }

  /* ---------- connection */
  get connected() {
    return this.state.phase === "connected";
  }
  get hasControl() {
    return this.state.status?.control === ControlState.App;
  }
  get panFresh() {
    return this.state.panAt > 0 && Date.now() - this.state.panAt < FRESH_MS;
  }

  async connect(opts: { demo?: boolean } = {}) {
    if (this.transport) this.transport.close();
    try {
      let t: CooktopTransport | null = null;
      if (opts.demo) t = new SimulatedCooktop();
      else {
        this.set({ phase: "choosing" });
        t = (await BleCooktop.remembered(store.get<string | null>("deviceId", null)).catch(() => null)) ?? (await BleCooktop.choose());
      }
      await this.open(t);
    } catch (e) {
      const err = e as Error;
      this.set({ phase: "idle" });
      if (err.name !== "NotFoundError") this.toast(`Couldn't connect: ${err.message}`, "error");
    }
  }

  private async open(t: CooktopTransport) {
    this.transport = t;
    this.set({ phase: "connecting", deviceName: t.name, simulated: t.simulated });
    t.onStatus = (dv) => this.onStatus(dv);
    t.onEvent = (dv) => this.onEvent(dv);
    t.onDisconnect = () => void this.onDisconnect();
    await t.open();
    this.onStatus(await t.readStatus());
    await this.refreshMode();
    this.set({ linkedId: idToHex(linkedIdFrom(await t.readLinkedCookware())) });
    if (t instanceof BleCooktop) store.set("deviceId", t.id);
    this.set({ phase: "connected" });
    this.log(`Connected to ${t.name}`, "ok");
    // After the cooktop has been switched off it doesn't always reconnect to the pan on its own.
    // Re-sending the link makes it go and find the pan again.
    void this.relinkPan();
  }

  disconnect() {
    this.transport?.close();
    this.transport = null;
    this.set({ phase: "idle", status: null, mode: null, deviceName: null, simulated: false });
  }

  private async onDisconnect() {
    if (!this.transport || this.transport.simulated) return;
    this.disconnectedAt = Date.now();
    this.set({ phase: "reconnecting" });
    this.alert(`Bluetooth dropped. The burner stops by itself within ${this.state.settings.leaseS} seconds. Reconnecting…`, "warn");
    if (this.state.program && !this.state.program.paused) this.set({ program: { ...this.state.program, paused: "Bluetooth dropped. Reconnecting — the step picks up again by itself if it's back within a minute." } });
    const t = this.transport;
    // Keep trying for five minutes.
    for (let i = 1; Date.now() - this.disconnectedAt < 5 * 60_000; i++) {
      await new Promise((r) => setTimeout(r, Math.min(5000, 1000 * i)));
      if (this.transport !== t) return;
      try {
        await this.open(t);
        const away = Date.now() - this.disconnectedAt;
        this.log(`Reconnected after ${Math.round(away / 1000)} s`, "ok");
        if (away < 60_000) {
          if (this.state.program?.paused?.startsWith("Bluetooth")) this.resume();
          else if (this.state.heat) await this.apply();
        } else {
          if (this.state.heat) this.stopHeat("Back online, but Bluetooth was away over a minute, so heat stays off. Press Resume or Start when you're ready.");
          if (this.state.program) this.set({ program: { ...this.state.program, paused: "Bluetooth was away over a minute. Press Resume to carry on with this step." } });
        }
        return;
      } catch {
        /* try again */
      }
    }
    this.set({ phase: "idle" });
    this.stopHeat("Lost the cooktop. Use the cooktop's controls, then reconnect.");
  }

  private async refreshMode() {
    try {
      if (this.transport) this.set({ mode: decodeMode(await this.transport.readMode()) });
    } catch {
      /* not critical */
    }
  }

  /* ---------- incoming */
  private onStatus(dv: DataView) {
    const prev = this.state.status;
    const status = decodeStatus(dv);
    this.set({ status });
    const wasApp = prev?.control === ControlState.App;
    const isApp = status.control === ControlState.App;
    if (wasApp && !isApp && (this.state.heat || this.state.program)) {
      this.takenOver("You took over at the cooktop. Press Cue on the zone to hand control back.");
    }
    if (!wasApp && isApp) {
      this.log("Cooktop handed control to this app", "ok");
      if (this.state.heat) void this.apply();
    }
  }

  private onEvent(dv: DataView) {
    const ev = decodeEvent(dv);
    if (ev.type === "cookwareTemp") {
      if (ev.tempC == null) return;
      const now = Date.now();
      const targetC = this.state.heat?.kind === "temp" ? this.state.heat.c : null;
      const history = [...this.state.history, { t: now, c: ev.tempC, targetC }].filter((h) => now - h.t < HISTORY_MS);
      const wasStale = !this.state.panAt || now - this.state.panAt >= FRESH_MS;
      this.set({ panC: ev.tempC, panAt: now, battery: ev.battery, history });
      if (wasStale) this.log("Pan is reporting its temperature", "ok");
      if (this.state.heat?.kind === "temp") void this.apply();
      if (ev.tempC >= EMERGENCY_C) void this.off("Pan passed 500°F — burner turned off.", "error");
      return;
    }
    if (ev.type === "powerBoard") {
      this.set({ watts: Math.max(0, ev.amps * ev.volts), glassC: ev.glassC });
      return;
    }
    if (ev.type === "burnerData") return;

    const info = EVENTS[ev.code];
    if (!info || info.kind === "data") return;
    if (ev.code === EV.nextPress) {
      if (this.state.program) this.next();
      return;
    }
    if (ev.code === EV.manualControl) {
      if (this.state.heat || this.state.program) this.takenOver("You touched the cooktop controls, so it took over. Press Cue on the zone to hand control back.");
      return;
    }
    if (ev.code === EV.noPan) {
      this.alert("No cookware on the Cue zone.", "warn");
      return;
    }
    if (info.kind === "stop") {
      void this.off(`${info.text}. Burner off.`, "error");
      return;
    }
    this.log(info.text, info.kind === "warning" ? "warn" : "info");
  }

  /* ---------- heat */
  private async write(buf: ArrayBuffer, what: string) {
    if (!this.transport) throw new Error("Not connected");
    await this.transport.writeMode(buf);
    this.set({ lastWriteAt: Date.now() });
    this.log(`→ ${what}  [${toHex(buf).slice(0, 23)}…]`);
    setTimeout(() => void this.refreshMode(), 700);
  }

  /** Send the current heat request to the cooktop (also renews the lease). */
  private async apply() {
    const { heat, settings, timer } = this.state;
    if (!heat || !this.transport || !this.connected) return;
    if (!this.hasControl) return; // sent automatically once control is granted
    if (heat.kind === "temp" && !this.panFresh) return; // sent automatically once the pan reports in
    let lease = settings.leaseS;
    if (timer && timer.onEnd === "off") lease = Math.max(1, Math.min(lease, Math.ceil((timer.endsAt - Date.now()) / 1000)));
    if (heat.kind === "temp" && settings.control === "smooth") return this.smoothStep(heat);
    try {
      if (heat.kind === "temp") await this.write(encodeHoldTemp(heat.c, lease, settings.pid), `Hold ${Math.round(cToF(heat.c))}°F for ${lease}s`);
      else await this.write(encodePower(heat.pct, lease), `Power ${heat.pct}% for ${lease}s`);
    } catch (e) {
      this.alert(`The cooktop didn't take the command (${(e as Error).message}).`, "error");
    }
  }

  /** One step of the smooth controller, run on every pan reading (~2 s). */
  private async smoothStep(heat: { kind: "temp"; c: number; cap?: number }) {
    const now = Date.now();
    const s = this.state;
    if (s.panC == null) return;
    const T = cToF(s.panC);
    const target = cToF(heat.c);
    const cap = Math.max(5, Math.min(100, heat.cap ?? SMOOTH.defaultCap));
    const c = this.ctl;
    const newReading = s.panAt > c.lastAt;
    if (newReading) {
      if (c.lastF != null && c.lastAt) {
        const dt = Math.min(5, Math.max(0.5, (s.panAt - c.lastAt) / 1000));
        c.rate = 0.5 * c.rate + 0.5 * ((T - c.lastF) / dt);
        if (Math.abs(target - T) < SMOOTH.integrateBandF) c.integ += SMOOTH.ki * (target - (T + c.rate * SMOOTH.leadS)) * dt;
      }
      c.lastF = T;
      c.lastAt = s.panAt;
    }
    c.integ = Math.max(0, Math.min(cap, c.integ));
    const predicted = T + c.rate * SMOOTH.leadS;
    const pct = Math.round(Math.max(0, Math.min(cap, SMOOTH.kp * (target - predicted) + c.integ)));
    this.set({ commandPct: pct });
    const due = now - s.lastWriteAt > SMOOTH.refreshMs;
    if (!due && Math.abs(pct - c.sentPct) < SMOOTH.deadbandPct) return;
    try {
      await this.write(encodePower(pct, SMOOTH.leaseS), `Smooth ${Math.round(target)}°F: pan ${Math.round(T)}°F → ${pct}%`);
      c.sentPct = pct;
    } catch (e) {
      this.alert(`The cooktop didn't take the command (${(e as Error).message}).`, "error");
    }
  }

  private resetController(keepIntegral = false) {
    this.ctl = { lastF: null, lastAt: 0, rate: 0, integ: keepIntegral ? this.ctl.integ : 0, sentPct: -1 };
  }

  async setHeat(heat: HeatRequest, label: string) {
    const maxC = fToC(this.state.settings.maxF);
    const prev = this.state.heat;
    if (heat.kind === "temp") {
      heat = { kind: "temp", c: Math.min(heat.c, maxC), cap: heat.cap };
      // keep what the controller has learned about holding power when only the target moves
      this.resetController(prev?.kind === "temp");
      if (heat.cap != null) this.ctl.integ = Math.min(this.ctl.integ, heat.cap);
    } else {
      this.resetController();
      heat = { kind: "power", pct: Math.max(1, Math.min(100, Math.round(heat.pct))) };
    }
    this.set({ heat, heatLabel: label, heatSince: Date.now(), commandPct: heat.kind === "power" ? heat.pct : null });
    if (!this.hasControl) this.toast("Press Cue on the front-right zone to start.", "info");
    else if (heat.kind === "temp" && !this.panFresh) this.toast("Waiting for the pan — double-tap its handle to wake it.", "warn");
    await this.apply();
  }

  private stopHeat(why?: string) {
    this.set({ heat: null, heatLabel: null, commandPct: null });
    if (why) this.alert(why, "warn");
  }

  private takenOver(why: string) {
    this.set({ heat: null, heatLabel: null, commandPct: null, timer: this.state.timer?.onEnd === "off" ? null : this.state.timer });
    if (this.state.program) this.set({ program: { ...this.state.program, paused: why } });
    this.alert(why, "warn");
  }

  /** Turn the burner off. Also ends the program and any off-timer. */
  async off(why = "Burner off.", level: Toast["level"] = "info") {
    const hadSomething = !!(this.state.heat || this.state.program);
    this.set({ heat: null, heatLabel: null, commandPct: null, timer: null, program: null });
    if (this.transport && this.connected && this.hasControl) {
      try {
        await this.write(encodeOff(), "Off");
        await this.write(encodeMode(BurnerMode.Power, 0, 0), "Zero power");
      } catch {
        this.alert("The cooktop didn't accept Off. Use its own controls to turn the zone off.", "error");
        return;
      }
    }
    if (hadSomething || level !== "info") this.alert(why, level);
  }

  /* ---------- timers */
  startTimer(seconds: number, onEnd: TimerState["onEnd"]) {
    this.set({ timer: { endsAt: Date.now() + seconds * 1000, totalS: seconds, onEnd } });
    void this.apply();
  }
  cancelTimer() {
    this.set({ timer: null });
    void this.apply();
  }

  /* ---------- programs */
  startProgram(id: string) {
    const p = programById(id);
    if (!p) return;
    this.set({ timer: null });
    this.enterStep(p, 0);
    this.requestNotifications();
  }

  private enterStep(p: Program, index: number) {
    const step = p.steps[index];
    this.set({ program: { id: p.id, step: index, stepStartedAt: Date.now(), preheatReachedAt: null, stepDone: false, lastReminder: Date.now(), paused: null } });
    this.applyStepHeat(step, p);
  }

  private applyStepHeat(step: ProgramStep, p: Program) {
    if (step.prep) return; // prep steps don't touch the burner
    const label = p.title;
    if (step.heat.kind === "off") void this.burnerOffQuiet();
    else void this.setHeat(heatToRequest(step.heat), label);
  }

  private async burnerOffQuiet() {
    this.set({ heat: null, heatLabel: null, commandPct: null });
    if (this.transport && this.connected) {
      try {
        await this.write(encodeOff(), "Off");
      } catch {
        /* surfaced elsewhere */
      }
    }
  }

  get currentProgram(): Program | null {
    return this.state.program ? programById(this.state.program.id) ?? null : null;
  }

  next() {
    const p = this.currentProgram;
    const run = this.state.program;
    if (!p || !run) return;
    if (run.step >= p.steps.length - 1) {
      this.set({ program: null });
      void this.burnerOffQuiet();
      this.alert(`${p.title} — done. Enjoy!`, "ok");
      return;
    }
    this.enterStep(p, run.step + 1);
  }

  again() {
    const p = this.currentProgram;
    const step = p && this.state.program ? p.steps[this.state.program.step] : null;
    if (p && step?.repeatFrom != null) this.enterStep(p, step.repeatFrom);
  }

  resume() {
    const p = this.currentProgram;
    const run = this.state.program;
    if (!p || !run) return;
    this.set({ program: { ...run, paused: null } });
    this.applyStepHeat(p.steps[run.step], p);
  }

  stopProgram() {
    void this.off("Program stopped. Burner off.");
  }

  requestNotifications() {
    if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
  }

  /* ---------- cookware */
  async addCookware() {
    if (!this.transport) return this.toast("Connect to the cooktop first.", "warn");
    try {
      let id: Uint8Array;
      let product: number | null = 8;
      if (this.transport.simulated) id = new Uint8Array([0x11, 0x87, 0x3c, 0xce, 0x5f, 0xce]);
      else {
        const found = await scanCookware();
        id = found.id;
        product = found.product;
      }
      const hex = idToHex(id);
      const name = (product != null && PRODUCTS[product]?.name) || "Cue cookware";
      const cookware = [...this.state.cookware.filter((c) => c.id !== hex), { id: hex, product, name, addedAt: Date.now() }];
      this.set({ cookware });
      store.set("cookware", cookware);
      await this.useCookware(hex);
    } catch (e) {
      const err = e as Error;
      if (err.name !== "NotFoundError") this.toast(`Couldn't add cookware: ${err.message}`, "error");
    }
  }

  async useCookware(hex: string) {
    if (!this.transport) return;
    await this.transport.writeCookwareLink(encodeCookwareLink(hexToId(hex)));
    this.set({ linkedId: idToHex(linkedIdFrom(await this.transport.readLinkedCookware())) });
    const c = this.state.cookware.find((x) => x.id === hex);
    this.alert(`${c?.name ?? "Cookware"} linked to the Cue zone.`, "ok");
  }

  /** Tell the cooktop to (re)connect to the linked pan. Harmless if it's already connected. */
  async relinkPan() {
    const hex = this.state.linkedId;
    if (!this.transport || !hex || hex === "00:00:00:00:00:00") return;
    try {
      await this.transport.writeCookwareLink(encodeCookwareLink(hexToId(hex)));
      this.log("Asked the cooktop to reconnect to the pan");
    } catch (e) {
      this.log(`Couldn't re-link the pan: ${(e as Error).message}`, "warn");
    }
  }

  removeCookware(hex: string) {
    const cookware = this.state.cookware.filter((c) => c.id !== hex);
    this.set({ cookware });
    store.set("cookware", cookware);
  }

  /** The linked cookware isn't in our list yet (e.g. linked by another tool) — remember it. */
  rememberLinked() {
    const hex = this.state.linkedId;
    if (!hex || hex === "00:00:00:00:00:00" || this.state.cookware.some((c) => c.id === hex)) return;
    const cookware = [...this.state.cookware, { id: hex, product: null, name: "Cue cookware", addedAt: Date.now() }];
    this.set({ cookware });
    store.set("cookware", cookware);
  }

  /* ---------- settings */
  updateSettings(patch: Partial<Settings>) {
    const settings = { ...this.state.settings, ...patch };
    this.set({ settings });
    store.set("settings", settings);
  }

  /* demo helpers */
  demoTouch() {
    if (this.transport instanceof SimulatedCooktop) this.transport.touchControls();
  }
  demoNext() {
    if (this.transport instanceof SimulatedCooktop) this.transport.pressNext();
  }

  /* ---------- the 1-second loop: safety, timers, programs, lease renewal */
  private tick() {
    const s = this.state;
    const now = Date.now();

    if (s.heat?.kind === "temp" && this.connected && this.hasControl && now - s.heatSince > STALE_MS && (!s.panAt || now - s.panAt > STALE_MS)) {
      void this.off("No temperature from the pan for 30 seconds, so the burner is off. Double-tap the pan's handle to wake it, then start again.", "error");
      return;
    }

    if (s.timer && now >= s.timer.endsAt) {
      const onEnd = s.timer.onEnd;
      this.set({ timer: null });
      if (onEnd === "off") void this.off("Timer done — burner off.", "ok");
      else if (onEnd === "warm") {
        void this.setHeat({ kind: "temp", c: fToC(KEEP_WARM_F) }, "Keep warm");
        this.alert("Timer done — holding at 160°F to keep warm.", "ok");
      } else this.alert("Timer done.", "ok");
    }

    const p = this.currentProgram;
    const run = s.program;
    if (p && run && !run.paused) {
      const step = p.steps[run.step];
      const target = step.heat.kind === "temp" ? step.heat.f : null;
      if (step.preheat && target != null && !run.preheatReachedAt && s.panC != null && cToF(s.panC) >= target - PREHEAT_BAND_F) {
        const soaking = !!step.soakSeconds;
        this.set({ program: { ...run, preheatReachedAt: now, stepDone: !soaking } });
        const nxt = p.steps[run.step + 1];
        if (soaking) this.log(`Pan reached ${target}°F — letting the heat spread for ${step.soakSeconds}s`, "ok");
        else this.alert(`Pan is at ${target}°F. ${nxt ? `Next: ${nxt.title.toLowerCase()}.` : ""}`, "ok");
      }
      if (step.preheat && step.soakSeconds && run.preheatReachedAt && !run.stepDone && now - run.preheatReachedAt >= step.soakSeconds * 1000) {
        this.set({ program: { ...this.state.program!, stepDone: true } });
        const nxt = p.steps[run.step + 1];
        this.alert(`Pan is ready.${step.readyCheck ? ` ${step.readyCheck}` : ""}${nxt ? ` Then: ${nxt.title.toLowerCase()}.` : ""}`, "ok");
      }
      if (step.preheat && target != null && !run.preheatReachedAt && s.panC != null && cToF(s.panC) >= target - 40) {
        // The cooktop limits power on a very hot empty pan. If the pan has stopped rising, call it preheated.
        const recent = s.history.filter((h) => now - h.t < 25_000).map((h) => cToF(h.c));
        if (now - run.stepStartedAt > 45_000 && recent.length >= 8 && Math.max(...recent) - Math.min(...recent) < 8) {
          this.set({ program: { ...run, preheatReachedAt: now, stepDone: !step.soakSeconds } });
          this.log(`Pan levelled off at ${Math.round(cToF(s.panC))}°F — that's as hot as the cooktop will take it empty`, "ok");
        }
      }
      if (step.seconds && !run.stepDone && now - run.stepStartedAt >= step.seconds * 1000) {
        if (step.heat.kind === "power" && !step.autoNext) {
          // Don't keep pouring fixed power in while waiting for Next — hold the next step's temperature instead.
          const nextTemp = p.steps.slice(run.step + 1).find((x) => x.heat.kind === "temp")?.heat;
          const f = nextTemp?.kind === "temp" ? nextTemp.f : 250;
          void this.setHeat({ kind: "temp", c: fToC(f), cap: step.heat.pct }, p.title);
        }
        if (step.autoNext) this.next();
        else {
          this.set({ program: { ...run, stepDone: true } });
          const nxt = p.steps[run.step + 1];
          this.alert(nxt ? `${step.title} — time's up. Next: ${nxt.title.toLowerCase()}.` : `${step.title} — done.`, "ok");
        }
      }
      if (step.remindEvery && !run.stepDone && now - run.lastReminder >= step.remindEvery * 1000) {
        this.set({ program: { ...this.state.program!, lastReminder: now } });
        this.alert(step.remindText ?? "Check the pan", "info");
      }
    }

    if (s.heat && this.connected && this.hasControl) {
      const smooth = s.heat.kind === "temp" && s.settings.control === "smooth";
      if (now - s.lastWriteAt > (smooth ? SMOOTH.refreshMs : RENEW_MS)) void this.apply();
    }
  }
}

/** Older versions defaulted to 2-minute commands; a dropped Bluetooth link then left the burner on too long. */
function migrateSettings(s: Settings): Settings {
  return { ...s, leaseS: Math.min(30, Math.max(10, s.leaseS || 20)) };
}

export function heatToRequest(h: Heat): HeatRequest {
  if (h.kind === "temp") return { kind: "temp", c: fToC(h.f), cap: h.cap };
  if (h.kind === "power") return { kind: "power", pct: h.pct };
  throw new Error("off has no request");
}

let engine: CueEngine | null = null;
export function getEngine(): CueEngine | null {
  if (typeof window === "undefined") return null;
  engine ??= new CueEngine();
  (window as unknown as { __cue?: CueEngine }).__cue = engine;
  return engine;
}

export { PROGRAMS };
