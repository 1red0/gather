import { requireUser } from "@/lib/auth/session";
import { respond } from "@/lib/http";

/** The signed-in user, or 401. */
export function GET() {
  return respond(() => requireUser(), { public: true });
}
