/**
 * The files behind the PDFs' decorations (decorate.ts): the painted leaves,
 * blooms and heart of the invitations, and the script of their titles.
 */
import type { Lettering, Look } from "@/lib/domain/enums";

import bloom10 from "../../../components/invitation-art/bloom-10.webp";
import bloom12 from "../../../components/invitation-art/bloom-12.webp";
import bloom13 from "../../../components/invitation-art/bloom-13.webp";
import bloom4 from "../../../components/invitation-art/bloom-4.webp";
import bloom6 from "../../../components/invitation-art/bloom-6.webp";
import bloom8 from "../../../components/invitation-art/bloom-8.webp";
import bloom9 from "../../../components/invitation-art/bloom-9.webp";
import heart from "../../../components/invitation-art/heart.webp";
import leaf0 from "../../../components/invitation-art/leaf-0.webp";
import leaf1 from "../../../components/invitation-art/leaf-1.webp";
import leaf2 from "../../../components/invitation-art/leaf-2.webp";
import leaf3 from "../../../components/invitation-art/leaf-3.webp";
import leaf4 from "../../../components/invitation-art/leaf-4.webp";
import { PDF_PIECES, type PdfArt, type Piece } from "./pieces";

const FILES: Record<Piece, { src: string }> = {
  "leaf-0": leaf0,
  "leaf-1": leaf1,
  "leaf-2": leaf2,
  "leaf-3": leaf3,
  "leaf-4": leaf4,
  "bloom-heart": heart,
  "bloom-4": bloom4,
  "bloom-6": bloom6,
  "bloom-8": bloom8,
  "bloom-9": bloom9,
  "bloom-10": bloom10,
  "bloom-12": bloom12,
  "bloom-13": bloom13,
};

/** The invitations' Pinyon Script as TrueType: the PDF library can't take the letters it needs out of a WOFF2 file. */
const SCRIPT = "/fonts/PinyonScript.ttf";

async function fetched(address: string): Promise<Response> {
  const response = await fetch(address);
  if (!response.ok) throw new Error(`${address} could not be loaded (${response.status})`);
  return response;
}

/** A PDF can't hold WebP pictures: the browser turns them into PNG. */
async function png(address: string): Promise<Uint8Array> {
  const picture = await createImageBitmap(await (await fetched(address)).blob());
  const canvas = document.createElement("canvas");
  canvas.width = picture.width;
  canvas.height = picture.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser can't draw pictures");
  context.drawImage(picture, 0, 0);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!blob) throw new Error(`${address} could not be drawn`);
  return new Uint8Array(await blob.arrayBuffer());
}

/** What the PDFs need for a look and its lettering, of which they follow only the titles: small letters must stay readable on paper. Nothing for the plain one in simple letters. */
export async function loadPdfArt(look: Look, lettering: Lettering): Promise<PdfArt | undefined> {
  if (look === "plain" && lettering === "simple") return undefined;
  const [pieces, script] = await Promise.all([
    Promise.all(PDF_PIECES[look].map(async (piece) => [piece, await png(FILES[piece].src)] as const)),
    lettering !== "simple" ? fetched(SCRIPT).then((response) => response.arrayBuffer()) : undefined,
  ]);
  return { look, pieces: Object.fromEntries(pieces), script };
}
