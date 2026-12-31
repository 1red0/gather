import { t } from "@/shared/i18n";

import { aboveNames, besideName, inColumns } from "../../model/import/examples";

/** How to write what the example in the empty field doesn't show; it stays in sight while they type. */
export const ImportExamples = () => (
  <section className="import-examples" aria-labelledby="import-examples-title">
    <h3 id="import-examples-title">{t("What else you can write")}</h3>
    {[besideName(), aboveNames(), inColumns()].map(({ where, examples }) => (
      <div key={where}>
        <p>{where}</p>
        <dl>
          {examples.map(([about, text]) => (
            <div key={about}>
              <dt>{about}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </div>
    ))}
  </section>
);
