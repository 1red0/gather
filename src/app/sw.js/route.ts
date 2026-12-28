import { SERVICE_WORKER } from "@/lib/service-worker";

export function GET() {
  return new Response(SERVICE_WORKER, { headers: { "Content-Type": "text/javascript; charset=utf-8" } });
}
