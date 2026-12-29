"use client";

import { ALL_ART, heart, pawLeft, pawRight, watercolour } from "@/shared/appearance/invitation-art";

import { pen, script } from "./fonts";

/** Longest wait for the drawings and the lettering before it starts without them. */
const WAIT_MS = 3000;

/** A picture or font that doesn't load is left out; the rest still plays. */
const nothing = () => undefined;

let loading: Promise<unknown> | undefined;

/** Everything there before it starts, so nothing pops in halfway. */
export function loadArt(): Promise<unknown> {
  loading ??= Promise.all([
    ...[...ALL_ART, heart, pawLeft, pawRight, watercolour].map((art) => {
      const image = new Image();
      image.src = art.src;
      return image.decode().catch(nothing);
    }),
    ...[script, pen].map((font) => document.fonts.load(`40px ${font.style.fontFamily}`, "Dragă").catch(nothing)),
  ]);
  return Promise.race([loading, new Promise((resolve) => setTimeout(resolve, WAIT_MS))]);
}
