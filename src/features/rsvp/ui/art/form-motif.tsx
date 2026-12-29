"use client";

import type { ReactNode } from "react";

import { hasCats, type Point, smoothLine } from "@/shared/appearance/vine-lines";
import type { InvitationDesign } from "@/shared/domain/enums";
import { itemAt } from "@/shared/item-at";

import { EDGE, EDGE_FLOWERS, EDGE_FLOWERS_RIGHT, EDGE_HEARTS, EdgeVine } from "./card-edge";
import { Cats } from "./cats";
import { type Bloom, Blooms, LeavesAlong, Stem } from "./growth";
import { stalk, STALKS } from "./meadow-stalks";

/** What grows behind the card. */
const EDGE_STALKS = STALKS.filter((_, index) => index !== 4 && index !== 8);

/** The invitation carried on to the form: something of its drawing on the card's top edge. The cats sit there themselves. */
export function FormMotif({ design }: { design: InvitationDesign }) {
  const growth = { ...EDGE, start: 0.5, lasts: 1.2 };
  const flowers = (blooms: readonly Bloom[]) => <Blooms blooms={blooms} {...growth} />;
  const hearts = (blooms: readonly Bloom[]) => <Blooms hearts blooms={blooms} {...growth} />;
  const LEFT_HEARTS = EDGE_HEARTS.filter(([, x]) => x < 140);
  const drawing: Record<InvitationDesign, ReactNode> = {
    "cats-heart": flowers(EDGE_FLOWERS),
    "cats-vine": (
      <>
        <EdgeVine short />
        {flowers([[12, 60, 88, 30, 0.6]])}
      </>
    ),
    "cats-paws": hearts(LEFT_HEARTS),
    "cats-postcard": (
      <>
        {flowers([
          [12, 50, 88, 36, 0.2],
          [10, 82, 94, 22, 0.4],
        ])}
        {hearts([[0, 112, 92, 24, 0.7]])}
      </>
    ),
    wreath: (
      <>
        <EdgeVine />
        {hearts([
          [0, 210, 92, 34, 1.5],
          [1, 108, 93, 20, 0.8],
          [2, 312, 95, 20, 1.6],
          [4, 30, 88, 16, 0.4],
          [1, 394, 92, 17, 1.9],
        ])}
      </>
    ),
    "flower-postcard": (
      <>
        <EdgeVine short />
        {hearts([
          [0, 194, 95, 28, 1],
          [1, 66, 92, 18, 0.5],
          [2, 222, 97, 17, 1.2],
        ])}
      </>
    ),
    vines: (
      <>
        <EdgeVine />
        {flowers([
          [13, 34, 90, 50, 0.3],
          [12, 214, 90, 28, 1.2],
          [14, 392, 90, 46, 1.8],
          [7, 130, 88, 18, 0.8],
        ])}
      </>
    ),
    "flower-heart": (
      <>
        {flowers([...EDGE_FLOWERS, ...EDGE_FLOWERS_RIGHT])}
        {hearts([
          [0, 212, 92, 28, 1.3],
          [1, 184, 96, 16, 1.4],
          [4, 242, 95, 15, 1.5],
        ])}
      </>
    ),
    hearts: hearts(EDGE_HEARTS),
    envelope: <>{hearts([[0, 210, 92, 48, 0.6]])}</>,
    meadow: (
      <>
        <svg viewBox="0 0 420 120" aria-hidden="true">
          {EDGE_STALKS.map(([x, tall, lean]) => (
            <Stem
              key={x}
              d={smoothLine(edgeStalk(x, tall, lean)).d}
              start={0.5 + (x % 4) * 0.15}
              lasts={1.1}
              width={1.5}
            />
          ))}
        </svg>
        {EDGE_STALKS.map(([x, tall, lean, bloom, wide, leaves]) => {
          const points = edgeStalk(x, tall, lean);
          const top = itemAt(points, points.length - 1);
          const each = { ...growth, start: 0.5 + (x % 4) * 0.15, lasts: 1.1 };
          return (
            <div key={x}>
              <LeavesAlong
                points={points}
                leaves={leaves.map(([share, side, leaf, height]) => [share * 0.9 + 0.1, side, leaf, height * 0.5])}
                {...each}
              />
              <Blooms blooms={[[bloom, top[0], top[1], wide * 0.55, 0.85]]} {...each} />
            </div>
          );
        })}
      </>
    ),
  };
  return (
    <div className={`inv-motif${design === "meadow" ? " is-behind" : ""}`} aria-hidden="true">
      {drawing[design]}
      {hasCats(design) && (
        <div className="inv-sitting">
          <Cats live={1.6} />
        </div>
      )}
    </div>
  );
}

const edgeStalk = (x: number, tall: number, lean: number): Point[] =>
  stalk((x / 540) * 400 + 6, tall * 0.42, lean * 0.6).map(([left, y]) => [left, y - 306 + 118]);
