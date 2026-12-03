"use client";

import { useSyncExternalStore } from "react";

/* One shared clock for countdowns and "how long ago" — ticks while anything is watching. */
const listeners = new Set<() => void>();
let now = 0;
let timer: ReturnType<typeof setInterval> | undefined;

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!timer) {
    now = Date.now();
    timer = setInterval(() => {
      now = Date.now();
      listeners.forEach((l) => l());
    }, 500);
  }
  return () => {
    listeners.delete(cb);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

/** Current time in ms (0 while prerendering), updated twice a second. */
export function useNow(_ms?: number) {
  return useSyncExternalStore(
    subscribe,
    () => now,
    () => 0,
  );
}
