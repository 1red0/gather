import { requireUser } from "@/lib/auth/session";
import { respond } from "@/lib/http";

/** The signed-in user and what they may do in the open wedding, or 401. */
export function GET() {
  return respond(
    async () => {
      const { id, username, role, receipts, must_change_password } = await requireUser();
      return { id, username, role, receipts, ...(must_change_password && { must_change_password }) };
    },
    { public: true },
  );
}
