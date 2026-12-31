"use client";

import { api } from "@/shared/client/api";
import type { Member, MemberChange, MemberPassword } from "@/shared/domain/members";
import { useToastAction } from "@/shared/hooks/useAction";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { useOnReturn } from "@/shared/hooks/useOnReturn";
import { useUndoToast } from "@/shared/hooks/useUndo";
import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { useToast } from "@/shared/ui/Toast";

const PATH = "/api/v1/members";

const byName = (left: Member, right: Member) => left.username.localeCompare(right.username);

/** The open wedding's members, and what an admin can do about them. */
export function useMembers() {
  const showToast = useToast();
  const sayUndo = useUndoToast();
  const { isAdmin, username, reloadAccount } = usePlanner();
  const { data: members, setData: setMembers, error, reload } = useLoaded<Member[]>(isAdmin ? PATH : null);
  useOnReturn(reload);
  const { busy, run } = useToastAction();

  const put = (saved: Member) =>
    setMembers((current) => [...(current ?? []).filter((other) => other.id !== saved.id), saved].sort(byName));

  async function change({ id }: Member, permissions: MemberChange) {
    const saved = await api<Member>(`${PATH}/${id}`, { method: "PATCH", body: permissions });
    put(saved);
    // Your own permissions show or hide files and amounts on the other pages.
    if (saved.username === username) reloadAccount();
  }

  return {
    members,
    error,
    reload,
    busy,
    put,
    /** Saves what a member may do, with Undo. */
    allow: (member: Member, permissions: MemberChange) =>
      run(async () => {
        await change(member, permissions);
        const { receipts, budget } = member;
        const before: MemberChange = { receipts, budget, ...(permissions.role && { role: member.role }) };
        sayUndo(t("Permissions of {name} changed.", { name: member.username }), () => change(member, before));
      }),
    newPassword: async ({ id }: Member) => {
      const made = await api<MemberPassword>(`${PATH}/${id}/password`, { method: "POST" });
      put(made.member);
      return made;
    },
    handOver: async ({ id, username: name }: Member) => {
      setMembers(await api<Member[]>(`${PATH}/${id}/owner`, { method: "POST" }));
      showToast(t("{name} is now the wedding's owner.", { name }));
    },
    remove: async ({ id, username: name }: Member) => {
      await api(`${PATH}/${id}`, { method: "DELETE" });
      setMembers((current) => (current ?? []).filter((other) => other.id !== id));
      showToast(t("{name} was removed.", { name }));
    },
  };
}
