"use client";

import { useEffect, useLayoutEffect, type ReactNode } from "react";

import { answerWith } from "@/shared/client/api";
import { demoApi } from "../model/demo";
import { markWhenReady, previewFrame } from "@/shared/client/preview";

import { PlannerShell } from "@/features/planner/ui/PlannerShell";

/** The planner over an invented wedding, for visitors. It lasts from page to page, until a reload. */
export function DemoShell({ children }: { children: ReactNode }) {
  // A layout effect: in place before any screen's own effects ask for their data.
  useLayoutEffect(() => answerWith(demoApi()), []);
  useEffect(() => {
    const frame = previewFrame();
    return frame ? markWhenReady(frame) : undefined;
  }, []);
  return <PlannerShell demo>{children}</PlannerShell>;
}
