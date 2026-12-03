# Cue Kitchen

A replacement app for the Hestan Cue system (the official app was retired in July 2025).
It runs in Chrome and talks to the cooktop over Web Bluetooth.

- **Cook** – live pan temperature, freestyle cooking modes (sear, sauté, eggs, deep fry, sous vide, simmer, boil…), timers that turn off or keep warm.
- **Programs** – guided step-by-step cooks; the cooktop's Next button advances steps.
- **Cookware** – link a Cue pan, Chef's Pot or probe to the Cue zone.
- **Settings** – units, temperature cap, command lifetime, alerts, PID tuning, live diagnostics.
- **Demo** – a simulated cooktop for trying everything without hardware.

## Safety model

The cooktop only accepts heat commands after someone presses **Cue** on the zone, and touching its controls takes over at once.
Every heat command carries a timeout (default 120 s) that the app keeps renewing; if the page closes or Bluetooth drops, the burner stops on its own.
The app also turns the burner off if the pan passes 500°F or its temperature reading goes stale.

## Protocol

See `src/lib/cue/protocol.ts` — decoded from the Hestan Cue Android app 1.5.43 and checked against a Hestan 30" induction cooktop and 11" Cue fry pan.

## Development

```bash
npm install
npm run dev
```

Web Bluetooth needs Chrome (desktop or Android) and HTTPS or localhost.

Fonts: Barlow and Barlow Semi Condensed (SIL Open Font License).
