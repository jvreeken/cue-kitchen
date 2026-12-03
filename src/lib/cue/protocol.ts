/**
 * Hestan Cue Bluetooth protocol.
 *
 * Decoded from the Hestan Cue Android app (1.5.43) and checked against live
 * captures from a Hestan 30" induction cooktop (product 0x29) and an 11" Cue
 * fry pan (product 0x08). Everything is little-endian. Every write starts with
 * a u16 request id.
 */

const burner = (short: string) => `0000${short}-6209-4984-454e-f27d42fb55e3`;

export const UUID = {
  burnerService: burner("1541"),
  thermometer: burner("1542"), // R/W — which cookware the cooktop reads
  burnerMode: burner("1543"), // R/W — heat command (36 bytes)
  status: burner("1545"), // R/N — zone status (20 bytes)
  events: burner("1546"), // Indicate — event stream (20 bytes)
  command: burner("1547"), // W — one-byte commands
  cookwareAdvertised: "0000fa81-8a11-4222-9610-53f79479ca03",
  cookwareService: "684d219a-e1c3-259e-4247-14d9beb85adc",
  cookwareTemp: "684d219c-e1c3-259e-4247-14d9beb85adc",
  cookwareId: "684d219d-e1c3-259e-4247-14d9beb85adc",
  deviceInfo: "device_information",
  hardwareRevision: "hardware_revision_string",
} as const;

export enum BurnerMode {
  Manual = 0,
  Temperature = 1,
  Power = 2,
  Off = 3,
  Disabled = 4,
}

export const burnerModeLabel: Record<number, string> = {
  0: "Manual",
  1: "Holding temperature",
  2: "Fixed power",
  3: "Off",
  4: "Idle",
};

/** HccAppControlState — who is allowed to drive the zone. */
export enum ControlState {
  Off = 0,
  On = 1,
  OnRemote = 3,
  ZoneOn = 5,
  App = 7,
}

export const controlStateLabel: Record<number, string> = {
  0: "Cooktop off",
  1: "Cooktop on",
  3: "Cooktop on",
  5: "Zone on, manual",
  7: "This app has control",
};

export const cookwareSensorLabel = [
  "No reading",
  "OK",
  "Corrupt data",
  "Sensor open",
  "Too hot",
  "Too cold",
  "Starting up",
];

export enum Cmd {
  LedIdleOn = 2,
  LedIdleOff = 3,
  LedIdleBlink = 4,
  AppHasControl = 5,
  AppHasLockout = 6,
  ClearStatus = 7,
  RequestAppControl = 8,
}

export type EventKind = "data" | "info" | "warning" | "stop";

export const EVENTS: Record<number, { text: string; kind: EventKind }> = {
  0x2202: { text: "Corrupt packet from cookware", kind: "warning" },
  0x5001: { text: "Cookware battery problem", kind: "warning" },
  0x5009: { text: "Temperature too high — cooktop stopped", kind: "stop" },
  0x500a: { text: "Cooktop reported an error", kind: "stop" },
  0x500b: { text: "Temperature isn't rising as expected", kind: "warning" },
  0x500d: { text: "Cooktop event queue overflowed", kind: "warning" },
  0x500e: { text: "Cooktop command queue overflowed", kind: "warning" },
  0x500f: { text: "Cooktop requires a handshake", kind: "stop" },
  0x5010: { text: "Handshake rejected", kind: "stop" },
  0x5011: { text: "Cooktop can't read the cookware", kind: "stop" },
  0x5012: { text: "Cooktop rejected a command", kind: "stop" },
  0x5013: { text: "Cookware link needs refreshing", kind: "warning" },
  0x6004: { text: "Next pressed on cooktop", kind: "info" },
  0x6005: { text: "Next held on cooktop", kind: "info" },
  0x6006: { text: "Next released", kind: "data" },
  0x6008: { text: "Status changed", kind: "data" },
  0x6009: { text: "Status changed", kind: "data" },
  0x600a: { text: "Controls touched on the cooktop", kind: "warning" },
  0x600b: { text: "Power pressed", kind: "info" },
  0x600c: { text: "Cooktop turned off", kind: "info" },
  0x600d: { text: "Power released", kind: "data" },
  0x600e: { text: "No cookware on the zone", kind: "warning" },
  0x600f: { text: "Cookware back on the zone", kind: "info" },
  0x6010: { text: "Cookware stopped responding", kind: "warning" },
  0x6011: { text: "Handshake OK", kind: "info" },
  0x6012: { text: "Key written", kind: "info" },
  0x6013: { text: "Cooktop asks you to press Power", kind: "info" },
  0x6014: { text: "Cooktop asks you to press Next", kind: "info" },
  0x6015: { text: "Control handed to this app", kind: "info" },
  0x6016: { text: "Cooktop took control back", kind: "warning" },
  0x7001: { text: "Heartbeat", kind: "data" },
  0x7002: { text: "Power board", kind: "data" },
  0x7003: { text: "Burner data", kind: "data" },
  0x7004: { text: "Cookware info", kind: "data" },
  0x7005: { text: "Cookware temperature", kind: "data" },
};

