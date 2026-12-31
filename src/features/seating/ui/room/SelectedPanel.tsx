import type { SeatingTable } from "@/shared/domain/records";

import type { RoomChanges } from "../../hooks/useRoomChanges";
import type { Group } from "../../hooks/useGroup";
import type { LoadedSeating } from "../../hooks/useSeating";
import type { Spot } from "../../model/room/arrange";
import type { Item } from "../../model/room/items";
import type { PlanFeature, Room } from "../../model/room/types";
import { FeaturePanel } from "./FeaturePanel";
import { GroupPanel } from "./GroupPanel";
import type { PanelFrame } from "./RoomPanel";
import { TablePanel } from "./TablePanel";

/** The panel about whatever is selected on the plan. */
export function SelectedPanel({
  selected,
  group,
  features,
  spots,
  room,
  onEditTable,
  onRemove,
  onCopy,
  ...panel
}: {
  selected: Item | null;
  /** Tables picked together, when nothing is open. */
  group: Group;
  seating: LoadedSeating;
  features: PlanFeature[];
  spots: Map<number, Spot>;
  room: Room;
  canEdit: boolean;
  changes: RoomChanges;
  onEditTable: (table: SeatingTable) => void;
  onRemove: (feature: PlanFeature) => void;
  /** Adds another one like it. */
  onCopy: () => void;
  frame: PanelFrame;
}) {
  const { seating, changes } = panel;
  if (!selected && group.members.length > 0)
    return <GroupPanel group={group} room={room} changes={changes} frame={{ ...panel.frame, onClose: group.clear }} />;
  const table = selected?.type === "table" && seating.tables.find(({ id }) => id === selected.id);
  if (table)
    return <TablePanel table={table} spot={spots.get(table.id)} onEdit={onEditTable} onCopy={onCopy} {...panel} />;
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
      onMove={(at) => changes.moveTo({ type: "feature", id: feature.id }, at)}
      onCopy={onCopy}
      onDelete={() => onRemove(feature)}
      frame={panel.frame}
    />
  );
}
