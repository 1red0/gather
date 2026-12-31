/** The budget's totals, two boxes to a row: the chosen currency large, the other beside it. */
import { t, tn } from "@/shared/i18n";
import { decorateNumber } from "@/shared/pdf/art/decorate";
import { BOX } from "@/shared/pdf/blocks";
import { COLORS } from "@/shared/pdf/colors";
import { softBox, text } from "@/shared/pdf/draw";
import { CONTENT_WIDTH, MARGIN } from "@/shared/pdf/page";
import { ensure, type Pdf } from "@/shared/pdf/pdf";
import { clean, wrapText } from "@/shared/pdf/words";
import { itemAt } from "@/shared/item-at";

import { estimateText, soFarText } from "../model/guests-counted";
import {
  bothAmounts,
  inBoth,
  mainAmount,
  money,
  otherAmount,
  type ExpensesPdfInput,
  type Money,
  type Printed,
} from "./figures";

interface Total {
  label: string;
  amount: Money;
  note: string;
}

/** "200 RON (40 EUR) left in the budget", for a wedding that has one. */
function budgetTotal(input: ExpensesPdfInput): Total[] {
  const { budget, inOther } = input;
  if (!budget) return [];
  /** What is over, or else what is left. */
  const difference = (of: typeof budget | null) => (of ? of.over || of.left : 0);
  const amount = bothAmounts(money(difference(budget), difference(inOther.budget)), input);
  return [
    {
      label: t("Total budget"),
      amount: inBoth(input, (figures) => figures.budget?.limit ?? 0),
      note: t(budget.over > 0 ? "Over budget by {amount}" : "{amount} left in the budget", { amount }),
    },
  ];
}

function perGuest(input: ExpensesPdfInput): string {
  const { costPerGuest } = input.gifts;
  if (costPerGuest == null) return t("No confirmed guests yet");
  const amount = bothAmounts(money(costPerGuest, input.inOther.gifts.costPerGuest ?? 0), input);
  return t("{amount} per confirmed guest", { amount });
}

const totalsOf = (input: ExpensesPdfInput): Total[] => [
  {
    label: t("Budget so far"),
    amount: inBoth(input, ({ report }) => report.total),
    note: soFarText(input.report),
  },
  {
    label: t("Estimated value"),
    amount: inBoth(input, ({ estimate }) => estimate.total),
    note: estimateText(input.estimate, input.report),
  },
  ...budgetTotal(input),
  {
    label: t("Paid so far"),
    amount: inBoth(input, ({ payments }) => payments.totalPaid),
    note: t("Deposits and payments entered on vendors"),
  },
  {
    label: t("Still to pay"),
    amount: inBoth(input, ({ payments }) => payments.totalRemaining),
    note: t("Priced items only"),
  },
  {
    label: t("Gifts received"),
    amount: inBoth(input, ({ gifts }) => gifts.total),
    note: tn(input.gifts.givers, "{n} guest with a gift recorded", "{n} guests with a gift recorded"),
  },
  {
    label: t("Gifts minus costs"),
    amount: inBoth(input, ({ gifts }) => gifts.balance),
    note: perGuest(input),
  },
];

const { gap: GAP, height: HEIGHT, pad: PAD } = BOX;
const PER_ROW = 2;
const WIDTH = (CONTENT_WIDTH - GAP) / PER_ROW;

/** `turn` is which one of them it is, from 0. */
function drawTotal(pdf: Pdf, { label, amount, note }: Total, printed: Printed, turn: number): void {
  const x = MARGIN + (turn % PER_ROW) * (WIDTH + GAP);
  const left = x + PAD;
  const top = pdf.y;
  softBox(pdf, { x, top, width: WIDTH, height: HEIGHT });
  text(pdf, clean(label), left, { size: 8, color: COLORS.muted, top: top - 7 });
  const main = mainAmount(amount, printed);
  const other = `≈ ${otherAmount(amount, printed)}`;
  const natural = pdf.bold.widthOfTextAtSize(main, 14) + 8 + pdf.regular.widthOfTextAtSize(other, 9.5);
  // Very long amounts are printed smaller, so both stay in the box.
  const scale = Math.min(1, (WIDTH - PAD * 2) / natural);
  const otherLeft = pdf.bold.widthOfTextAtSize(main, 14 * scale) + 8 * scale;
  text(pdf, main, left, { size: 14 * scale, font: pdf.bold, top: top - 18 });
  const under = itemAt(wrapText(note, pdf.regular, 7, WIDTH - PAD * 2), 0);
  // A drawing leaves the whole note clear, not only the amount.
  const used = Math.max(
    otherLeft + pdf.regular.widthOfTextAtSize(other, 9.5 * scale),
    pdf.regular.widthOfTextAtSize(under, 7),
  );
  decorateNumber(pdf, { turn, right: x + WIDTH, width: WIDTH, used });
  // The other currency sits on the same baseline.
  text(pdf, other, left + otherLeft, { size: 9.5 * scale, color: COLORS.clay, top: top - 22.5 });
  text(pdf, under, left, { size: 7, color: COLORS.muted, top: top - 37 });
}

export function drawTotals(pdf: Pdf, input: ExpensesPdfInput): void {
  const totals = totalsOf(input);
  for (let first = 0; first < totals.length; first += PER_ROW) {
    ensure(pdf, HEIGHT + GAP);
    totals.slice(first, first + PER_ROW).forEach((total, index) => drawTotal(pdf, total, input, first + index));
    pdf.y -= HEIGHT + GAP;
  }
}
