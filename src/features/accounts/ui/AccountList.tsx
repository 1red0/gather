"use client";

import { useState } from "react";

import { matchesSearch } from "@/features/guests/model/guest-search";
import type { Account } from "@/shared/domain/accounts";
import { t, tn } from "@/shared/i18n";
import { SearchBox } from "@/shared/ui/SearchBox";

import { AccountItem } from "./AccountItem";
import type { AccountQuestion } from "./AccountQuestions";

const searchedText = ({ username, email, weddings }: Account) =>
  [username, email ?? "", ...weddings.map((wedding) => wedding.name)].join(" ");

/** The accounts, with a search by name, email or wedding. */
export function AccountList({
  accounts,
  usualLimit,
  onAsk,
  onUnblock,
}: {
  accounts: Account[];
  usualLimit: number;
  onAsk: (about: AccountQuestion, account: Account) => void;
  onUnblock: (account: Account) => void;
}) {
  const [search, setSearch] = useState("");
  const shown = accounts.filter((account) => matchesSearch(searchedText(account), search));
  return (
    <>
      <div className="toolbar accounts-toolbar">
        <SearchBox
          label={t("Search accounts")}
          placeholder={t("Username, email or wedding")}
          value={search}
          onChange={setSearch}
        />
        <span className="accounts-count" role="status">
          {shown.length ? tn(shown.length, "{n} account", "{n} accounts") : t("No account matches the search.")}
        </span>
      </div>
      {shown.length > 0 && (
        <ul className="account-list list-frame">
          {shown.map((account) => (
            <AccountItem
              key={account.id}
              account={account}
              usualLimit={usualLimit}
              onAsk={(about) => onAsk(about, account)}
              onUnblock={() => onUnblock(account)}
            />
          ))}
        </ul>
      )}
    </>
  );
}