export const EV = {
  nextPress: 0x6004,
  nextHold: 0x6005,
  manualControl: 0x600a,
  noPan: 0x600e,
  panReturned: 0x600f,
  panTimeout: 0x6010,
  controlGranted: 0x6015,
  controlRevoked: 0x6016,
  powerBoard: 0x7002,
  burnerData: 0x7003,
  cookwareTemp: 0x7005,
} as const;

/** Product ids reported in Device Information → Hardware Revision ("0000-0008"). */
export const PRODUCTS: Record<number, { name: string; kind: "pan" | "pot" | "probe" | "burner" | "cooktop" }> = {
  0: { name: '11" Fry Pan', kind: "pan" },
  1: { name: "5.5 qt Chef's Pot", kind: "pot" },
  8: { name: '11" Fry Pan', kind: "pan" },
  9: { name: "5.5 qt Chef's Pot", kind: "pot" },
  10: { name: "3.5 qt Sauce Pot", kind: "pot" },
  11: { name: "Smart Probe", kind: "probe" },
  13: { name: "Smart Probe", kind: "probe" },
  14: { name: '11" Fry Pan', kind: "pan" },
  16: { name: "5.5 qt Chef's Pot", kind: "pot" },
  17: { name: "3.5 qt Sauce Pot", kind: "pot" },
  18: { name: '11" Non-stick Pan', kind: "pan" },
  32: { name: "Cue Smart Burner", kind: "burner" },
  33: { name: 'Hestan 36" Induction Cooktop', kind: "cooktop" },
  41: { name: 'Hestan 30" Induction Cooktop', kind: "cooktop" },
};

export function productFromRevision(rev: string): number | null {
  const m = /^\s*[0-9a-f]+-([0-9a-f]+)\s*$/i.exec(rev);
  return m ? parseInt(m[1], 16) : null;
}

/** Hestan's default PID gains for temperature mode (from the app, Cue burner). */
export const DEFAULT_PID: number[] = [0.008, 0.006, 0.06, 0.008, 0.006, 0.06];

/* ---------------------------------------------------------------- decoding */

export interface ZoneStatus {
  control: number;
  cookwarePresent: boolean;
  cookwareSensor: number;
  targetPct: number;
  currentPct: number;
  packetStatus: number;
  zoneIndex: number;
  cookwareInRange: boolean;
}

export function decodeStatus(dv: DataView): ZoneStatus {
  return {
    control: dv.getUint16(0, true),
    cookwarePresent: dv.getUint8(2) === 0,
    cookwareSensor: dv.getUint8(3),
    targetPct: dv.getUint8(4),
    currentPct: dv.getUint8(5),
    packetStatus: dv.getUint8(6),
    zoneIndex: dv.getUint8(7),
    cookwareInRange: dv.getUint8(8) !== 0,
  };
}

export interface ModeState {
  mode: number;
  target: number;
  timeoutS: number;
}

export function decodeMode(dv: DataView): ModeState {
  return { mode: dv.getUint8(2), target: dv.getFloat32(3, true), timeoutS: dv.getUint32(32, true) };
}

