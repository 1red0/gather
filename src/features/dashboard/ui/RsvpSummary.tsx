"use client";

import type { ExpenseReport } from "@/features/expenses/model/expense-report";
import { describePeople, menuCounts, type PeopleCount } from "@/features/seating/model/seating";
import { YesShare } from "@/shared/appearance/Look";
import type { RsvpStatus } from "@/shared/domain/enums";
import type { Guest } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { MenuIcon } from "@/shared/ui/MenuIcon";
import { PanelHeading } from "@/shared/ui/Panel";
import { PlannerLink } from "@/shared/ui/PlannerLink";

import type { GuestTotals } from "../model/guest-totals";
import { MixRow } from "./MixRow";

/** An answer and how many gave it; leads to those guests. */
function AnswerRow({
  icon,
  label,
  people,
  answer,
}: {
  icon: string;
  label: string;
  people: PeopleCount;
  answer: RsvpStatus;
}) {
  return (
    <MixRow value={people.total} href={`/guests?rsvp_status=${answer}`}>
      <NavIcon name={icon} />
      {label}
      {people.children > 0 && <small className="cell-muted"> · {describePeople(people)}</small>}
    </MixRow>
  );
}

function TeamMenusRow({ teamMenus }: { teamMenus: ExpenseReport["teamMenus"] }) {
  if (!teamMenus.total) return null;
  return (
    <MixRow value={teamMenus.total}>
      <NavIcon name="tableware" />
      {t("Vendor team menus")}
      <small className="cell-muted team-menus">
        <span className="menu-with-icon">
          <MenuIcon kind="standard" />
          {t("{n} standard", { n: teamMenus.standard })}
        </span>
        <span className="menu-with-icon">
          <MenuIcon kind="vegetarian" />
          {t("{n} vegetarian", { n: teamMenus.vegetarian })}
        </span>
      </small>
    </MixRow>
  );
}

/** The menus for everyone who confirmed, their children's and the vendors' teams included. */
function ConfirmedMenus({ guests, teamMenus }: { guests: Guest[]; teamMenus: ExpenseReport["teamMenus"] }) {
  const menus = menuCounts(guests);
  return (
    <div className="mix-list">
      <MixRow value={menus.standard}>
        <MenuIcon kind="standard" />
        {t("Standard menu")}
      </MixRow>
      <MixRow value={menus.vegetarian}>
        <MenuIcon kind="vegetarian" />
        {t("Vegetarian menu")}
      </MixRow>
      <MixRow value={menus.child}>
        <MenuIcon kind="standard" />
        {t("Children's standard menu")}
      </MixRow>
      <MixRow value={menus.childVegetarian}>
        <MenuIcon kind="vegetarian" />
        {t("Children's vegetarian menu")}
      </MixRow>
      <TeamMenusRow teamMenus={teamMenus} />
    </div>
  );
}

/** Who answered what, and the menus that makes. */
export function RsvpSummary({ totals, teamMenus }: { totals: GuestTotals; teamMenus: ExpenseReport["teamMenus"] }) {
  const { everyone, coming, notComing, notReplied, confirmed } = totals;
  return (
    <section className="insight-panel">
      <PanelHeading
        eyebrow={t("WHO IS COMING")}
        icon="invitations"
        title={t("RSVP summary")}
        aside={<PlannerLink href="/guests">{t("View guests")}</PlannerLink>}
      />
      <YesShare percent={everyone.total ? (coming.total / everyone.total) * 100 : 0} />
      <div className="mix-list">
        <AnswerRow icon="check" label={t("Coming")} people={coming} answer="yes" />
        <AnswerRow icon="close" label={t("Not coming")} people={notComing} answer="no" />
        <AnswerRow icon="clock" label={t("Awaiting reply")} people={notReplied} answer="pending" />
      </div>
      <p className="menu-counts-label">{t("Confirmed menu counts")}</p>
      <ConfirmedMenus guests={confirmed} teamMenus={teamMenus} />
    </section>
  );
}
