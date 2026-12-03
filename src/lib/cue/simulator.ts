import { BurnerMode, ControlState, EV } from "./protocol";
import type { CooktopTransport } from "./transport";

/**
 * A pretend cooktop + pan for demo mode. It speaks the same byte format as the
 * real hardware, so the whole app (decoding included) runs exactly as it would
 * against the cooktop.
 */
export class SimulatedCooktop implements CooktopTransport {
  readonly name = "Demo cooktop";
  readonly simulated = true;
  onStatus?: (dv: DataView) => void;
  onEvent?: (dv: DataView) => void;
  onDisconnect?: () => void;

  private control: number = ControlState.On;
  private mode: number = BurnerMode.Disabled;
  private target = 0;
  private timeoutS = 0;
  private deadline = 0;
  private pct = 0;
  private panC = 21;
  private linked = new Uint8Array([0x11, 0x87, 0x3c, 0xce, 0x5f, 0xce]);
  private req = 0x8000;
  private timers: ReturnType<typeof setInterval>[] = [];
  private last = Date.now();
  private tick = 0;

  async open() {
    await new Promise((r) => setTimeout(r, 400));
    this.timers.push(setInterval(() => this.step(), 500));
    // Pretend someone pressed the Cue button a moment after connecting.
    setTimeout(() => {
      this.control = ControlState.App;
      this.emitEvent(EV.controlGranted);
      this.emitStatus();
    }, 2500);
  }

  close() {
    this.timers.forEach(clearInterval);
    this.timers = [];
  }

  /** Simulate a hand on the cooktop controls (used by the demo "touch" button). */
  touchControls() {
    this.control = ControlState.ZoneOn;
    this.mode = BurnerMode.Manual;
    this.emitEvent(EV.manualControl);
    this.emitStatus();
    setTimeout(() => {
      this.control = ControlState.App;
      this.mode = BurnerMode.Disabled;
      this.emitEvent(EV.controlGranted);
      this.emitStatus();
    }, 6000);
  }

  pressNext() {
    this.emitEvent(EV.nextPress);
  }

  private step() {
    const now = Date.now();
    const dt = (now - this.last) / 1000;
    this.last = now;
    if (this.deadline && now > this.deadline && (this.mode === BurnerMode.Temperature || this.mode === BurnerMode.Power)) {
      this.mode = BurnerMode.Disabled;
      this.deadline = 0;
    }
    let pct = 0;
    if (this.control === ControlState.App) {
      if (this.mode === BurnerMode.Power) pct = this.target * 100;
      if (this.mode === BurnerMode.Temperature) pct = Math.max(0, Math.min(100, (this.target - this.panC) * 7 + (this.target - 21) * 0.12));
    }
    this.pct += (pct - this.pct) * Math.min(1, dt * 2);
    this.panC += dt * ((this.pct / 100) * 2.4 - (this.panC - 21) * 0.0045) + (Math.random() - 0.5) * 0.05;
    this.tick++;
    if (this.tick % 2 === 0) this.emitStatus();
    if (this.tick % 4 === 0) {
      this.emitCookwareTemp();
      this.emitPowerBoard();
    }
  }

  private header(code: number) {
    const dv = new DataView(new ArrayBuffer(20));
    dv.setUint16(0, (this.req = this.req >= 0xffff ? 0x8000 : this.req + 1), true);
    dv.setUint16(2, code, true);
    return dv;
  }

  private emitEvent(code: number) {
    this.onEvent?.(this.header(code));
  }

  private emitCookwareTemp() {
    const dv = this.header(EV.cookwareTemp);
    dv.setUint8(4, this.tick & 0xff);
    dv.setUint8(5, 2);
    dv.setUint8(6, 186);
    dv.setInt8(7, 22);
    dv.setFloat32(8, -999, true);
    dv.setFloat32(12, this.panC, true);
    this.onEvent?.(dv);
  }

  private emitPowerBoard() {
    const dv = this.header(EV.powerBoard);
    dv.setFloat32(4, (this.pct / 100) * 7.5, true);
    dv.setFloat32(8, 240, true);
    dv.setUint8(17, Math.max(20, Math.round(this.panC * 0.55)));
    dv.setInt16(18, 30 + Math.round(this.pct / 3), true);
    this.onEvent?.(dv);
  }

  private statusView() {
    const dv = new DataView(new ArrayBuffer(20));
    dv.setUint16(0, this.control, true);
    dv.setUint8(2, 0);
    dv.setUint8(3, 1);
    dv.setUint8(4, Math.round(this.mode === BurnerMode.Power ? this.target * 100 : this.pct));
    dv.setUint8(5, Math.round(this.pct));
    dv.setUint8(7, 2);
    dv.setUint8(8, 1);
    return dv;
  }

  private emitStatus() {
    this.onStatus?.(this.statusView());
  }

  async readStatus() {
    return this.statusView();
  }

  async readMode() {
    const dv = new DataView(new ArrayBuffer(36));
    dv.setUint16(0, 0x801b, true);
    dv.setUint8(2, this.mode);
    dv.setFloat32(3, this.target, true);
    dv.setUint32(32, this.deadline ? Math.max(0, Math.round((this.deadline - Date.now()) / 1000)) : this.timeoutS, true);
    return dv;
  }

  async readLinkedCookware() {
    const out = new Uint8Array(20);
    out.set([0x01, 0x80], 0);
    out.set(this.linked, 2);
    return new DataView(out.buffer);
  }

  async writeMode(buf: ArrayBuffer) {
    const dv = new DataView(buf);
    this.mode = dv.getUint8(2);
    this.target = dv.getFloat32(3, true);
    this.timeoutS = dv.getUint32(32, true);
    this.deadline = this.timeoutS > 0 ? Date.now() + this.timeoutS * 1000 : 0;
    if (this.mode === BurnerMode.Off || this.timeoutS === 0) {
      this.mode = BurnerMode.Disabled;
      this.target = 0;
      this.deadline = 0;
    }
    this.emitStatus();
  }

  async writeCookwareLink(buf: ArrayBuffer) {
    this.linked = new Uint8Array(buf, 2, 6).slice();
  }

  async writeCommand() {}
}
