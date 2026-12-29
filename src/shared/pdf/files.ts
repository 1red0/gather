/** The files a PDF needs before it can be made, and the one that comes out of it. */
import { handOver, inIphoneApp } from "@/shared/client/installed";
import { shownLettering, shownLook } from "@/shared/appearance/theme";

import type { PdfAssets } from "./pdf";

let fontCache: Promise<PdfAssets> | null = null;

async function font(name: string): Promise<ArrayBuffer> {
  const response = await fetch(`/fonts/${name}`);
  if (!response.ok) throw new Error(`Font ${name} could not be loaded (${response.status})`);
  return response.arrayBuffer();
}

/** The DejaVu fonts from public/fonts, fetched once. */
function loadFonts(): Promise<PdfAssets> {
  fontCache ??= Promise.all([font("DejaVuSans.ttf"), font("DejaVuSans-Bold.ttf")])
    .then(([regular, bold]) => ({ regular, bold }))
    .catch((error: unknown) => {
      fontCache = null;
      throw error;
    });
  return fontCache;
}

/** The fonts, the drawings of the look this browser shows and the script of its titles. */
export async function loadPdfAssets(): Promise<PdfAssets> {
  const { loadPdfArt } = await import("./art/files");
  // Without the drawings (a lost connection, say) a plain PDF is still better than none.
  const [fonts, art] = await Promise.all([
    loadFonts(),
    loadPdfArt(shownLook(), shownLettering()).catch(() => undefined),
  ]);
  return { ...fonts, art };
}

/** Saves PDF bytes through the browser's download, or the share sheet in the iPhone's Home Screen app. */
export async function downloadPdfFile(bytes: Uint8Array, filename: string): Promise<void> {
  if (inIphoneApp()) return handOver(new File([bytes as BlobPart], filename, { type: "application/pdf" }));
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser time to start the download before releasing the file.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
