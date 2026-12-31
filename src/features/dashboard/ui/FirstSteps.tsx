"use client";

import { api } from "@/shared/client/api";
import { FIRST_STEPS, type FirstStep, type FirstSteps as Steps } from "@/shared/domain/first-steps";
import { useToastAction } from "@/shared/hooks/useAction";
import { useFreshLoaded } from "@/shared/hooks/useLoaded";
import { useUndoChange } from "@/shared/hooks/useUndo";
import { t } from "@/shared/i18n";
import { PanelHeading } from "@/shared/ui/Panel";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { PlannerLink } from "@/shared/ui/PlannerLink";

const stepTexts = (step: FirstStep): { href: string; title: string; hint: string } =>
  ({
    date: { href: "/event", title: t("The wedding date"), hint: t("Due dates are counted from it.") },
    restaurant: { href: "/venues", title: t("The restaurant"), hint: t("Add the ones you like and compare them.") },
    guests: { href: "/guests", title: t("The guests"), hint: t("A first list is enough. It can change any time.") },
    partner: { href: "/members", title: t("Your partner"), hint: t("Send them a link, so you plan together.") },
    invitation: {
      href: "/invitation",
      title: t("The invitation"),
      hint: t("What guests see when they open their link."),
    },
    tasks: { href: "/tasks", title: t("The to-dos"), hint: t("Start from the usual list, with its dates.") },
  })[step];

function Step({ step, done }: { step: FirstStep; done: boolean }) {
  const { href, title, hint } = stepTexts(step);
  return (
    <li className={done ? "is-done" : undefined}>
      <PlannerLink href={href}>
        <span className="first-step-mark" aria-hidden="true">
          {done && "✓"}
        </span>
        <span>
          <strong>{title}</strong>
          <small>{done ? t("Done") : hint}</small>
        </span>
      </PlannerLink>
    </li>
  );
}

/** What to begin a new wedding with. It ticks itself off, and goes once everything is done or the couple hides it. */
export function FirstSteps() {
  const { canEdit, isAdmin } = usePlanner();
  const { data, reload } = useFreshLoaded<Steps>(canEdit ? "/api/v1/first-steps" : null);
  const { busy, run } = useToastAction();
  const sayUndo = useUndoChange(reload);
  // Only admins let others in.
  const steps = FIRST_STEPS.filter((step) => step !== "partner" || isAdmin);
  async function hide() {
    const { change_id } = await api<{ change_id: number | null }>("/api/v1/first-steps", {
      method: "PUT",
      body: { hidden: true },
    });
    reload();
    sayUndo(t("The first steps are hidden."), change_id);
  }
  if (!data || data.hidden || steps.every((step) => data.done.includes(step))) return null;
  return (
    <section className="insight-panel" aria-label={t("First steps")}>
      <PanelHeading
        eyebrow={t("WHERE TO BEGIN")}
        icon="tasks"
        title={t("First steps")}
        aside={
          <button className="link-button" type="button" disabled={busy} onClick={() => run(hide)}>
            {t("Hide")}
          </button>
        }
      />
      <ol className="first-steps">
        {steps.map((step) => (
          <Step key={step} step={step} done={data.done.includes(step)} />
        ))}
      </ol>
    </section>
  );
}