export type CueEvent =
  | { code: number; type: "cookwareTemp"; tempC: number | null; battery: number; coldJunctionC: number; errors: [number, number] }
  | { code: number; type: "powerBoard"; amps: number; volts: number; glassC: number; igbtC: number }
  | { code: number; type: "burnerData"; positionPct: number; chipC: number }
  | { code: number; type: "other" };

const plausible = (t: number) => Number.isFinite(t) && t > -50 && t < 450;

export function decodeEvent(dv: DataView): CueEvent {
  const code = dv.getUint16(2, true);
  if (code === EV.cookwareTemp && dv.byteLength >= 20) {
    const t1 = dv.getFloat32(8, true);
    const t2 = dv.getFloat32(12, true); // base ("bottom") temperature
    return {
      code,
      type: "cookwareTemp",
      tempC: plausible(t2) ? t2 : plausible(t1) ? t1 : null,
      battery: dv.getUint8(6),
      coldJunctionC: dv.getInt8(7),
      errors: [dv.getUint8(18), dv.getUint8(19)],
    };
  }
  if (code === EV.powerBoard && dv.byteLength >= 20) {
    return { code, type: "powerBoard", amps: dv.getFloat32(4, true), volts: dv.getFloat32(8, true), glassC: dv.getUint8(17), igbtC: dv.getInt16(18, true) };
  }
  if (code === EV.burnerData && dv.byteLength >= 9) {
    return { code, type: "burnerData", positionPct: dv.getFloat32(4, true) * 100, chipC: dv.getUint8(8) };
  }
  return { code, type: "other" };
}

/* ---------------------------------------------------------------- encoding */

let requestId = 0;
const nextRequestId = () => (requestId = requestId >= 32767 ? 1 : requestId + 1);

/** 1543 — [req u16][mode u8][target f32][pid f32 ×6][thermocouple u8 = 1][timeout u32]. */
export function encodeMode(mode: BurnerMode, target: number, timeoutS: number, pid?: number[]): ArrayBuffer {
  const dv = new DataView(new ArrayBuffer(36));
  dv.setUint16(0, nextRequestId(), true);
  dv.setUint8(2, mode);
  dv.setFloat32(3, target, true);
  for (let i = 0; i < 6; i++) dv.setFloat32(7 + i * 4, pid?.[i] ?? 0, true);
  dv.setUint8(31, 1);
  dv.setUint32(32, Math.max(0, Math.round(timeoutS)) >>> 0, true);
  return dv.buffer;
}

export const encodeHoldTemp = (tempC: number, timeoutS: number, pid: number[]) =>
  encodeMode(BurnerMode.Temperature, tempC, timeoutS, pid);
export const encodePower = (pct: number, timeoutS: number) =>
  encodeMode(BurnerMode.Power, Math.min(100, Math.max(0, pct)) / 100, timeoutS);
export const encodeOff = () => encodeMode(BurnerMode.Off, 0, 0);

/** 1542 — [req u16][cookware id, 6 bytes as read from 684D219D][zero pad to 20]. */
export function encodeCookwareLink(id: Uint8Array): ArrayBuffer {
  const out = new Uint8Array(20);
  new DataView(out.buffer).setUint16(0, nextRequestId(), true);
  out.set(id.slice(0, 6), 2);
  return out.buffer;
}

/** 1547 — [req u16][cmd u8]. */
export function encodeCommand(cmd: Cmd): ArrayBuffer {
  const dv = new DataView(new ArrayBuffer(3));
  dv.setUint16(0, nextRequestId(), true);
  dv.setUint8(2, cmd);
  return dv.buffer;
}

export const linkedIdFrom = (dv: DataView) => new Uint8Array(dv.buffer, dv.byteOffset + 2, 6).slice();

export const idToHex = (id: Uint8Array | number[]) =>
  Array.from(id, (b) => b.toString(16).padStart(2, "0")).join(":");

export const hexToId = (hex: string) => Uint8Array.from(hex.split(":").map((h) => parseInt(h, 16)));

export const toHex = (buf: ArrayBuffer) =>
  Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join(" ");
