"use client";

import { useEffect, useState } from "react";
import { useCue } from "@/lib/cue/useCue";

export function Toaster() {
  const [s] = useCue();
  const [hiddenId, setHiddenId] = useState<number | null>(null);
  const toast = s.toast;

  useEffect(() => {
    if (!toast) return;
    const h = setTimeout(() => setHiddenId(toast.id), toast.level === "error" ? 9000 : 5000);
    return () => clearTimeout(h);
  }, [toast]);

  const show = !!toast && hiddenId !== toast.id;
  const tone =
    toast?.level === "error"
      ? "border-signal bg-[#fbe9e7] text-signal-dark"
      : toast?.level === "warn"
        ? "border-[#d9b66b] bg-[#fbf3e2] text-[#5f430e]"
        : toast?.level === "ok"
          ? "border-[#9cc7ad] bg-[#eaf5ee] text-[#1f5435]"
          : "border-steel-300 bg-white text-graphite";

  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
      <div
        className={`max-w-xl rounded-xl border px-5 py-3 text-[15px] font-medium shadow-lg transition-all duration-200 ${tone} ${
          show ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
        }`}
      >
        {toast?.text}
      </div>
    </div>
  );
}
