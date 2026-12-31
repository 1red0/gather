"use client";

import { useEffect, useEffectEvent, useState } from "react";

import { closeOnBack } from "@/shared/client/back-button";

/** A phone on its side: the bars around the plan would leave it hardly any height. */
const PHONE_ON_ITS_SIDE = "(orientation: landscape) and (max-height: 500px) and (pointer: coarse)";

/**
 * Whether the plan takes the whole screen, without the page's heading, menu and
 * list: with its button, or by turning a phone on its side. Escape and Back leave
 * it. It is the page that fills the screen, not the browser, as iPhones only
 * allow that for videos.
 */
export function useFullScreen(isCovered: boolean) {
  const [isFull, setIsFull] = useState(() => window.matchMedia(PHONE_ON_ITS_SIDE).matches);

  useEffect(() => {
    const phone = window.matchMedia(PHONE_ON_ITS_SIDE);
    const onTurn = () => setIsFull(phone.matches);
    phone.addEventListener("change", onTurn);
    return () => phone.removeEventListener("change", onTurn);
  }, []);

  const onEscape = useEffectEvent((event: KeyboardEvent) => {
    // What is open or held on the plan closes first, and stops the key there.
    if (event.key === "Escape" && !event.defaultPrevented && !isCovered) setIsFull(false);
  });
  useEffect(() => {
    if (!isFull) return;
    const listener = (event: KeyboardEvent) => onEscape(event);
    document.addEventListener("keydown", listener);
    const forgetBack = closeOnBack(() => setIsFull(false));
    return () => {
      document.removeEventListener("keydown", listener);
      forgetBack();
    };
  }, [isFull]);

  return { isFull: isFull && !isCovered, toggleFull: () => setIsFull(!isFull) };
}
