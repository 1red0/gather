"use client";

import { useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

import { onThemeChoice, shownLook } from "./theme";
import type { Look } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";

import { CornerLeaves, EmptyLeaves, MenuLeaves, NumberLeaf, PageLeaves } from "./HeartLeaves";
import { AnswerWreath } from "./AnswerWreath";
import { CardFlowers, CardVine } from "./CardVines";
import { CornerBranch, EmptySprig, MenuVine, NumberSprig, Seedling } from "./PageVines";
import { CornerFlowers, EmptyFlowers, NumberFlower, PageFlowers } from "./LaidFlowers";
import { CostStem, SeatLeaves, SeatStem } from "./GrowingNumbers";

/*
 * The app's decorations by the look the couple picked in Settings. Screens use
 * these and never ask which look it is; plants.css does the rest by data-look.
 */

/** What grows on the pages in each look. */
type Plant = "vine" | "leaves" | "sprouts" | "flowers";
const PLANT: Record<Look, Plant | null> = {
  "vine-numbers": "vine",
  vine: "vine",
  leaves: "leaves",
  numbers: "sprouts",
  "save-the-date": "flowers",
  plain: null,
};

/** The wedding's look; null in the server's HTML, which is the same for every wedding. */
const useLook = () => useSyncExternalStore(onThemeChoice, shownLook, () => null);

/**
 * The decoration of the current look. The server's HTML holds all of them and
 * the stylesheet shows the right one, so none appears late or by mistake.
 */
function Decor(plants: Partial<Record<Plant, ReactNode>>) {
  const look = useLook();
  return (Object.keys(plants) as Plant[])
    .filter((plant) => look === null || plant === PLANT[look])
    .map((plant) => (
      <div key={plant} className={`decor-${plant}`}>
        {plants[plant]}
      </div>
    ));
}

/** Beside the menu and over the top of every page. */
export const MenuDecor = () => <Decor vine={<MenuVine />} leaves={<MenuLeaves />} />;
export const PageDecor = () => <Decor vine={<CornerBranch />} leaves={<PageLeaves />} flowers={<PageFlowers />} />;

/** Around the sign-in card; SignInDecor stands behind it, on the page. */
export const CardDecor = () => <Decor vine={<CardVine />} sprouts={<CardFlowers />} flowers={<CornerFlowers />} />;
export const SignInDecor = () => <Decor leaves={<CornerLeaves />} />;

/** The drawing on an empty page; `plain` stands there in the look without any. */
export function EmptyArt({ plain }: { plain?: ReactNode }) {
  return useLook() === "plain" ? (
    plain
  ) : (
    <Decor vine={<EmptySprig />} leaves={<EmptyLeaves />} sprouts={<Seedling />} flowers={<EmptyFlowers />} />
  );
}

/** The drawing on a number's card, `kind` telling neighbours apart. The other looks have the short coloured line. */
export const NumberArt = ({ kind }: { kind: number }) => (
  <Decor
    leaves={<NumberLeaf kind={kind} />}
    sprouts={<NumberSprig kind={kind} />}
    flowers={<NumberFlower kind={kind} />}
  />
);

/** Whether numbers are drawn as plants, or as bars and dots. */
const useGrowing = () => {
  const look = useLook();
  return look === "numbers" || look === "vine-numbers";
};

const Bar = ({ className, percent }: { className: string; percent: number }) => (
  <div className={className}>
    <span style={{ "--bar-width": `${percent}%` } as CSSProperties} />
  </div>
);

/** How full a table is. */
export function TableFill({ capacity, taken }: { capacity: number; taken: number }) {
  return useGrowing() ? (
    <SeatStem capacity={capacity} taken={taken} />
  ) : (
    <Bar className="seat-track" percent={capacity ? Math.min(100, (taken / capacity) * 100) : 0} />
  );
}

function seatClass(index: number, capacity: number, taken: number): string | undefined {
  if (index >= taken) return undefined;
  return index >= capacity ? "is-over" : "is-taken";
}

/** Each seat of a table, on the seating cards. */
export function TableSeats({ capacity, taken }: { capacity: number; taken: number }) {
  if (useGrowing()) return <SeatLeaves capacity={capacity} taken={taken} />;
  return (
    <div className="seat-dots" aria-hidden="true">
      {Array.from({ length: Math.max(capacity, taken) }, (_, index) => (
        <span key={index} className={seatClass(index, capacity, taken)} />
      ))}
    </div>
  );
}

/** A cost beside the others: `percent` of the largest. */
export function CostShare({ percent, kind }: { percent: number; kind: number }) {
  return useGrowing() ? <CostStem percent={percent} kind={kind} /> : <Bar className="cost-track" percent={percent} />;
}

/** The share of guests who said yes. */
export function YesShare({ percent }: { percent: number }) {
  if (useGrowing()) return <AnswerWreath percent={percent} label={t("said yes")} />;
  return (
    <>
      <div className="mix-summary">
        <span>{t("Yes responses")}</span>
        <strong>{Math.round(percent)}%</strong>
      </div>
      <Bar className="mix-track" percent={percent} />
    </>
  );
}
