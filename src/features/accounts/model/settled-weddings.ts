import type { OwnAccount, SettledWeddings } from "@/shared/domain/own-account";

type OwnWedding = OwnAccount["weddings"][number];

/** For one wedding: the member it is left to, or that it is deleted, with its name as typed. Neither is still to choose. */
export type SettleChoice = { to: number } | { typed: string } | null;

/** What is chosen at first: another admin has it, and one with nobody to leave it to goes. The rest is for the person to say. */
export function usualChoice({ members }: OwnWedding): SettleChoice {
  const heirs = members.filter(({ can_take }) => can_take);
  if (!heirs.length) return { typed: "" };
  const admin = heirs.find(({ role }) => role === "admin");
  return admin ? { to: admin.id } : null;
}

/** The choices as the server takes them; null while one is missing, or a name isn't typed right. */
export function settle(choices: Array<{ wedding: OwnWedding; choice: SettleChoice }>): SettledWeddings | null {
  const settled: SettledWeddings = { leave_weddings: [], delete_weddings: [] };
  for (const { wedding, choice } of choices) {
    if (!choice) return null;
    if ("to" in choice) settled.leave_weddings.push({ id: wedding.id, user_id: choice.to });
    else if (!wedding.members.length) settled.delete_weddings.push({ id: wedding.id });
    else if (choice.typed.trim() === wedding.name)
      settled.delete_weddings.push({ id: wedding.id, name: choice.typed.trim() });
    else return null;
  }
  return settled;
}
