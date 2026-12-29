import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { expect, it } from "vitest";

import { guideProblems } from "../../scripts/ci/guides";

/** A folder with these files, by path. */
function repository(files: Record<string, string>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "guides-"));
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  return root;
}

it("takes guides that name files that exist, and patterns of names", () => {
  const root = repository({
    "AGENTS.md": "Read [tests](docs/guides/tests.md) and [Google](https://example.com/x).",
    "CLAUDE.md": "`src/features/<name>/ui`, `tests/**/*.test.ts` and `src/app`",
    "docs/guides/tests.md": "See [the start](../../AGENTS.md).",
    "src/app/page.tsx": "",
  });
  expect(guideProblems(root)).toEqual([]);
});

it("finds a file that moved, a broken link and a guide nobody is sent to", () => {
  const root = repository({
    "AGENTS.md": "Read [tests](docs/guides/test.md).",
    "CLAUDE.md": "`src/gone.ts`",
    "docs/guides/tests.md": "",
  });
  expect(guideProblems(root)).toEqual([
    "AGENTS.md names docs/guides/test.md, which doesn't exist.",
    "CLAUDE.md names src/gone.ts, which doesn't exist.",
    "AGENTS.md doesn't link to docs/guides/tests.md.",
  ]);
});
