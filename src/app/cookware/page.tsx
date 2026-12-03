import type { Metadata } from "next";
import { CookwareScreen } from "@/components/CookwareScreen";

export const metadata: Metadata = { title: "Cookware · Cue Kitchen" };

export default function CookwarePage() {
  return <CookwareScreen />;
}
