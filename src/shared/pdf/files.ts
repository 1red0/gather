/** The files a PDF needs before it can be made, and the one that comes out of it. */
import { reach } from "@/shared/client/connection";
import { saveFile } from "@/shared/client/download";
import { shownLettering, shownLook } from "@/shared/appearance/theme";
import { downloadName } from "@/shared/domain/file-name";
import { currentLang } from "@/shared/i18n";

import { hasCommonLetters, lettersWithoutFont } from "./letters";
import type { PdfAssets } from "./pdf";
import type { AboutWedding } from "./wedding";

type Fonts = Pick<PdfAssets, "regular" | "bold">;

/** The fonts fetched so far, by the ending of their files. */
const fontCache = new Map<string, Promise<Fonts>>();

async function font(name: string): Promise<ArrayBuffer> {
  const response = await reach(`/fonts/${name}`);
  if (!response.ok) throw new Error(`Font ${name} could not be loaded (${response.status})`);
  return response.arrayBuffer();
}

/** The DejaVu fonts from public/fonts, fetched once: the small ones, or the whole ones ("") for other alphabets. */
function loadFonts(ending: "-common" | ""): Promise<Fonts> {
  const cached = fontCache.get(ending);
  if (cached) return cached;
  const fonts = Promise.all([font(`DejaVuSans${ending}.ttf`), font(`DejaVuSans-Bold${ending}.ttf`)])
    .then(([regular, bold]) => ({ regular, bold }))
    .catch((error: unknown) => {
      fontCache.delete(ending);
      throw error;
    });
  fontCache.set(ending, fonts);
  return fonts;
}

/** The fonts for what the PDF says, the drawings of the look this browser shows and the script of its titles. */
export async function loadPdfAssets(input: object): Promise<PdfAssets> {
  const { loadPdfArt } = await import("./art/files");
  // Without the drawings (a lost connection, say) a plain PDF is still better than none.
  const [fonts, art] = await Promise.all([
    loadFonts(hasCommonLetters(JSON.stringify(input)) ? "-common" : ""),
    loadPdfArt(shownLook(), shownLettering()).catch(() => undefined),
  ]);
  return { ...fonts, art };
}

/** Makes a PDF in the browser and saves it: `what` it is, in the reader's language, starts its file's name. */
export async function downloadPdf<Input extends AboutWedding>(
  what: string,
  input: Input,
  build: (input: Input, assets: PdfAssets) => Promise<Uint8Array>,
): Promise<void> {
  const bytes = await build(input, await loadPdfAssets(input));
  const name = downloadName(what, { lang: currentLang(), wedding: input.weddingName, date: input.eventDate }, "pdf");
  await saveFile(
    new File([bytes as BlobPart], name, { type: "application/pdf" }),
    lettersWithoutFont(JSON.stringify(input)),
  );
}
