// @vitest-environment happy-dom
/** The example file is handed over by name, and a phone is told where it went. */
import { afterEach, expect, it, vi } from "vitest";

import { downloadExample } from "@/features/guests/model/import/example-file";
import { onFileSaved, type SavedFile } from "@/shared/client/download";
import { aboutSaved } from "@/shared/client/saved-file";

const onDevice = (isPhone: boolean) =>
  vi.stubGlobal("matchMedia", () => ({ matches: isPhone, addEventListener: vi.fn() }));

afterEach(() => vi.unstubAllGlobals());

it("is saved under its own name, which is said", async () => {
  const saved: SavedFile[] = [];
  onDevice(false);
  const stop = onFileSaved((file) => saved.push(file));
  await downloadExample();
  stop();
  expect(saved).toHaveLength(1);
  const file = saved[0]?.file ?? new File([], "");
  expect(file.name).toBe("exemplu-lista-invitati.csv");
  expect(aboutSaved(file)).toEqual({ said: "S-a descărcat: exemplu-lista-invitati.csv.", canShare: false });
  onDevice(true);
  expect(aboutSaved(file).said).toContain("pe telefon");
});
