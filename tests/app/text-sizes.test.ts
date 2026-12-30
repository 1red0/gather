/** Text follows the size its reader picked in the phone's or browser's settings, which sizes in px ignore. */
import fs from "node:fs";

import { expect, it } from "vitest";

const filesUnder = (dir: string, ending: RegExp) => fs.globSync(`${dir}/**/*`).filter((file) => ending.test(file));

/** Little pictures of the app: their text keeps its place in the drawing. */
const PICTURES = ["src/shared/appearance/plants/look-pictures.css"];

it("every size of text in the style sheets is in rem", () => {
  const found = filesUnder("src", /\.css$/)
    .filter((file) => !PICTURES.includes(file))
    .flatMap((file) =>
      [...fs.readFileSync(file, "utf8").matchAll(/(?<![\w-])font(-size)?:[^;{}]*\d(px|pt)[^;{}]*;/g)]
        .map(([rule]) => `${file}: ${rule}`)
        .filter((rule) => !rule.includes("11pt")),
    );
  expect(found, "divide by 16 and write rem, or use --text-small or --text-tiny").toEqual([]);
});
