import { Flower, Leaf, px } from "./PlantPieces";
import { onWreath, wreath, WREATH } from "./plant-shapes";
import { itemAt } from "@/shared/item-at";

/** The share of guests who said yes, as a wreath that closes at 100%. The number goes in its middle; without a label there is only the wreath. */
export function AnswerWreath({ percent, label }: { percent: number; label?: string }) {
  const { stem, leaves, hearts } = wreath(percent);
  const end = onWreath(percent);
  const { size, radius } = WREATH;
  return (
    <div className="plant answer-wreath">
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} />
        <path className="plant-stem" d={stem} />
      </svg>
      <div aria-hidden="true">
        {leaves.map((leaf, index) => (
          <Leaf
            key={index}
            art={leaf.art}
            left={px(leaf.x)}
            top={px(leaf.y)}
            height={30}
            turn={leaf.turn}
            delay={100 + leaf.at * 7}
          />
        ))}
        {hearts.map(({ x, y }, index) => (
          <Flower
            key={index}
            left={px(x)}
            top={px(y)}
            size={itemAt([22, 16, 19, 16], index)}
            delay={200 + index * 175}
          />
        ))}
        {percent > 8 && percent < 100 && (
          <Flower kind={12} turn={40} left={px(end.x)} top={px(end.y)} size={26} delay={100 + percent * 7} />
        )}
      </div>
      {label && (
        <p>
          <strong>{Math.round(percent)}%</strong> <span>{label}</span>
        </p>
      )}
    </div>
  );
}
