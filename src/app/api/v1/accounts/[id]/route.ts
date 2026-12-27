import { z } from "zod";

import { emailSchema } from "@/lib/auth/users";
import { getDb } from "@/lib/db";
import { parseId, readJson, respond, type RouteParams } from "@/lib/http";
import { changeAccountEmail, deleteAccount } from "@/lib/services/accounts";

/** Changes an account's email; null removes it. */
export function PATCH(request: Request, { params }: RouteParams<"id">) {
  return respond(
    async () => {
      const { email } = await readJson(request, z.strictObject({ email: z.string().max(1024).nullable() }));
      return changeAccountEmail(await getDb(), parseId((await params).id), email === null ? null : emailSchema.parse(email));
    },
    { anyWedding: true },
  );
}

export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => deleteAccount(await getDb(), parseId((await params).id)), { anyWedding: true });
}
