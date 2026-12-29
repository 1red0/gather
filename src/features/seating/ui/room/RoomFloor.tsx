import { metres } from "../../model/room/sizes";
import type { Room } from "../../model/room/types";
import type { PlanView } from "../../model/room/view";
import { PlanText } from "./PlanText";

/** The empty room: its floor with a grid, the walls and their length. */
export function RoomFloor({ room, view: { gridStep, dimension } }: { room: Room; view: PlanView }) {
  const walls = { x: 0, y: 0, width: room.width, height: room.length };
  return (
    <>
      <defs>
        <pattern id="room-grid" width={gridStep} height={gridStep} patternUnits="userSpaceOnUse">
          <path
            d={`M ${gridStep} 0 L 0 0 0 ${gridStep}`}
            className="room-grid-line"
            vectorEffect="non-scaling-stroke"
          />
        </pattern>
      </defs>
      <rect className="room-floor" {...walls} />
      <rect className="room-grid" {...walls} fill="url(#room-grid)" pointerEvents="none" />
      <rect className="room-walls" {...walls} vectorEffect="non-scaling-stroke" pointerEvents="none" />
      <PlanText className="room-dimension" x={room.width / 2} y={-dimension.gap} size={dimension.size}>
        {`${metres(room.width)} m`}
      </PlanText>
      <PlanText className="room-dimension" x={-dimension.gap} y={room.length / 2} size={dimension.size} rotate={-90}>
        {`${metres(room.length)} m`}
      </PlanText>
    </>
  );
}
