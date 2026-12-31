import { t, tn } from "@/shared/i18n";

import { startGuestDrag } from "../../hooks/useGuestDrop";
import { partyNames, type Party } from "../../model/seating";

function PartyDetails({ party }: { party: Party }) {
  const vegetarian = party.members.filter(({ menu_type }) => menu_type === "vegetarian").length;
  const isPending = party.members.some(({ rsvp_status }) => rsvp_status === "pending");
  return (
    <>
      <span className="party-name">{partyNames(party)}</span>
      <span className="party-meta">
        {party.seats > 1 && <span className="tag">{tn(party.seats, "{n} seat", "{n} seats")}</span>}
        {party.children > 0 && (
          <span className="tag tag-children">{tn(party.children, "{n} child", "{n} children")}</span>
        )}
        {vegetarian > 0 && (
          <span className="tag tag-veg">
            {vegetarian > 1 ? t("{n} vegetarian", { n: vegetarian }) : t("vegetarian")}
          </span>
        )}
        {isPending && <span className="tag tag-pending">{t("awaiting reply")}</span>}
        {party.declined && <span className="tag tag-declined">{t("declined")}</span>}
      </span>
      {party.members.map(
        ({ id, name, diet }) =>
          diet && (
            <span key={id} className="guest-diet">
              {party.members.length > 1 ? `${name}: ${diet}` : diet}
            </span>
          ),
      )}
    </>
  );
}

/** A guest with their plus-one, to drag to a table or tap and then choose one; Shift or Ctrl and a click adds them to who is picked. */
export function PartyChip({
  party,
  selected,
  onSelect,
  readOnly,
}: {
  party: Party;
  selected: boolean;
  onSelect: (party: Party, isAdding: boolean) => void;
  readOnly: boolean;
}) {
  const declined = party.declined ? " is-declined" : "";
  if (readOnly)
    return (
      <div className={`party-chip is-static${declined}`}>
        <PartyDetails party={party} />
      </div>
    );
  return (
    <button
      type="button"
      className={`party-chip${selected ? " is-selected" : ""}${party.locked ? " is-locked" : ""}${declined}`}
      data-party={party.key}
      draggable={!party.locked}
      aria-pressed={selected}
      disabled={party.locked}
      title={
        party.locked
          ? t("The couple and godparents always sit at the wedding party table")
          : t("Drag to a table, or tap and then choose a table")
      }
      onDragStart={(event) => startGuestDrag(event, party.holder.id)}
      onClick={({ ctrlKey, metaKey, shiftKey }) => onSelect(party, ctrlKey || metaKey || shiftKey)}
    >
      <PartyDetails party={party} />
    </button>
  );
}
