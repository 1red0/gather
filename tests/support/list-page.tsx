/** A small page to try the shared hooks on: names in a list, each deleted by its own button, and a popup. */
import { useRef, useState } from "react";

import { useFocusInList } from "@/shared/hooks/useFocusPlace";
import { useModalDialog } from "@/shared/hooks/useModalDialog";
import { useUndoToast } from "@/shared/hooks/useUndo";
import { ToastProvider } from "@/shared/ui/Toast";

function Popup({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { close, dialogProps } = useModalDialog(ref);
  return (
    <dialog ref={ref} {...dialogProps} onClose={onClose}>
      <button type="button">×</button>
      <button type="button" id="cancel" data-starts-here onClick={close}>
        Cancel
      </button>
    </dialog>
  );
}

function Names({ putBack }: { putBack: () => Promise<unknown> }) {
  const [names, setNames] = useState(["ana", "dan", "eva"]);
  const [isOpen, setOpen] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const say = useUndoToast();
  useFocusInList(list);
  const remove = (name: string) => {
    setNames(names.filter((one) => one !== name));
    say(`${name} deleted`, putBack);
  };
  return (
    <main id="main-content" tabIndex={-1}>
      <ul ref={list}>
        {names.map((name) => (
          <li key={name}>
            <button type="button" id={name} onClick={() => remove(name)}>
              {name}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" id="open" onClick={() => setOpen(true)}>
        Open
      </button>
      <button type="button" id="only-say" onClick={() => say("Saved", null)}>
        Save
      </button>
      {isOpen && <Popup onClose={() => setOpen(false)} />}
    </main>
  );
}

export const ListPage = ({ putBack }: { putBack: () => Promise<unknown> }) => (
  <ToastProvider>
    <Names putBack={putBack} />
  </ToastProvider>
);
