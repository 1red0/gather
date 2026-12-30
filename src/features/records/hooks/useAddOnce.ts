"use client";

import { useState } from "react";

import { type AddOnce, onceAdder } from "../model/add-once";

/** Adds what an open form holds, once however many times it is sent. */
export function useAddOnce(): AddOnce {
  const [addOnce] = useState(onceAdder);
  return addOnce;
}
