import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";

export interface FullScreen {
  isFull: boolean;
  toggleFull: () => void;
}

export function FullScreenButton({ isFull, toggleFull }: FullScreen) {
  const name = isFull ? t("Leave full screen") : t("Full screen");
  return (
    <button className="icon-button room-full" type="button" title={name} aria-label={name} onClick={toggleFull}>
      <NavIcon name={isFull ? "shrink" : "expand"} />
    </button>
  );
}
