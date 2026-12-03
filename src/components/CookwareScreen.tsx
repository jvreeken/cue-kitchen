"use client";

import { useEffect } from "react";
import { Check, Link2, Plus, Trash2 } from "lucide-react";
import { useCue } from "@/lib/cue/useCue";

export function CookwareScreen() {
  const [s, engine] = useCue();
  const connected = s.phase === "connected";
  const linked = s.linkedId && s.linkedId !== "00:00:00:00:00:00" ? s.linkedId : null;

  useEffect(() => {
    if (connected) engine?.rememberLinked();
  }, [connected, s.linkedId, engine]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <section>
        <h1 className="font-display text-[34px] font-semibold leading-tight">Cookware</h1>
        <p className="mt-1 max-w-[60ch] text-[16px] text-steel-700">
          The cooktop reads the temperature straight from your Cue pan or pot. Link the one you&apos;re cooking with; the cooktop remembers it until you link another.
        </p>

        <div className="mt-5 space-y-3">
          {s.cookware.length === 0 && (
            <div className="plate p-5 text-steel-700">
              No cookware saved yet. {connected ? "Add your pan below." : "Connect to the cooktop, then add your pan."}
            </div>
          )}
          {s.cookware.map((c) => {
            const isLinked = c.id === linked;
            return (
              <div key={c.id} className="plate flex items-center gap-4 p-4">
                <PanIcon kind={c.name.includes("Pot") ? "pot" : "pan"} />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{c.name}</div>
                  <div className="text-[13px] text-steel-500">ID {c.id}</div>
                </div>
                {isLinked ? (
                  <span className="flex items-center gap-1.5 rounded-full bg-[#eaf5ee] px-3 py-1 text-[14px] font-medium text-ok">
                    <Check size={14} aria-hidden /> On the Cue zone
                  </span>
                ) : (
                  <button className="key py-1.5 text-sm" disabled={!connected} onClick={() => engine?.useCookware(c.id)}>
                    <Link2 size={15} aria-hidden /> Use this
                  </button>
                )}
                <button className="rounded-lg p-2 text-steel-500 hover:bg-steel-150" aria-label={`Forget ${c.name}`} onClick={() => engine?.removeCookware(c.id)}>
                  <Trash2 size={16} aria-hidden />
                </button>
              </div>
            );
          })}
        </div>

        <button className="key key-dark mt-4" disabled={!connected} onClick={() => engine?.addCookware()}>
          <Plus size={16} aria-hidden /> Add cookware
        </button>
        {!connected && <p className="mt-2 text-[14px] text-steel-500">Connect to the cooktop first (top right).</p>}
      </section>

      <aside className="plate h-fit p-5">
        <h2 className="font-display text-[22px] font-semibold">Adding a pan or pot</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-steel-700">
          <li>Make sure the handle has a fresh AAA battery.</li>
          <li>Double-tap the handle firmly to wake it.</li>
          <li>Click Add cookware and choose it from Chrome&apos;s list. It shows up with a short code name.</li>
          <li>The cooktop links to it straight away. You&apos;ll see the pan&apos;s temperature on the Cook screen within a few seconds.</li>
        </ol>
        <p className="mt-4 text-[13px] text-steel-500">
          Only the front-right zone is a Cue zone. Linking happens over Bluetooth between the cooktop and the pan; this page only tells the cooktop which pan to use.
        </p>
      </aside>
    </div>
  );
}

function PanIcon({ kind }: { kind: "pan" | "pot" }) {
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden className="flex-none">
      <rect width="44" height="44" rx="10" fill="#16181b" />
      {kind === "pan" ? (
        <>
          <circle cx="18" cy="22" r="11" fill="none" stroke="#b9bfc5" strokeWidth="2" />
          <line x1="29" y1="22" x2="40" y2="22" stroke="#b9bfc5" strokeWidth="3" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="22" cy="22" r="11" fill="none" stroke="#b9bfc5" strokeWidth="2" />
          <line x1="6" y1="22" x2="11" y2="22" stroke="#b9bfc5" strokeWidth="3" strokeLinecap="round" />
          <line x1="33" y1="22" x2="38" y2="22" stroke="#b9bfc5" strokeWidth="3" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}
