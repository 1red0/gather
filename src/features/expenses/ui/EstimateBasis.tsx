import { t, tn } from "@/shared/i18n";
import { FoldingPanel } from "@/shared/ui/FoldingPanel";

import { billedGuests } from "../model/billed-guests";
import type { ExpenseReport } from "../model/expense-report";

/** Who and what the restaurant's cost was worked out for, in words. */
function CalculationNote({ report }: { report: ExpenseReport }) {
  const { childrenCount, teamMenus } = report;
  return (
    <p>
      {t("Known costs and money already paid; no unpriced items.")} {billedGuests(report)}
      {childrenCount > 0 &&
        ` ${tn(childrenCount, "{n} child comes with them and is counted at the menu their parents chose (no drinks).", "{n} children come with them and are counted at the menus their parents chose (no drinks).")}`}
      {teamMenus.total > 0 &&
        ` ${tn(teamMenus.total, "The restaurant also serves {n} menu to the vendors' teams (entertainment, photo + video).", "The restaurant also serves {n} menus to the vendors' teams (entertainment, photo + video).")}`}
    </p>
  );
}

/** How the budget page works out its figures, in words. */
export function EstimateBasis({ report }: { report: ExpenseReport }) {
  return (
    <FoldingPanel
      className="expense-assumptions"
      eyebrow={t("HOW IT IS CALCULATED")}
      icon="calculator"
      title={t("Estimate basis")}
    >
      <CalculationNote report={report} />
      <p>
        {t(
          "Prices are in each item's own currency, and those in EUR are added at today's rate, or at the rate of the day chosen for the item. Attire, entertainment, photo/video and other expenses use each record's listed price. Decor multiplies unit price by quantity; missing quantity is treated as one.",
        )}
      </p>
      <p>
        {t(
          "The budget so far counts the guests who said yes. The estimated value also counts those who haven't answered, with their children and menus, and is the one compared with the total budget. Guests who said no are left out of both.",
        )}
      </p>
      <p>
        {t(
          "The restaurant's menu rates multiply the guests counted for each menu, and its drinks rate multiplies the adults. Estimated average consumption is a planning guess; fixed open-bar pricing uses the contracted rate. Once the final drinks price is entered, it replaces the estimate. The church and City Hall add their fees.",
        )}
      </p>
      <p>
        {t(
          "Team menus entered on entertainment and photo + video vendors are added to the restaurant's bill, at its vendor team menu price or, when that is empty, its standard and vegetarian rates.",
        )}
      </p>
      <p>{t("Guests and tables have no direct expense fields. Their counts affect the restaurant estimate only.")}</p>
      <p>
        {t(
          "A payment counts at the BNR rate of the day it was made. Costs and what is left to pay are shown at today's rate, which is above, or at the rates chosen for the item.",
        )}
      </p>
    </FoldingPanel>
  );
}
