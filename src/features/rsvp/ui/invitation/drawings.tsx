"use client";

import type { ReactNode } from "react";

import type { InvitationDesign } from "@/shared/domain/enums";

import type { GuestCard } from "../../model/invitation-card";
import { FallingHearts } from "../art/falling-hearts";
import { HeartDrawing } from "../art/heart";
import { Meadow } from "../art/meadow";
import { CornerSprigs, SideVines } from "../art/vines";
import { Wreath } from "../art/wreath";
import { Greeting, Letter, Names, StackedNames, WeddingDate } from "./words";

interface Drawing {
  drawing: ReactNode;
  /** When its words are done, in seconds. */
  done: number;
  className?: string | undefined;
}
type Draw = (card: GuestCard, start: number) => Drawing;

const inHeart = (guests: string[], start: number) => (
  <div className="inv-in-heart">
    <Greeting guests={guests} start={start + 2.8} size={0.108} width={0.62} />
  </div>
);

const catsHeart: Draw = ({ names, date, guests }, start) => ({
  drawing: (
    <>
      <HeartDrawing start={start} cats live={start + 4.9}>
        {inHeart(guests, start)}
      </HeartDrawing>
      <Names names={names} date={date} start={start + 3.6} />
    </>
  ),
  done: start + 4.7,
});

const catsVine: Draw = ({ names, date, guests }, start) => ({
  drawing: (
    <>
      <CornerSprigs start={start + 1.3} />
      <HeartDrawing start={start} cats leafy live={start + 5.1}>
        {inHeart(guests, start)}
      </HeartDrawing>
      <Names names={names} date={date} start={start + 3.7} />
    </>
  ),
  done: start + 4.9,
  className: "is-sprigged",
});

const flowerHeart: Draw = ({ names, date, guests }, start) => ({
  drawing: (
    <>
      <HeartDrawing start={start}>
        <div className="inv-in-heart is-roomy">
          <Greeting guests={guests} start={start + 2.6} size={0.115} width={0.5} />
        </div>
      </HeartDrawing>
      <Names names={names} date={date} start={start + 3.6} />
    </>
  ),
  done: start + 4.7,
});

const wreath: Draw = ({ names, date, guests }, start) => ({
  drawing: (
    <>
      <Greeting guests={guests} start={start + 1.6} size={0.088} width={0.88} />
      <Wreath start={start}>
        <div className="inv-in-wreath">
          <StackedNames names={names} start={start + 2.8} size={0.115} width={0.38} />
          <WeddingDate date={date} start={start + 4.2} size={0.052} />
        </div>
      </Wreath>
    </>
  ),
  done: start + 4.8,
});

/** Greeting, names and date down the page, with a drawing around them. */
const letter =
  (around: (start: number) => ReactNode, wait: number, className?: string): Draw =>
  (card, start) => ({
    drawing: (
      <>
        {around(start)}
        <Letter card={card} start={start + wait} />
      </>
    ),
    done: start + wait + 3,
    className,
  });

/** A plain letter: what is in an envelope. */
const sprigs = letter((start) => <CornerSprigs start={start} around />, 0.5);

const DRAWINGS: Record<InvitationDesign, Draw> = {
  "cats-heart": catsHeart,
  "cats-paws": catsHeart,
  "cats-vine": catsVine,
  "flower-heart": flowerHeart,
  wreath,
  vines: letter((start) => <SideVines start={start} />, 1.4, "is-narrow"),
  hearts: letter((start) => <FallingHearts start={start} />, 1.6, "is-high"),
  meadow: letter((start) => <Meadow start={start} />, 1.3, "is-above-meadow"),
  envelope: sprigs,
  // The postcards have a front and a back of their own (Postcard.tsx).
  "cats-postcard": sprigs,
  "flower-postcard": sprigs,
};

/** What each drawing looks like once it is open. */
export const drawingOf: Draw = (card, start) => DRAWINGS[card.design](card, start);
