/** How a CSV file is sent; what is in one is written by src/shared/domain/csv.ts. */

/** Anything but plain letters is given twice: as every program reads it, and whole. */
const attachment = (filename: string): string =>
  `attachment; filename="${filename.replace(/[^\w.-]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(filename)}`;

export function csvResponse(filename: string, csv: string): Response {
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": attachment(filename),
      "Cache-Control": "no-store",
    },
  });
}
