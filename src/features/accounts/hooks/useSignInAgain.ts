"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

import { api, weddingOfPage } from "@/shared/client/api";
import { leaveFor } from "@/shared/client/leave";
import { askToSignInWith } from "@/shared/client/session-end";
import { doNothing } from "@/shared/nothing";

/** Opens the page's wedding in the new session too; a page of anyone else's account starts over. */
async function goOnAs(username: string, signedIn: { username: string }): Promise<void> {
  if (signedIn.username !== username) return leaveFor("/dashboard");
  const wedding = weddingOfPage();
  // No longer theirs? Then the request that goes on says so.
  if (wedding !== null)
    await api(`/api/v1/weddings/${wedding}/open`, { method: "POST", redirectOn401: false }).catch(doNothing);
}

/** Signing in again on the page where the session ended, and letting its requests go on. */
export function useSignInAgain(username: string) {
  const [isAsking, setAsking] = useState(false);
  const waiting = useRef<Array<(signedIn: boolean) => void>>([]);

  const settle = useCallback((signedIn: boolean) => {
    setAsking(false);
    for (const goOn of waiting.current.splice(0)) goOn(signedIn);
  }, []);

  useEffect(
    () =>
      askToSignInWith(() => {
        setAsking(true);
        return new Promise((resolve) => waiting.current.push(resolve));
      }),
    [],
  );

  /** Goes on when they signed in on another tab, with Google say. */
  const lookAgain = useEffectEvent(async () => {
    try {
      await goOnAs(username, await api<{ username: string }>("/api/auth/me", { redirectOn401: false }));
      settle(true);
    } catch {
      // Not yet.
    }
  });

  useEffect(() => {
    if (!isAsking) return;
    const look = () => void lookAgain();
    window.addEventListener("focus", look);
    return () => window.removeEventListener("focus", look);
  }, [isAsking]);

  async function signIn(password: string): Promise<void> {
    const signedIn = await api<{ username: string; must_change_password?: true }>("/api/auth/login", {
      method: "POST",
      body: { username, password },
      redirectOn401: false,
    });
    if (signedIn.must_change_password) await leaveFor("/new-password");
    await goOnAs(username, signedIn);
    settle(true);
  }

  return { isAsking, signIn, stop: () => settle(false) };
}
