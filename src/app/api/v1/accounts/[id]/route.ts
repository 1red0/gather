import { emailSchema } from "@/lib/auth/users";
import { getDb } from "@/lib/db";
import { accountUpdateSchema } from "@/lib/domain/schemas";
import { parseId, readJson, respond, type RouteParams } from "@/lib/http";
import { changeAccountEmail, changeWeddingLimit, deleteAccount, setBlocked } from "@/lib/services/accounts";

/** Changes an account's email or how many weddings it may own, or blocks or unblocks it. */
export function PATCH(request: Request, { params }: RouteParams<"id">) {
  return respond(
    async () => {
      const change = await readJson(request, accountUpdateSchema);
      const id = parseId((await params).id);
      if ("wedding_limit" in change) return changeWeddingLimit(await getDb(), id, change.wedding_limit);
      if ("blocked" in change) return setBlocked(await getDb(), id, change.blocked);
      const { email } = change;
      return changeAccountEmail(await getDb(), id, email === null ? null : emailSchema.parse(email));
    },
    { anyWedding: true },
  );
}

export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => deleteAccount(await getDb(), parseId((await params).id)), { anyWedding: true });
}
