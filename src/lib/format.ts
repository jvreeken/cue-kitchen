import { cToF, type Unit } from "./cue/engine";

export const tempIn = (c: number, unit: Unit) => (unit === "F" ? cToF(c) : c);
export const fmtTemp = (c: number | null | undefined, unit: Unit) => (c == null ? "--" : `${Math.round(tempIn(c, unit))}`);
export const fmtTempUnit = (c: number | null | undefined, unit: Unit) => (c == null ? "--" : `${fmtTemp(c, unit)}°${unit}`);
export const fmtF = (f: number, unit: Unit) => (unit === "F" ? `${Math.round(f)}°F` : `${Math.round(((f - 32) * 5) / 9)}°C`);

export const fmtClock = (s: number) => {
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
};

/**
 * Stainless steel heat-tint scale, stretched over cooking temperatures (°F):
 * cool steel → straw → gold → bronze → plum → temper blue.
 */
const STOPS: [number, [number, number, number]][] = [
  [70, [142, 153, 163]],
  [180, [216, 182, 94]],
  [300, [197, 146, 54]],
  [390, [163, 95, 43]],
  [450, [122, 63, 110]],
  [500, [60, 94, 168]],
];

export function heatTint(f: number | null | undefined): string {
  if (f == null || !Number.isFinite(f)) return "rgb(142 153 163)";
  if (f <= STOPS[0][0]) return `rgb(${STOPS[0][1].join(" ")})`;
  for (let i = 1; i < STOPS.length; i++) {
    const [f1, c1] = STOPS[i];
    const [f0, c0] = STOPS[i - 1];
    if (f <= f1) {
      const k = (f - f0) / (f1 - f0);
      return `rgb(${c0.map((v, j) => Math.round(v + (c1[j] - v) * k)).join(" ")})`;
    }
  }
  return `rgb(${STOPS[STOPS.length - 1][1].join(" ")})`;
}

export const TINT_STOPS_F = STOPS.map(([f]) => f);
