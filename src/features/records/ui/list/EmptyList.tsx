import { EmptyArt } from "@/shared/appearance/Look";
import { t } from "@/shared/i18n";

import type { ResourcePhrases } from "../../model/resource-config";

/** A list that has nothing in it yet. */
export const NothingYet = ({ phrases }: { phrases: ResourcePhrases }) => (
  <div className="empty-state">
    <EmptyArt
      plain={
        <span className="empty-mark" aria-hidden="true">
          +
        </span>
      }
    />
    <h2>{phrases.empty}</h2>
    <p>{phrases.emptyHint}</p>
  </div>
);

/** A search or filter that leaves nothing; `onClear` takes them off. */
export const NothingFound = ({ onClear }: { onClear?: (() => void) | undefined }) => (
  <div className="empty-state">
    <span className="empty-mark" aria-hidden="true">
      <span className="search-icon" />
    </span>
    <h2>{t("No matches found")}</h2>
    <p>{t("Try another search or clear the filters.")}</p>
    {onClear && (
      <button className="button button-secondary" type="button" onClick={onClear}>
        {t("Show everything")}
      </button>
    )}
  </div>
);
