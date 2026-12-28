/**
 * The summary of an undo. Undoing an undo brings the change back, so it reads
 * "Redid: …", and undoing that reads "Undid: …" again, instead of stacking
 * "Undid: Undid: …" prefixes.
 */
export function undoSummary(summary: string): string {
  if (summary.startsWith("Undid: ")) return `Redid: ${summary.slice(7)}`;
  if (summary.startsWith("Redid: ")) return `Undid: ${summary.slice(7)}`;
  return `Undid: ${summary}`;
}
