import { t } from "@/shared/i18n";

import { turnedHalfSize } from "./geometry";
import type { PlanFeature, Point, Room } from "./types";

export function featureHalfExtent(feature: Pick<PlanFeature, "width" | "length" | "rotation">): Point {
  return turnedHalfSize(feature.width, feature.length, feature.rotation);
}

/** Default size of a new room item, in metres. */
const FEATURE_SIZES: Partial<Record<string, Room>> = {
  dance_floor: { width: 6, length: 6 },
  stage: { width: 5, length: 3 },
  dj: { width: 2.5, length: 1.5 },
  bar: { width: 4, length: 1 },
  buffet: { width: 4, length: 1 },
  cake: { width: 1.2, length: 1.2 },
  candy_bar: { width: 3, length: 1 },
  salt_bar: { width: 3, length: 1 },
  gentlemens_corner: { width: 3, length: 2.5 },
  photo_corner: { width: 3, length: 2 },
  entrance: { width: 2, length: 0.4 },
  wall: { width: 4, length: 0.2 },
  round_pillar: { width: 0.5, length: 0.5 },
  square_pillar: { width: 0.5, length: 0.5 },
};

/** The size a new item starts with, cut to the room. */
export function newFeatureSize(kind: string, room: Room): Room {
  const { width, length } = FEATURE_SIZES[kind] ?? { width: 2, length: 2 };
  return { width: Math.min(width, room.width), length: Math.min(length, room.length) };
}

/** Whether it is as round as a circle: its length is its width. */
export const isRound = ({ kind }: Pick<PlanFeature, "kind">): boolean => kind === "round_pillar";

/** What another kind changes: something round is as long as it is wide. */
export function ofKind(kind: string, { width, length }: Room): Partial<PlanFeature> {
  const across = Math.min(width, length);
  return { kind, ...(isRound({ kind }) && width !== length && { width: across, length: across }) };
}

/** Parts of the building, drawn without a name on the plan and in the PDF: a wall is just a wall. */
export const isUnlabelled = (kind: string): boolean => ["wall", "round_pillar", "square_pillar"].includes(kind);

export function featureName(feature: Pick<PlanFeature, "kind" | "label">): string {
  if (feature.label) return feature.label;
  const names: Record<string, string> = {
    dance_floor: t("Dance floor"),
    stage: t("Stage"),
    dj: t("DJ / band"),
    bar: t("Bar"),
    buffet: t("Buffet"),
    cake: t("Cake table"),
    candy_bar: t("Candy bar"),
    salt_bar: t("Salt bar"),
    gentlemens_corner: t("Gentlemen's corner"),
    photo_corner: t("Photo corner"),
    entrance: t("Entrance"),
    wall: t("Wall"),
    round_pillar: t("Round pillar"),
    square_pillar: t("Square pillar"),
    other: t("Other"),
  };
  return names[feature.kind] ?? feature.kind;
}

/** What an item without a name of its own is called. */
export const kindName = (kind: string): string => featureName({ kind, label: null });
