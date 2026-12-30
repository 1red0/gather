"use client";

import { heart, pawLeft, pawRight } from "@/shared/appearance/invitation-art";
import { fittingNames, guestLines } from "@/shared/appearance/vine-lines";
import { t } from "@/shared/i18n";

import { Piece } from "../art/growth";
import { share } from "./words";

/** The cats hold a card shut; a tap and they pull it open. */
export function PawDoors({ guests }: { guests: string[] }) {
  const { size, lines } = fittingNames(guestLines(guests), 0.14, 0.86);
  const cover = (
    <span className="inv-cover inv-script">
      <span style={{ fontSize: share(0.085) }}>{t("For {name}", { name: "" }).trim()}</span>
      {lines.map((line) => (
        <span key={line} style={{ fontSize: share(size) }}>
          {line}
        </span>
      ))}
    </span>
  );
  return (
    <>
      <span className="inv-door is-left">
        <span className="inv-door-face">{cover}</span>
        <span className="inv-door-back" />
      </span>
      <span className="inv-door is-right">
        <span className="inv-door-face">{cover}</span>
        <span className="inv-door-back" />
      </span>
      <Piece art={heart} className="inv-door-seal" />
      <span className="inv-hint">{t("Tap to open")}</span>
      <Piece art={pawLeft} className="inv-paw is-left" />
      <Piece art={pawRight} className="inv-paw is-right" />
    </>
  );
}

/** An envelope sealed with a heart; a tap and the letter comes out. */
export function Envelope({ guests }: { guests: string[] }) {
  const { size, lines } = fittingNames(guestLines(guests), 0.115, 0.86);
  return (
    <>
      <span className="inv-script inv-addressee">
        <span style={{ fontSize: share(0.075) }}>{t("For {name}", { name: "" }).trim()}</span>
        {lines.map((line) => (
          <span key={line} style={{ fontSize: share(size) }}>
            {line}
          </span>
        ))}
      </span>
      <span className="inv-envelope">
        <span className="inv-letter" />
        <svg className="inv-pocket" viewBox="0 0 430 300" aria-hidden="true">
          <path d="M4,14 L4,288 Q4,296 12,296 L418,296 Q426,296 426,288 L426,14 L232,168 Q215,180 198,168 Z" />
          <path className="inv-fold" d="M8,293 L170,150 M422,293 L260,150" />
        </svg>
        <span className="inv-flap">
          <svg viewBox="0 0 430 210" aria-hidden="true">
            <path d="M8,4 L422,4 Q428,6 424,12 L232,196 Q215,208 198,196 L6,12 Q2,6 8,4 Z" />
          </svg>
          <Piece art={heart} />
        </span>
      </span>
      <span className="inv-hint">{t("Tap to open")}</span>
    </>
  );
}
