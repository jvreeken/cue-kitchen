"use client";

import { useSyncExternalStore } from "react";
import { INITIAL_STATE, getEngine, type CueEngine, type CueState } from "./engine";

const noSubscribe = () => () => undefined;
const serverSnapshot = () => INITIAL_STATE;

/** Live cooktop state + the engine to act on it. The engine is null during prerendering. */
export function useCue(): [CueState, CueEngine | null] {
  const engine = getEngine();
  const state = useSyncExternalStore(engine ? engine.subscribe : noSubscribe, engine ? engine.getSnapshot : serverSnapshot, serverSnapshot);
  return [state, engine];
}
