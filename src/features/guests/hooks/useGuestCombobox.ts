import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import type { Guest } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import { searchGuests } from "../model/guest-search";

/** Which of the shown guests is highlighted, kept visible in a long list. */
function useHighlight(shown: Guest[], optionId: (guest: Guest) => string) {
  const [active, setActive] = useState(0);
  const activeIndex = Math.min(active, shown.length - 1);
  const highlighted = shown[activeIndex];
  const activeId = highlighted && optionId(highlighted);

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  /** To the next or the one before, round and round. */
  const step = (by: 1 | -1) => {
    if (shown.length) setActive((activeIndex + by + shown.length) % shown.length);
  };
  return { activeIndex, highlighted, activeId, setActive, step };
}

/** What the keys can do in the list. */
interface ListKeys {
  open: boolean;
  /** Whether Enter has something to pick: the marked guest, or the name as somebody new. */
  canPick: boolean;
  down: () => void;
  up: () => void;
  close: () => void;
  pick: () => void;
  first: () => void;
  last: () => void;
}

/** What a key does now; the others are the field's own. */
function keyAction(key: string, list: ListKeys): (() => void) | undefined {
  if (key === "ArrowDown") return list.down;
  if (key === "ArrowUp") return list.up;
  if (!list.open) return undefined;
  // Closes the list, not the dialog.
  if (key === "Escape") return list.close;
  if (!list.canPick) return undefined;
  // Picks instead of saving the form.
  if (key === "Enter") return list.pick;
  if (key === "Home") return list.first;
  return key === "End" ? list.last : undefined;
}

const listKeys = (list: ListKeys) => (event: KeyboardEvent<HTMLInputElement>) => {
  const act = keyAction(event.key, list);
  if (!act) return;
  event.preventDefault();
  if (event.key === "Escape") event.stopPropagation();
  act();
};

/** A name typed in full, with one match left, counts as picked. */
function onlyMatch(guests: Guest[], query: string): Guest | undefined {
  const [only, ...others] = query.trim() ? searchGuests(guests, query) : [];
  return others.length === 0 ? only : undefined;
}

/** A name nobody was picked for would be lost on save, so the form isn't saved while there is one. */
function useStopsSaving(unpicked: boolean) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.setCustomValidity(unpicked ? t("Pick a guest from the list.") : "");
  }, [unpicked]);
  return inputRef;
}

interface Picker {
  guests: Guest[];
  value: string;
  onChange: (id: string) => void;
  onAddNew?: ((name: string) => void) | undefined;
}

/** What is typed, which guests match and what each key does, for the field that picks a guest by name. */
export function useGuestCombobox({ guests, value, onChange, onAddNew }: Picker, optionId: (guest: Guest) => string) {
  const selected = guests.find((guest) => String(guest.id) === value);
  const [query, setQuery] = useState(selected ? selected.name : "");
  const [open, setOpen] = useState(false);

  // While a guest is picked and the text still shows their name, list everyone.
  const matches = searchGuests(guests, query === selected?.name ? "" : query);
  const unpicked = !selected && query.trim() !== "";
  const inputRef = useStopsSaving(unpicked);
  const { activeIndex, highlighted, activeId, setActive, step } = useHighlight(open ? matches : [], optionId);

  function pick(guest: Guest) {
    onChange(String(guest.id));
    setQuery(guest.name);
    setOpen(false);
  }

  function type(text: string) {
    setQuery(text);
    setActive(0);
    setOpen(true);
    if (value) onChange("");
  }

  function leave() {
    setOpen(false);
    const only = selected ? undefined : onlyMatch(guests, query);
    if (only) pick(only);
  }

  const addNew = () => onAddNew?.(query.trim());
  /** Typed, and nobody free has such a name: it can be somebody new. */
  const isNew = !!onAddNew && unpicked && matches.length === 0;

  const move = (by: 1 | -1) => () => (open ? step(by) : setOpen(true));
  const clear = () => {
    type("");
    inputRef.current?.focus();
  };

  return {
    inputRef,
    query,
    open,
    matches,
    activeIndex,
    activeId,
    /** Something is typed, and it is nobody on the list yet. */
    unpicked,
    isNew,
    addNew,
    setActive,
    show: () => setOpen(true),
    pick,
    type,
    leave,
    clear,
    onKeyDown: listKeys({
      open,
      canPick: highlighted !== undefined || isNew,
      down: move(1),
      up: move(-1),
      close: () => setOpen(false),
      pick: () => (highlighted ? pick(highlighted) : addNew()),
      first: () => setActive(0),
      last: () => setActive(matches.length - 1),
    }),
  };
}
