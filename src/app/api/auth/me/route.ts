import { countEvents } from "@/lib/auth/users";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { respond } from "@/lib/http";

/** The signed-in user, the wedding they have open (null when they are in none) and what they may do in it, or 401. */
export function GET() {
  return respond(
    async () => {
      const { id, username, event, master, email, must_change_password } = await requireUser();
      return {
        id,
        username,
        email,
        role: event?.role ?? "viewer",
        receipts: event?.receipts ?? "none",
        wedding: event && { id: event.id, name: event.name },
        weddings: await countEvents(await getDb(), id, master),
        ...(master && { master }),
        ...(must_change_password && { must_change_password }),
      };
    },
    { public: true },
  );
}
