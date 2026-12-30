"use client";

import { useState } from "react";

import { type AddOnce, onceAdder } from "../model/add-once";

/** Adds what an open form holds, once however many times it is sent. `startOver` when it goes on with another record. */
export function useAddOnce(): { addOnce: AddOnce; startOver: () => void } {
  const [addOnce, setAddOnce] = useState(onceAdder);
  return { addOnce, startOver: () => setAddOnce(onceAdder) };
}
