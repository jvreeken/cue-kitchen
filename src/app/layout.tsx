import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Header } from "@/components/Header";
import { Toaster } from "@/components/Toaster";
import "./globals.css";

const barlow = localFont({
  variable: "--font-barlow",
  src: [
    { path: "./fonts/barlow-latin-400-normal.woff2", weight: "400" },
    { path: "./fonts/barlow-latin-500-normal.woff2", weight: "500" },
    { path: "./fonts/barlow-latin-600-normal.woff2", weight: "600" },
  ],
});

const barlowCondensed = localFont({
  variable: "--font-barlow-condensed",
  src: [
    { path: "./fonts/barlow-semi-condensed-latin-500-normal.woff2", weight: "500" },
    { path: "./fonts/barlow-semi-condensed-latin-600-normal.woff2", weight: "600" },
    { path: "./fonts/barlow-semi-condensed-latin-700-normal.woff2", weight: "700" },
  ],
});

export const metadata: Metadata = {
  title: "Cue Kitchen",
  description: "Precision control for the Hestan Cue cooktop and smart cookware.",
  applicationName: "Cue Kitchen",
};

export const viewport: Viewport = {
  themeColor: "#e9ebed",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${barlow.variable} ${barlowCondensed.variable} h-full`}>
      <body className="min-h-full">
        <Header />
        <main className="mx-auto w-full max-w-[1240px] px-5 pb-16 pt-4 sm:px-8">{children}</main>
        <Toaster />
      </body>
    </html>
  );
}
