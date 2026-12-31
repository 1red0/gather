import { featureName, isRound } from "../../model/room/features";
import { featureLabel, type FeatureLabel } from "../../model/room/labels";
import { featureFootprint } from "../../model/room/overlaps";
import { sizeText } from "../../model/room/sizes";
import { placeText, turnText } from "../../model/room/spoken";
import type { PlanFeature } from "../../model/room/types";
import { classes, ItemOnPlan, type PlanControls } from "./ItemOnPlan";
import { PlanText } from "./PlanText";

const FeatureShape = ({ width, length, rotation, ...item }: PlanFeature) =>
  isRound(item) ? (
    <circle className="room-feature-shape" r={width / 2} vectorEffect="non-scaling-stroke" />
  ) : (
    <rect
      className="room-feature-shape"
      x={-width / 2}
      y={-length / 2}
      width={width}
      height={length}
      // A corner no rounder than a pillar's.
      rx={Math.min(0.15, width / 8, length / 2)}
      transform={`rotate(${rotation})`}
      vectorEffect="non-scaling-stroke"
    />
  );

/** A room item as it looks from above, about its centre, with its name when there is place for it. */
export const DrawnFeature = ({ feature, label }: { feature: PlanFeature; label: FeatureLabel | null }) => (
  <>
    <FeatureShape {...feature} />
    {label && (
      <PlanText className="room-feature-label" size={label.size} rotate={label.sideways ? -90 : 0}>
        {label.text}
      </PlanText>
    )}
  </>
);

/** A room item on the plan, such as the bar or the dance floor. */
export function FeatureOnPlan({
  feature,
  problems,
  minLabel,
  controls,
}: {
  feature: PlanFeature;
  /** What is wrong with it, in words. */
  problems: string[];
  minLabel: number;
  controls: PlanControls;
}) {
  const { id, kind, rotation } = feature;
  const name = featureName(feature);
  const label = featureLabel(feature, name, minLabel);
  return (
    <ItemOnPlan
      item={{ type: "feature", id }}
      at={{ x: feature.x, y: feature.y }}
      className={classes({ "room-feature": true, [`kind-${kind}`]: true, "is-clash": problems.length > 0 })}
      label={[name, sizeText(feature), ...turnText(rotation), placeText(feature), ...problems].join(", ")}
      title={name}
      shape={featureFootprint(feature)}
      alertSize={problems.length ? minLabel : null}
      controls={controls}
    >
      <DrawnFeature feature={feature} label={label} />
    </ItemOnPlan>
  );
}
