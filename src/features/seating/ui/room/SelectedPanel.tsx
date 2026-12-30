import type { SeatingTable } from "@/shared/domain/records";

import type { RoomChanges } from "../../hooks/useRoomChanges";
import type { LoadedSeating } from "../../hooks/useSeating";
import type { Spot } from "../../model/room/arrange";
import type { Item } from "../../model/room/items";
import type { PlanFeature, Room } from "../../model/room/types";
import { FeaturePanel } from "./FeaturePanel";
import type { PanelFrame } from "./RoomPanel";
import { TablePanel } from "./TablePanel";

/** The panel about whatever is selected on the plan. */
export function SelectedPanel({
  selected,
  features,
  spots,
  room,
  onEditTable,
  onRemove,
  ...panel
}: {
  selected: Item | null;
  seating: LoadedSeating;
  features: PlanFeature[];
  spots: Map<number, Spot>;
  room: Room;
  canEdit: boolean;
  changes: RoomChanges;
  onEditTable: (table: SeatingTable) => void;
  onRemove: (feature: PlanFeature) => void;
  frame: PanelFrame;
}) {
  const { seating, changes } = panel;
  const table = selected?.type === "table" && seating.tables.find(({ id }) => id === selected.id);
  if (table)
    return <TablePanel table={table} canLock={!spots.get(table.id)?.isWaiting} onEdit={onEditTable} {...panel} />;
  const feature = selected?.type === "feature" && features.find(({ id }) => id === selected.id);
  if (!feature) return null;
  return (
    <FeaturePanel
      key={`${feature.id}-${seating.loads}`}
      feature={feature}
      room={room}
      canEdit={panel.canEdit}
      onSave={(some) => changes.updateFeature(feature, some)}
      onTurn={(rotation) => changes.turnFeature(feature, rotation)}
      onDelete={() => onRemove(feature)}
      frame={panel.frame}
    />
  );
}
