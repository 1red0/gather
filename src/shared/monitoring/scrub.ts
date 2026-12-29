import { routePattern } from "@/shared/domain/route-pattern";

const MAX_MESSAGE = 500;
const MAX_FRAMES = 15;

/** Quoted words that name code, not something a person typed: `column "seats"`, `reading 'id'`. */
const NAMES_CODE = /\b(column|relation|table|constraint|index|function|type|property|reading|setting)\s+\(?$/;

/** An address without its host, and without what identifies someone. */
function scrubUrl(url: string): string {
  const [, path = "/", position = ""] = /^[a-z]+:\/\/[^/]*(\/.*?)?((?::\d+){0,2})$/i.exec(url) ?? [];
  return (path.startsWith("/_next/") ? path.replace(/[?#].*/, "") : routePattern(path)) + position;
}

const scrubUrls = (text: string) => text.replace(/\bhttps?:\/\/[^\s)"'<>]+/g, scrubUrl);

/**
 * An error's message without what may be personal: quoted values, addresses,
 * emails, phone numbers and tokens. Databases and parsers quote what they were
 * given, which can be a guest's name.
 */
export function scrubMessage(message: string): string {
  return scrubUrls(message)
    .replace(
      /(?<!\w)(["'])([\s\S]*?)\1(?!\w)/g,
      (quoted, quote: string, ...[, at, all]: [inside: string, at: number, all: string]) =>
        NAMES_CODE.test(all.slice(0, at)) ? quoted : `${quote}…${quote}`,
    )
    .replace(/\S+/g, (word) => (word.includes("@") ? "<email>" : word))
    .replace(/\+?\d[\d .-]{6,}\d/g, "<number>")
    .replace(/[\w-]{24,}/g, "<token>")
    .slice(0, MAX_MESSAGE);
}

/** Where an error happened: its stack without the message at the top, which may be personal. */
export function scrubStack(stack: string): string {
  return stack
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /:\d+:\d+\)?$/.test(line))
    .slice(0, MAX_FRAMES)
    .map((line) => scrubUrls(line).slice(0, 300))
    .join("\n");
}
