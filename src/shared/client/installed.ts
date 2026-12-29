import { useSyncExternalStore } from "react";

/**
 * The app installed on a phone or computer: whether this is it, how to get it,
 * and how files leave it on an iPhone.
 */

/** Chrome's and Edge's offer to install the page; not in TypeScript's types. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<unknown>;
}

const iosNavigator = () => navigator as Navigator & { standalone?: boolean };

/** Opened from its own icon, without the browser's bars. */
export const isInstalledApp = (): boolean =>
  window.matchMedia("(display-mode: standalone)").matches || iosNavigator().standalone === true;

/** An iPhone or iPad; an iPad says it is a Mac, but no Mac has a touch screen. */
const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);

/**
 * On the Home Screen of an iPhone or iPad. A download or a file opened there
 * takes the whole screen with no way back to the app (WebKit bugs 236943 and
 * 290847), so files go through the share sheet: see handOver().
 */
export const inIphoneApp = (): boolean =>
  typeof window !== "undefined" && isIos() && iosNavigator().standalone === true;

// ---- Installing -------------------------------------------------------------

let offer: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function setOffer(next: InstallPromptEvent | null) {
  offer = next;
  listeners.forEach((listener) => listener());
}

// The browser offers once, soon after the page loads: listen from the start.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    // Settings has the button; no banner over the page.
    event.preventDefault();
    setOffer(event as InstallPromptEvent);
  });
  window.addEventListener("appinstalled", () => setOffer(null));
}

function onOffer(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** With a button, the iPhone's steps, or the browser's menu. */
export type WayToInstall = "button" | "iphone" | "menu";

/** How this browser installs the app; null in the installed app. */
export function wayToInstall(): WayToInstall | null {
  if (isInstalledApp()) return null;
  if (offer) return "button";
  return isIos() ? "iphone" : "menu";
}

/** The same for a screen; null too until the page's script runs. */
export const useWayToInstall = (): WayToInstall | null => useSyncExternalStore(onOffer, wayToInstall, () => null);

export async function askToInstall(): Promise<void> {
  const current = offer;
  // It can be used only once; the browser makes a new one if they say no.
  setOffer(null);
  await current?.prompt();
}

// ---- Files on an iPhone -----------------------------------------------------

const READY_EVENT = "gather:file-ready";

/** Opens the share sheet, from which a file can be seen, saved or sent. False when the phone wants a new tap first. */
export async function shareFile(file: File): Promise<boolean> {
  try {
    await navigator.share({ files: [file] });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "NotAllowedError") return false;
    // They closed the sheet.
    if (name !== "AbortError") throw error;
  }
  return true;
}

/** Gives a file to the person: at once, or, when making it took too long after their tap, through a button (InstalledApp). */
export async function handOver(file: File): Promise<void> {
  if (!(await shareFile(file))) window.dispatchEvent(new CustomEvent(READY_EVENT, { detail: file }));
}

export function onFileReady(listener: (file: File) => void): () => void {
  const onReady = (event: Event) => listener((event as CustomEvent<File>).detail);
  window.addEventListener(READY_EVENT, onReady);
  return () => window.removeEventListener(READY_EVENT, onReady);
}

/** The name the server gives a file, in either form it uses. */
export function fileNameOf(disposition: string | null): string | null {
  const encoded = /filename\*=UTF-8''([^;]+)/.exec(disposition ?? "")?.[1];
  return encoded ? decodeURIComponent(encoded) : (/filename="([^"]+)"/.exec(disposition ?? "")?.[1] ?? null);
}

/** Fetches a file of the app's API to hand it over. */
export async function fetchFile(address: string): Promise<File> {
  const response = await fetch(address);
  if (!response.ok) throw new Error(`The file could not be fetched: ${response.status}`);
  const blob = await response.blob();
  return new File([blob], fileNameOf(response.headers.get("content-disposition")) ?? "gather", { type: blob.type });
}
