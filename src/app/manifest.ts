import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Cue Kitchen",
    short_name: "Cue",
    description: "Precision control for the Hestan Cue cooktop and smart cookware.",
    start_url: "/",
    display: "standalone",
    background_color: "#e9ebed",
    theme_color: "#e9ebed",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
