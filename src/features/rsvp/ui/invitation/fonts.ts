"use client";

import localFont from "next/font/local";

export const script = localFont({
  src: "../../../../shared/appearance/invitation-art/pinyon-script.woff2",
  variable: "--font-script",
  display: "block",
  preload: false,
  adjustFontFallback: false,
});

export const pen = localFont({
  src: "../../../../shared/appearance/invitation-art/square-peg.woff2",
  variable: "--font-pen",
  display: "block",
  preload: false,
  adjustFontFallback: false,
});
