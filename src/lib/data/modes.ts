/** Cooking modes — quick starting points for freestyle cooking. */

export interface CookMode {
  id: string;
  name: string;
  hint: string;
  vessel: "pan" | "pot" | "any";
  kind: "temp" | "power";
  /** °F for temp modes, % for power modes */
  value: number;
  /** Highest burner power the smooth hold may use (temperature modes). */
  cap?: number;
  min: number;
  max: number;
}

export const MODES: CookMode[] = [
  { id: "sear", cap: 100, name: "Sear", hint: "Steak, scallops, smash burgers", vessel: "pan", kind: "temp", value: 450, min: 400, max: 475 },
  { id: "saute", cap: 85, name: "Sauté", hint: "Vegetables, chicken pieces, stir-fry", vessel: "pan", kind: "temp", value: 375, min: 325, max: 425 },
  { id: "pan-fry", cap: 80, name: "Pan-fry", hint: "Cutlets, fish, potatoes in a little oil", vessel: "pan", kind: "temp", value: 350, min: 300, max: 400 },
  { id: "eggs", cap: 45, name: "Eggs", hint: "Fried, scrambled, omelettes", vessel: "pan", kind: "temp", value: 285, min: 225, max: 325 },
  { id: "deep-fry", cap: 100, name: "Deep fry", hint: "Chef's Pot, oil ⅓ full at most", vessel: "pot", kind: "temp", value: 350, min: 300, max: 375 },
  { id: "sous-vide", cap: 60, name: "Sous vide", hint: "Chef's Pot of water, bagged food", vessel: "pot", kind: "temp", value: 135, min: 120, max: 185 },
  { id: "keep-warm", cap: 35, name: "Keep warm", hint: "Hold finished food without cooking it further", vessel: "any", kind: "temp", value: 160, min: 140, max: 180 },
  { id: "melt", cap: 25, name: "Melt", hint: "Butter, chocolate", vessel: "any", kind: "temp", value: 115, min: 100, max: 135 },
  { id: "simmer", name: "Simmer", hint: "Sauces, soups, braises", vessel: "pot", kind: "power", value: 12, min: 5, max: 25 },
  { id: "boil", name: "Boil", hint: "Pasta water, blanching", vessel: "pot", kind: "power", value: 80, min: 50, max: 100 },
];

export const CUSTOM_TEMP: CookMode = { id: "custom-temp", name: "Any temperature", hint: "Pick an exact pan temperature", vessel: "any", kind: "temp", value: 350, min: 100, max: 475 };
export const CUSTOM_POWER: CookMode = { id: "custom-power", name: "Fixed power", hint: "Constant power, like a regular burner", vessel: "any", kind: "power", value: 25, min: 5, max: 100 };
