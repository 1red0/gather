import { HttpError, readJson, respondWith } from "@/server/http";
import { browserReportSchema, passOnReport } from "@/shared/monitoring/browser-reports";

/** Public: pages report visits, loading times and errors here (components/Monitoring.tsx), signed in or not. */
export function POST(request: Request) {
  return respondWith(
    async () => {
      if ((request.headers.get("sec-fetch-site") ?? "same-origin") !== "same-origin")
        throw new HttpError(403, "Only the app's own pages report here");
      passOnReport(request, await readJson(request, browserReportSchema));
      return new Response(null, { status: 204 });
    },
    { public: true, unwatched: true },
  );
}
