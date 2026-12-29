import { SignUpForm } from "@/features/accounts/ui/SignUpForm";
import { googleEnabled } from "@/server/auth/google";
import { searchablePage } from "@/shared/site";

export const metadata = searchablePage("/sign-up", {
  title: "Cont nou | Gather, planificator de nuntă",
  description:
    "Creează un cont Gather și planifică-ți nunta împreună cu cine vrei: lista de invitați, linkuri RSVP, planul sălii, furnizori și cheltuieli.",
});

export default function SignUpPage() {
  return <SignUpForm google={googleEnabled()} />;
}
