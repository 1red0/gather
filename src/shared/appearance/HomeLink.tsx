import type { ReactNode } from "react";

import { BrandName } from "@/shared/ui/BrandName";

import { useLanguage } from "./Language";

/** Goes to the public home page, in the language this page is in. */
export function HomeLink({ className, children }: { className?: string; children: ReactNode }) {
  const { lang } = useLanguage();
  return (
    <a className={className} href={lang === "ro" ? "/" : "/en"}>
      {children}
    </a>
  );
}

/** The app's name at the top of a card, as the way to the home page. */
export const HomeBrand = () => (
  <HomeLink className="brand login-brand">
    <BrandName />
  </HomeLink>
);
