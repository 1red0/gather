"use client";

import { useState } from "react";

/** More than any wedding here: a slip of the finger doesn't have to be added up. */
const MOST_GUESTS = 2000;

/** The number of guests typed to compare for; null while there is none. */
export function useGuestCount() {
  const [typed, setTyped] = useState("");
  const type = (text: string) => {
    const digits = text.replace(/\D/g, "").slice(0, 4);
    setTyped(Number(digits) > MOST_GUESTS ? String(MOST_GUESTS) : digits);
  };
  return { typed, count: Number(typed) || null, type };
}
