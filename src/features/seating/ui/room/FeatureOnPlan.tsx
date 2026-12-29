import { featureName } from "../../model/room/features";
import { featureLabel } from "../../model/room/labels";
import { metres } from "../../model/room/sizes";
import type { PlanFeature } from "../../model/room/types";
import { classes, ItemOnPlan, type PlanControls } from "./ItemOnPlan";
import { PlanText } from "./PlanText";

/** A room item on the plan, such as the bar or the dance floor. */
export function FeatureOnPlan({
  feature,
  outside,
  minLabel,
  controls,
}: {
  feature: PlanFeature;
  /** Whether it sticks out of the room. */
  outside: boolean;
  minLabel: number;
  controls: PlanControls;
}) {
  const { id, kind, width, length, rotation } = feature;
  const name = featureName(feature);
  const label = featureLabel(feature, name, minLabel);
  return (
    <ItemOnPlan
      item={{ type: "feature", id }}
      at={{ x: feature.x, y: feature.y }}
      className={classes({ "room-feature": true, [`kind-${kind}`]: true, "is-outside": outside })}
      label={`${name}, ${metres(width)} × ${metres(length)} m`}
      title={name}
      controls={controls}
    >
      <rect
        className="room-feature-shape"
        x={-width / 2}
        y={-length / 2}
        width={width}
        height={length}
        rx={0.15}
        transform={`rotate(${rotation})`}
        vectorEffect="non-scaling-stroke"
      />
      {label && (
        <PlanText className="room-feature-label" size={label.size} rotate={label.sideways ? -90 : 0}>
          {label.text}
        </PlanText>
      )}
    </ItemOnPlan>
  );
}
