"use client";

import { useEffect, useRef } from "react";
import { cToF, type CueState } from "@/lib/cue/engine";
import { heatTint } from "@/lib/format";

const WINDOW_MS = 15 * 60_000;

/** Pan temperature over the last 15 minutes, drawn in heat-tint colours. */
export function TempTrace({ s }: { s: CueState }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const W = cv.clientWidth;
      const H = cv.clientHeight;
      if (!W || !H) return;
      if (cv.width !== Math.round(W * dpr)) {
        cv.width = Math.round(W * dpr);
        cv.height = Math.round(H * dpr);
      }
      const x = cv.getContext("2d")!;
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.clearRect(0, 0, W, H);
      const unit = s.settings.unit;
      const conv = (c: number) => (unit === "F" ? cToF(c) : c);
      const now = Date.now();
      const t0 = now - WINDOW_MS;
      const pts = s.history.filter((h) => h.t >= t0);
      const vals = pts.flatMap((p) => [conv(p.c), ...(p.targetC != null ? [conv(p.targetC)] : [])]);
      const step = unit === "F" ? 100 : 50;
      let lo = Math.min(unit === "F" ? 50 : 0, ...vals);
      let hi = Math.max(unit === "F" ? 300 : 150, ...vals);
      lo = Math.floor(lo / step) * step;
      hi = Math.ceil(hi / step) * step;
      const pad = { l: 44, r: 12, t: 10, b: 24 };
      const X = (t: number) => pad.l + ((t - t0) / WINDOW_MS) * (W - pad.l - pad.r);
      const Y = (v: number) => H - pad.b - ((v - lo) / (hi - lo)) * (H - pad.t - pad.b);

      x.font = "12px var(--font-barlow), sans-serif";
      x.fillStyle = "#737b83";
      x.strokeStyle = "#d3d7db";
      x.lineWidth = 1;
      for (let v = lo; v <= hi; v += step) {
        x.beginPath();
        x.moveTo(pad.l, Y(v) + 0.5);
        x.lineTo(W - pad.r, Y(v) + 0.5);
        x.stroke();
        x.fillText(`${v}°`, 6, Y(v) + 4);
      }
      for (const m of [15, 10, 5, 0]) {
        const label = m ? `${m} min ago` : "now";
        const tx = X(now - m * 60_000);
        x.fillText(label, Math.min(W - pad.r - x.measureText(label).width, Math.max(pad.l, tx - x.measureText(label).width / 2)), H - 6);
      }

      // target
      x.setLineDash([5, 5]);
      x.strokeStyle = "#454b51";
      x.lineWidth = 1.5;
      x.beginPath();
      let started = false;
      for (const p of pts) {
        if (p.targetC == null) {
          started = false;
          continue;
        }
        const px = X(p.t);
        const py = Y(conv(p.targetC));
        if (started) x.lineTo(px, py);
        else x.moveTo(px, py);
        started = true;
      }
      x.stroke();
      x.setLineDash([]);

      // pan temperature, coloured by heat tint
      x.lineWidth = 3;
      x.lineCap = "round";
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        if (b.t - a.t > 20_000) continue;
        x.strokeStyle = heatTint(cToF(b.c));
        x.beginPath();
        x.moveTo(X(a.t), Y(conv(a.c)));
        x.lineTo(X(b.t), Y(conv(b.c)));
        x.stroke();
      }
      if (!pts.length) {
        x.fillStyle = "#979ea5";
        x.font = "15px var(--font-barlow), sans-serif";
        x.fillText("The pan's temperature will draw here once it's connected.", pad.l + 8, pad.t + 28);
      }
    };
    draw();
    const id = setInterval(draw, 5000);
    window.addEventListener("resize", draw);
    return () => {
      clearInterval(id);
      window.removeEventListener("resize", draw);
    };
  }, [s.history, s.settings.unit]);

  return <canvas ref={ref} className="block h-[210px] w-full" aria-label="Pan temperature over the last 15 minutes" />;
}
