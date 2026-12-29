import type { DB } from "@/server/db";
import { DEFAULT_LOOK, type Lettering, type Look, type Material, type Palette } from "@/shared/domain/enums";

import { changeRow, type Executor, findRow } from "./event-row";

/** The wedding's colours: green until the couple picks others. */
export async function getPalette(db: Executor): Promise<Palette> {
  return (await findRow(db))?.palette ?? "green";
}

/** Changes the wedding's colours. */
export async function savePalette(db: DB, palette: Palette): Promise<{ palette: Palette; change_id: number | null }> {
  const change_id = await db
    .transaction()
    .execute((trx) => changeRow(trx, { palette }, `Changed the wedding colours to ${palette}`));
  return { palette, change_id };
}

/** How the app is decorated for this wedding. */
export async function getLook(db: Executor): Promise<Look> {
  return (await findRow(db))?.look ?? DEFAULT_LOOK;
}

/** What a page needs to look like this wedding's from its first paint. */
export async function getAppearance(
  db: Executor,
): Promise<{ palette: Palette; look: Look; lettering: Lettering; material: Material }> {
  const row = await findRow(db);
  return {
    palette: row?.palette ?? "green",
    look: row?.look ?? DEFAULT_LOOK,
    lettering: row?.lettering ?? "simple",
    material: row?.material ?? "smooth",
  };
}

export async function saveLook(db: DB, look: Look): Promise<{ look: Look; change_id: number | null }> {
  const change_id = await db
    .transaction()
    .execute((trx) => changeRow(trx, { look }, `Changed the app's look to ${look}`));
  return { look, change_id };
}

/** What titles are written in, whatever the look. */
export async function getLettering(db: Executor): Promise<Lettering> {
  return (await findRow(db))?.lettering ?? "simple";
}

export async function saveLettering(
  db: DB,
  lettering: Lettering,
): Promise<{ lettering: Lettering; change_id: number | null }> {
  const change_id = await db
    .transaction()
    .execute((trx) => changeRow(trx, { lettering }, `Changed the app's lettering to ${lettering}`));
  return { lettering, change_id };
}

/** What pages and cards look made of, whatever the look. */
export async function getMaterial(db: Executor): Promise<Material> {
  return (await findRow(db))?.material ?? "smooth";
}

export async function saveMaterial(
  db: DB,
  material: Material,
): Promise<{ material: Material; change_id: number | null }> {
  const change_id = await db
    .transaction()
    .execute((trx) => changeRow(trx, { material }, `Changed the app's material to ${material}`));
  return { material, change_id };
}
