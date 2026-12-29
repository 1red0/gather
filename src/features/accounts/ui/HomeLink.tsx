import type { ReactNode } from "react";

import { useLanguage } from "@/shared/appearance/Language";

/** Goes to the public home page, in the language this page is in. */
export function HomeLink({ className, children }: { className?: string; children: ReactNode }) {
  const { lang } = useLanguage();
  return (
    <a className={className} href={lang === "ro" ? "/" : "/en"}>
      {children}
    </a>
  );
}
