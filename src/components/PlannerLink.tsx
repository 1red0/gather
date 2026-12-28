"use client";

import Link from "next/link";
import type { ComponentProps } from "react";

import { usePlanner } from "./PlannerContext";

/** Where the demo's copy of the planner's pages is. */
export const DEMO = "/demo";

/** A link to one of the planner's pages (`href="/guests"`), which in the demo leads to the demo's own. */
export function PlannerLink({ href, ...props }: ComponentProps<typeof Link> & { href: string }) {
  return <Link href={usePlanner().demo ? `${DEMO}${href}` : href} {...props} />;
}
