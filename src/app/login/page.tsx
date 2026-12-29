import { LoginForm } from "@/features/accounts/ui/LoginForm";
import { googleEnabled } from "@/server/auth/google";
import { searchablePage } from "@/shared/site";

export const metadata = searchablePage("/login", {
  title: "Autentificare | Gather, planificator de nuntă",
  description:
    "Planifică-ți nunta într-un singur loc: invitați și răspunsuri online, așezarea la mese, furnizori, buget în lei sau euro și lucrurile de făcut.",
});

export default function LoginPage() {
  return <LoginForm google={googleEnabled()} />;
}
