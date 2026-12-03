/**
 * Guided programs. Each step sets the burner, then either waits for the pan to
 * reach temperature, runs a timer, or waits for you (press Next in the app or
 * on the cooktop).
 *
 * Temperatures are pan-base temperatures read by the Cue cookware sensor.
 */

export type Heat = { kind: "temp"; f: number; cap?: number } | { kind: "power"; pct: number } | { kind: "off" };

export interface ProgramStep {
  title: string;
  detail: string;
  heat: Heat;
  /** Wait until the pan is within a few degrees of the target before this step counts as done. */
  preheat?: boolean;
  /** After preheat reaches temperature, hold this many seconds so heat spreads across the base. */
  soakSeconds?: number;
  /** A quick check to do once the pan is ready (shown with the alert). */
  readyCheck?: string;
  /** Seconds. When it runs out you get an alert. */
  seconds?: number;
  /** Move on by itself when the timer ends instead of waiting for Next. */
  autoNext?: boolean;
  /** Chime every N seconds while this step runs (e.g. "stir"). */
  remindEvery?: number;
  remindText?: string;
  /** A prep step: no burner change, just instructions (and an optional timer). */
  prep?: boolean;
  /** Offer an "again" button that jumps back to this step index (batches). */
  repeatFrom?: number;
}

export interface Program {
  id: string;
  title: string;
  summary: string;
  vessel: "pan" | "pot";
  minutes: number;
  image?: string;
  /** Photo of the finished dish, shown on the last step. */
  finishImage?: string;
  tags: string[];
  ingredients?: string[];
  steps: ProgramStep[];
  note?: string;
}

const F = (f: number, cap?: number): Heat => ({ kind: "temp", f, cap });
const P = (pct: number): Heat => ({ kind: "power", pct });
const OFF: Heat = { kind: "off" };

