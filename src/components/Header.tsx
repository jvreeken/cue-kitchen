"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bluetooth, BluetoothOff, Loader2 } from "lucide-react";
import { useCue } from "@/lib/cue/useCue";

const NAV = [
  { href: "/", label: "Cook" },
  { href: "/programs", label: "Programs" },
  { href: "/cookware", label: "Cookware" },
  { href: "/settings", label: "Settings" },
] as const;

export function Header() {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-20 border-b border-steel-200 bg-steel-100/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-8 gap-y-2 px-5 py-3 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Cue Kitchen home">
          <Knob />
          <span className="font-display text-[22px] font-semibold tracking-tight">Cue Kitchen</span>
        </Link>
        <nav className="order-3 flex w-full gap-1 sm:order-none sm:w-auto" aria-label="Main">
          {NAV.map((n) => {
            const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-lg px-3 py-1.5 text-[15px] font-medium transition-colors ${
                  active ? "bg-graphite text-white" : "text-steel-700 hover:bg-steel-150"
                }`}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto">
          <ConnectionControl />
        </div>
      </div>
    </header>
  );
}

/** A range knob, top-down: steel cap with a red indicator line. */
function Knob() {
  return (
    <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden>
      <defs>
        <radialGradient id="kn" cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.6" stopColor="#c9ced3" />
          <stop offset="1" stopColor="#8f979e" />
        </radialGradient>
      </defs>
      <circle cx="15" cy="15" r="13.5" fill="url(#kn)" stroke="#7c848b" />
      <circle cx="15" cy="15" r="9" fill="none" stroke="#9aa1a8" strokeWidth="0.75" />
      <line x1="15" y1="3.5" x2="15" y2="10" stroke="#c3372c" strokeWidth="2.4" strokeLinecap="round" transform="rotate(40 15 15)" />
    </svg>
  );
}

export function ConnectionControl() {
  const [s, engine] = useCue();
  if (!s.bluetooth && !s.simulated) {
    return (
      <div className="flex items-center gap-3 text-sm text-steel-700">
        <BluetoothOff size={16} aria-hidden />
        <span>Open in Chrome to connect</span>
        <button className="key py-1.5 text-sm" onClick={() => engine?.connect({ demo: true })}>
          Try the demo
        </button>
      </div>
    );
  }
  if (s.phase === "connected" || s.phase === "reconnecting") {
    return (
      <div className="flex items-center gap-3 text-sm">
        <span className="flex items-center gap-2 text-steel-700">
          {s.phase === "reconnecting" ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <span className="h-2 w-2 rounded-full bg-ok" aria-hidden />}
          {s.phase === "reconnecting" ? "Reconnecting…" : s.deviceName}
        </span>
        <button className="key py-1.5 text-sm" onClick={() => engine?.disconnect()}>
          Disconnect
        </button>
      </div>
    );
  }
  const busy = s.phase === "choosing" || s.phase === "connecting";
  return (
    <div className="flex items-center gap-2">
      <button className="text-sm text-steel-500 underline-offset-4 hover:underline" onClick={() => engine?.connect({ demo: true })}>
        Demo
      </button>
      <button className="key key-dark py-1.5 text-sm" disabled={busy} onClick={() => engine?.connect()}>
        {busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Bluetooth size={15} aria-hidden />}
        {s.phase === "choosing" ? "Pick your cooktop…" : s.phase === "connecting" ? "Connecting…" : "Connect cooktop"}
      </button>
    </div>
  );
}
