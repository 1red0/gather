import { convert, currencyOf } from "@/features/expenses/model/item-money";
import { formatAmount } from "@/shared/client/money";
import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";

import type { RecordForm } from "../../hooks/useRecordForm";
import { convertedAmounts, firstAmount } from "../../model/editor/currency-change";

/** After another currency is picked: that the numbers stayed, and a button that converts them. */
export function CurrencyChange({ subject, form, change }: RecordForm) {
  const { exchangeRate } = usePlanner();
  const { fields } = subject.config;
  const amount = firstAmount(fields, form);
  const { typedIn } = form;
  if (!typedIn || amount === null) return null;
  const currency = currencyOf(form.values);
  const before = formatAmount(amount, typedIn);
  return (
    <div className="inline-notice is-quiet currency-change" role="status">
      <p>
        {t("The numbers stayed the same: {before} is now {after}.", { before, after: formatAmount(amount, currency) })}{" "}
        {exchangeRate &&
          t("At today's rate, {before} makes {converted}.", {
            before,
            converted: formatAmount(convert(amount, typedIn, currency, exchangeRate.rate), currency),
          })}
      </p>
      {exchangeRate && (
        <button
          className="button button-secondary"
          type="button"
          onClick={(event) => {
            // The button goes away with the question.
            const select = event.currentTarget.form?.elements.namedItem("currency");
            if (select instanceof HTMLElement) select.focus();
            change(convertedAmounts(fields, form, exchangeRate.rate));
          }}
        >
          {t("Convert the amounts")}
        </button>
      )}
    </div>
  );
}