export const PROGRAMS: Program[] = [
  {
    id: "cheese-omelette",
    title: "Four-egg cheese omelette",
    summary: "Guided from cracking the eggs to the plate. A hot preheat so stainless releases, then gentle, capped heat so the eggs set soft and fold cleanly.",
    vessel: "pan",
    minutes: 12,
    image: "/programs/omelette.jpg",
    finishImage: "/programs/omelette-done.jpg",
    tags: ["Breakfast", "Eggs"],
    ingredients: [
      "4 eggs",
      "¼ tsp salt",
      "1 tbsp water (optional — no milk)",
      "1½ tbsp butter",
      "½ cup shredded cheese",
      "Pepper",
      "Silicone spatula and a lid",
    ],
    steps: [
      {
        title: "Crack and season",
        detail:
          "Crack the eggs into a bowl and add the salt. Skip the milk: it waters the eggs down so they tear when you fold. A tablespoon of water is optional for a slightly puffier omelette.",
        heat: OFF,
        prep: true,
      },
      {
        title: "Whisk well",
        detail: "Whisk until the eggs are one even colour with no streaks of white, about 30 seconds. They'll rest while the pan heats — salting ahead keeps them tender.",
        heat: OFF,
        prep: true,
        seconds: 30,
      },
      {
        title: "Set up",
        detail:
          "Cut the butter, measure the cheese, and put the pepper, spatula and lid within reach. Put the empty, dry pan on the front-right zone and turn the cooktop on. Press Next to start heating.",
        heat: OFF,
        prep: true,
      },
      {
        title: "Preheat hot",
        detail:
          "Empty, dry pan. Once it reaches 385°F the app holds it there for a minute so the heat spreads across the whole base — that's what lets stainless release eggs.",
        heat: F(385, 85),
        preheat: true,
        soakSeconds: 60,
        readyCheck: "Flick in a few drops of water: they should bead up and skate around.",
      },
      {
        title: "Butter in",
        detail:
          "Add the butter and swirl it over the bottom and up the sides. It will foam hard while the pan comes down to 300°F. Pour the eggs as soon as the foam settles — before it browns.",
        heat: F(300, 50),
        seconds: 15,
      },
      {
        title: "Pour and leave",
        detail:
          "Pour the eggs in one go and don't touch them for 30 seconds while the edges set. Power is capped low so the cold eggs don't set off a full-power blast.",
        heat: F(285, 40),
        seconds: 30,
      },
      {
        title: "Push and tilt",
        detail:
          "Push the set edges toward the middle with the spatula and tilt so runny egg flows underneath. Work around the pan until the top is mostly set but still glossy.",
        heat: F(285, 45),
        seconds: 75,
      },
      {
        title: "Cheese, then lid",
        detail: "Pepper, then cheese over one half. Put the lid on — it melts the cheese and sets the top without browning the bottom.",
        heat: F(250, 30),
        seconds: 45,
      },
      {
        title: "Fold and slide",
        detail: "Lid off. Run the spatula around the edge, fold the empty half over the cheese, and slide it onto the plate. The burner is off.",
        heat: OFF,
      },
    ],
  },
  {
    id: "steak-medium-rare",
    title: "Pan-seared steak",
    summary: "Hard sear, then a gentler finish. Written for a 1-inch ribeye or strip, medium-rare.",
    vessel: "pan",
    minutes: 20,
    tags: ["Dinner", "Beef"],
    ingredients: ["1-inch steak, patted dry and salted", "1 tbsp high-smoke-point oil", "Butter, garlic and thyme (optional)"],
    steps: [
      { title: "Preheat hot", detail: "Empty pan. It needs to be properly hot for a crust.", heat: F(450), preheat: true },
      { title: "Sear the first side", detail: "Add the oil, lay the steak away from you, and don't move it.", heat: F(450), seconds: 180 },
      { title: "Flip and sear", detail: "Flip once. Sear the second side.", heat: F(450), seconds: 180 },
      {
        title: "Finish gently",
        detail: "Heat drops. Add butter, garlic and thyme if you like and baste. Check with a thermometer: pull at 128–130°F for medium-rare, 138°F for medium.",
        heat: F(325),
        seconds: 90,
      },
      { title: "Rest", detail: "Burner off. Rest the steak 5 minutes on a board before slicing.", heat: OFF, seconds: 300, autoNext: true },
      { title: "Done", detail: "Slice against the grain.", heat: OFF },
    ],
    note: "USDA guidance for whole cuts of beef is 145°F with a 3-minute rest.",
  },
  {
    id: "salmon-crispy-skin",
    title: "Crispy-skin salmon",
    summary: "Skin side down almost all the way, a quick kiss on the flesh side.",
    vessel: "pan",
    minutes: 14,
    tags: ["Dinner", "Fish"],
    ingredients: ["2 skin-on salmon fillets, skin dried well", "1 tbsp oil", "Salt"],
    steps: [
      { title: "Preheat", detail: "Empty pan.", heat: F(400), preheat: true },
      { title: "Skin side down", detail: "Add oil, lay the fillets skin side down and press gently with a spatula for the first 20 seconds so the skin stays flat.", heat: F(400), seconds: 300 },
      { title: "Flip", detail: "Flip for a short finish on the flesh side.", heat: F(325), seconds: 75 },
      { title: "Serve", detail: "Burner off. Serve skin side up so it stays crisp.", heat: OFF },
    ],
  },
  {
    id: "pancakes",
    title: "Pancakes",
    summary: "Even golden pancakes, batch after batch, at a temperature that doesn't drift.",
    vessel: "pan",
    minutes: 20,
    tags: ["Breakfast"],
    steps: [
      { title: "Preheat", detail: "Wipe the pan with a thin film of butter or oil.", heat: F(375), preheat: true },
      { title: "First side", detail: "Ladle the batter in. Flip when bubbles pop and stay open.", heat: F(375), seconds: 120 },
      { title: "Second side", detail: "Flip. A short cook on the second side.", heat: F(375), seconds: 75 },
      { title: "Another batch?", detail: "Plate these. Press Another batch to go again, or Next to finish.", heat: F(375), repeatFrom: 1 },
      { title: "Done", detail: "Burner off.", heat: OFF },
    ],
  },
  {
    id: "grilled-cheese",
    title: "Grilled cheese",
    summary: "Golden outside, melted all the way through, by keeping the heat moderate.",
    vessel: "pan",
    minutes: 10,
    tags: ["Lunch"],
    steps: [
      { title: "Preheat", detail: "Butter the outsides of the bread while the pan heats.", heat: F(325), preheat: true },
      { title: "First side", detail: "Sandwich in. Press lightly.", heat: F(325), seconds: 210 },
      { title: "Second side", detail: "Flip.", heat: F(325), seconds: 180 },
      { title: "Done", detail: "Burner off. Rest one minute before cutting.", heat: OFF },
    ],
  },
  {
    id: "smash-burgers",
    title: "Smash burgers",
    summary: "Very hot pan, thin patties, lacy edges.",
    vessel: "pan",
    minutes: 10,
    tags: ["Dinner", "Beef"],
    steps: [
      { title: "Preheat hot", detail: "Empty pan. Divide the beef into 3 oz balls.", heat: F(450), preheat: true },
      { title: "Smash and sear", detail: "Balls in, smash flat right away with a stiff spatula, season.", heat: F(450), seconds: 120 },
      { title: "Flip and cheese", detail: "Scrape under the crust, flip, add cheese.", heat: F(425), seconds: 60 },
      { title: "Done", detail: "Burner off. Ground beef should reach 160°F.", heat: OFF },
    ],
  },
  {
    id: "caramelized-onions",
    title: "Caramelized onions",
    summary: "Slow and low with stir reminders, so you can do other things.",
    vessel: "pan",
    minutes: 40,
    tags: ["Sides", "Slow"],
    steps: [
      { title: "Preheat", detail: "Add 2 tbsp butter once it's warm.", heat: F(300), preheat: true },
      { title: "Soften", detail: "Add 3 sliced onions and a pinch of salt. Stir when reminded.", heat: F(300), seconds: 900, remindEvery: 180, remindText: "Stir the onions" },
      { title: "Deepen", detail: "Lower heat for the long brown. Splash water if the fond gets dark.", heat: F(275), seconds: 1200, remindEvery: 240, remindText: "Stir the onions" },
      { title: "Done", detail: "Burner off.", heat: OFF },
    ],
  },
  {
    id: "rice",
    title: "Stovetop rice",
    summary: "Boil, then a gentle covered simmer on fixed power. For the Chef's Pot.",
    vessel: "pot",
    minutes: 30,
    tags: ["Sides", "Chef's Pot"],
    steps: [
      { title: "Bring to a boil", detail: "1 cup rinsed rice, 1½ cups water, pinch of salt. Press Next when it boils.", heat: P(70) },
      { title: "Simmer covered", detail: "Lid on. Don't peek.", heat: P(8), seconds: 1080 },
      { title: "Rest", detail: "Burner off. Leave the lid on for 10 minutes, then fluff.", heat: OFF, seconds: 600, autoNext: true },
      { title: "Done", detail: "Fluff and serve.", heat: OFF },
    ],
  },
  {
    id: "tomato-sauce",
    title: "Simmered tomato sauce",
    summary: "A steady low simmer that won't scorch the bottom. For the Chef's Pot.",
    vessel: "pot",
    minutes: 45,
    tags: ["Dinner", "Chef's Pot", "Slow"],
    steps: [
      { title: "Sweat the aromatics", detail: "Olive oil, onion and garlic.", heat: F(300), seconds: 300 },
      { title: "Bring up", detail: "Add tomatoes. Press Next once it bubbles.", heat: P(45) },
      { title: "Simmer", detail: "Partly covered. Stir when reminded.", heat: P(12), seconds: 1800, remindEvery: 600, remindText: "Stir the sauce" },
      { title: "Done", detail: "Burner off. Season to taste.", heat: OFF },
    ],
  },
  {
    id: "fries",
    title: "Twice-fried fries",
    summary: "Blanch low, rest, then crisp hot. Chef's Pot, never more than ⅓ full of oil.",
    vessel: "pot",
    minutes: 40,
    tags: ["Frying", "Chef's Pot"],
    steps: [
      { title: "Heat the oil", detail: "Oil no more than a third of the pot. Don't leave it.", heat: F(325), preheat: true },
      { title: "Blanch", detail: "Fry in batches until soft but pale.", heat: F(325), seconds: 300 },
      { title: "Rest the fries", detail: "Drain on a rack. The oil heats up for the second fry.", heat: F(375), seconds: 600 },
      { title: "Crisp", detail: "Fry again until golden.", heat: F(375), seconds: 180 },
      { title: "Done", detail: "Burner off. Salt right away. Let the oil cool before moving it.", heat: OFF },
    ],
  },
];

export const programById = (id: string) => PROGRAMS.find((p) => p.id === id);
