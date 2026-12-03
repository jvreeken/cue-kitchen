import type { Metadata } from "next";
import { ProgramsScreen } from "@/components/ProgramsScreen";

export const metadata: Metadata = { title: "Programs · Cue Kitchen" };

export default function ProgramsPage() {
  return <ProgramsScreen />;
}
