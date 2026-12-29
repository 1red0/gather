"use client";

import localFont from "next/font/local";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from "react";

import { formatInvitationDate, formatPostmark } from "@/lib/client/format";
import {
  coupleLines,
  fittingSize,
  guestLines,
  handwriting,
  handwrittenSize,
  hasCats,
  opensOnTap,
} from "@/lib/client/invitation";
import type { InvitationDesign } from "@/lib/domain/enums";
import { t } from "@/lib/i18n";

import heart from "./invitation-art/heart.webp";
import pawLeft from "./invitation-art/paw-left.webp";
import pawRight from "./invitation-art/paw-right.webp";
import watercolour from "./invitation-art/watercolour.webp";
import {
  ALL_ART,
  Cats,
  CornerSprigs,
  FallingHearts,
  HeartDrawing,
  Meadow,
  Piece,
  SideVines,
  vars,
  Wreath,
} from "./InvitationArt";
import "./invitation.css";

const script = localFont({
  src: "./invitation-art/pinyon-script.woff2",
  variable: "--font-script",
  display: "block",
  preload: false,
  adjustFontFallback: false,
});
const pen = localFont({
  src: "./invitation-art/square-peg.woff2",
  variable: "--font-pen",
  display: "block",
  preload: false,
  adjustFontFallback: false,
});

/** What the couple chose and wrote (GET /api/v1/invitation, and `card` on an RSVP link). */
export interface InvitationCard {
  design: InvitationDesign;
  names: string;
  message: string | null;
}

interface Shown extends InvitationCard {
  /** The people it is for, by full name. */
  guests: string[];
  /** The wedding day (YYYY-MM-DD). */
  date: string | null;
}

/** Longest wait for the drawings and the lettering before it starts without them. */
const WAIT_MS = 3000;
let loading: Promise<unknown> | undefined;

/** Everything there before it starts, so nothing pops in halfway. */
function loadArt(): Promise<unknown> {
  loading ??= Promise.all([
    ...[...ALL_ART, heart, pawLeft, pawRight, watercolour].map((art) => {
      const image = new Image();
      image.src = art.src;
      return image.decode().catch(() => {});
    }),
    ...[script, pen].map((font) => document.fonts.load(`40px ${font.style.fontFamily}`, "Dragă").catch(() => {})),
  ]);
  return Promise.race([loading, new Promise((resolve) => setTimeout(resolve, WAIT_MS))]);
}

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Ends every movement under an element, with its style worked out again. */
function settle(element: Element) {
  for (const animation of element.getAnimations({ subtree: true })) animation.finish();
  getComputedStyle(element).getPropertyValue("opacity");
}
const share = (size: number) => `calc(var(--W) * ${size})`;

/** Words that appear as if written: from the left, over `lasts` seconds. */
const Written = ({ start, lasts, children }: { start: number; lasts: number; children: ReactNode }) => (
  <span className="inv-written" style={vars({ "--d": start, "--t": lasts })}>
    {children}
  </span>
);

/** "Dear" for one guest or several, without the names: in Romanian it changes with their number. */
const dear = (guests: string[]) =>
  (guests.length > 1 ? t("Dear {names}", { names: "" }) : t("Dear {name}", { name: "" })).trim();
const invite = ({ message, guests }: Shown) =>
  message ??
  (guests.length > 1
    ? t("We're getting married and we'd love to have you both with us.")
    : t("We're getting married and we'd love to have you with us."));

/** Whether the page around the invitation has a title of its own; if not, the greeting is the title. */
const InPage = createContext(false);

/** "Dear" and the guests' names, each on a line of its own. */
function Greeting({ guests, start, size, width }: { guests: string[]; start: number; size: number; width: number }) {
  const inPage = useContext(InPage);
  const lines = guestLines(guests);
  const fitted = fittingSize(lines, lines.length > 1 ? size * 0.76 : size, width);
  const words = (
    <>
      <span style={{ fontSize: share(lines.length > 1 ? size * 0.7 : size * 0.82) }}>
        <Written start={start} lasts={0.6}>
          {dear(guests)}
        </Written>
      </span>{" "}
      {lines.map((line, index) => (
        <span key={index} style={{ fontSize: share(fitted) }}>
          <Written start={start + 0.5 + index * 0.6} lasts={1}>
            {line}
          </Written>
        </span>
      ))}
    </>
  );
  return inPage ? (
    <p className="inv-script inv-greeting">{words}</p>
  ) : (
    <h1 className="inv-script inv-greeting">{words}</h1>
  );
}

/** The couple on one line, then the date. */
function Names({
  names,
  date,
  start,
  size = 0.116,
  width = 0.9,
}: {
  names: string;
  date: string | null;
  start: number;
  size?: number;
  width?: number;
}) {
  const fitted = fittingSize([names], size, width);
  return (
    <>
      <p className="inv-script inv-names" style={{ fontSize: share(fitted) }}>
        <Written start={start} lasts={1.2}>
          {names}
        </Written>
      </p>
      <WeddingDate date={date} start={start + 0.95} size={Math.min(size * 0.7, fitted)} />
    </>
  );
}

/** The couple's names one under the other, with a small "&" between. */
function StackedNames({ names, start, size, width }: { names: string; start: number; size: number; width: number }) {
  const lines = coupleLines(names);
  if (!lines)
    return (
      <p className="inv-script" style={{ fontSize: share(fittingSize([names], size, width)) }}>
        <Written start={start} lasts={1.4}>
          {names}
        </Written>
      </p>
    );
  const [first, and, second] = lines;
  const fitted = fittingSize([first, second], size, width);
  return (
    <p className="inv-script inv-stacked">
      <span style={{ fontSize: share(fitted) }}>
        <Written start={start} lasts={0.8}>
          {first}
        </Written>
      </span>{" "}
      <span style={{ fontSize: share(fitted * 0.52) }}>
        <Written start={start + 0.7} lasts={0.3}>
          {and}
        </Written>
      </span>{" "}
      <span style={{ fontSize: share(fitted) }}>
        <Written start={start + 0.9} lasts={0.8}>
          {second}
        </Written>
      </span>
    </p>
  );
}

const WeddingDate = ({ date, start, size }: { date: string | null; start: number; size: number }) =>
  date && (
    <p className="inv-script inv-date" style={{ fontSize: share(size) }}>
      <Written start={start} lasts={0.8}>
        {formatInvitationDate(date)}
      </Written>
    </p>
  );

/** Greeting, names and date down the middle of the page. */
function Letter({ card, start }: { card: Shown; start: number }) {
  return (
    <>
      <p className="visually-hidden">{card.names}</p>
      <Greeting guests={card.guests} start={start} size={0.088} width={0.62} />
      <div className="inv-gap" />
      <StackedNames names={card.names} start={start + 0.9} size={0.19} width={0.62} />
      <WeddingDate date={card.date} start={start + 2.5} size={0.08} />
    </>
  );
}

/** What each drawing looks like once it is open, and when its words are done. */
function drawingOf(card: Shown, start: number): { drawing: ReactNode; done: number; className?: string } {
  const { design, names, date, guests } = card;
  const inHeart = (
    <div className="inv-in-heart">
      <Greeting guests={guests} start={start + 2.8} size={0.108} width={0.62} />
    </div>
  );
  switch (design) {
    case "cats-heart":
    case "cats-paws":
      return {
        drawing: (
          <>
            <HeartDrawing start={start} cats live={start + 4.9}>
              {inHeart}
            </HeartDrawing>
            <Names names={names} date={date} start={start + 3.6} />
          </>
        ),
        done: start + 4.7,
      };
    case "cats-vine":
      return {
        drawing: (
          <>
            <CornerSprigs start={start + 1.3} />
            <HeartDrawing start={start} cats leafy live={start + 5.1}>
              {inHeart}
            </HeartDrawing>
            <Names names={names} date={date} start={start + 3.7} />
          </>
        ),
        done: start + 4.9,
        className: "is-sprigged",
      };
    case "flower-heart":
      return {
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
      };
    case "wreath":
      return {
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
      };
    case "vines":
      return {
        drawing: (
          <>
            <SideVines start={start} />
            <Letter card={card} start={start + 1.4} />
          </>
        ),
        done: start + 4.4,
        className: "is-narrow",
      };
    case "hearts":
      return {
        drawing: (
          <>
            <FallingHearts start={start} />
            <Letter card={card} start={start + 1.6} />
          </>
        ),
        done: start + 4.6,
        className: "is-high",
      };
    case "meadow":
      return {
        drawing: (
          <>
            <Meadow start={start} />
            <Letter card={card} start={start + 1.3} />
          </>
        ),
        done: start + 4.3,
        className: "is-above-meadow",
      };
    default:
      return {
        drawing: (
          <>
            <CornerSprigs start={start} around />
            <Letter card={card} start={start + 0.5} />
          </>
        ),
        done: start + 3.4,
      };
  }
}

/** The guest's way on to the form; only its looks in a preview. */
const Answer = ({ start, onAnswer }: { start: number; onAnswer?: () => void }) =>
  onAnswer ? (
    <button
      className="button button-primary inv-answer inv-fade"
      type="button"
      style={vars({ "--d": start })}
      onClick={onAnswer}
    >
      {t("Answer the invitation")}
    </button>
  ) : (
    <span className="button button-primary inv-answer inv-fade" style={vars({ "--d": start })}>
      {t("Answer the invitation")}
    </span>
  );

function Opened({
  card,
  start,
  still,
  onAnswer,
}: {
  card: Shown;
  start: number;
  still?: boolean;
  onAnswer?: () => void;
}) {
  const { drawing, done, className = "" } = drawingOf(card, start);
  return (
    <div
      className={`inv-layer inv-paper ${className}`}
      style={{ "--wash-art": `url(${watercolour.src})` } as CSSProperties}
    >
      {drawing}
      {!still && (
        <>
          <p className="inv-say inv-fade" style={vars({ "--d": done })}>
            {invite(card)}
          </p>
          <Answer start={done + 0.25} onAnswer={onAnswer} />
        </>
      )}
    </div>
  );
}

/** The cats hold a card shut; a tap and they pull it open. */
function PawDoors({ guests }: { guests: string[] }) {
  const lines = guestLines(guests);
  const cover = (
    <span className="inv-cover inv-script">
      <span style={{ fontSize: share(0.085) }}>{t("For {name}", { name: "" }).trim()}</span>
      {lines.map((line) => (
        <span key={line} style={{ fontSize: share(fittingSize(lines, 0.14, 0.86)) }}>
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
function Envelope({ guests }: { guests: string[] }) {
  const lines = guestLines(guests);
  return (
    <>
      <span className="inv-script inv-addressee">
        <span style={{ fontSize: share(0.075) }}>{t("For {name}", { name: "" }).trim()}</span>
        {lines.map((line) => (
          <span key={line} style={{ fontSize: share(fittingSize(lines, 0.115, 0.86)) }}>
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

/** An invitation closed until it is tapped. */
function Closed({ card, still, onAnswer }: { card: Shown; still?: boolean; onAnswer?: () => void }) {
  const [state, setState] = useState<"closed" | "opening" | "open">("closed");
  const doors = card.design === "cats-paws";
  const cover = doors ? <PawDoors guests={card.guests} /> : <Envelope guests={card.guests} />;
  const className = `inv-layer ${doors ? "inv-doors" : "inv-desk"}${state === "opening" ? " is-open" : ""}`;

  useEffect(() => {
    if (state !== "opening") return;
    const timer = setTimeout(() => setState("open"), calm() ? 0 : doors ? 2500 : 2100);
    return () => clearTimeout(timer);
  }, [state, doors]);

  if (still) return <div className={className}>{cover}</div>;
  return (
    <>
      {state !== "closed" && (
        // Behind the doors the drawing is already there; the letter comes out of the envelope first.
        <div className={doors ? "inv-inside" : "inv-inside is-letter"}>
          <Opened card={card} start={doors ? -1.2 : 1.6} onAnswer={onAnswer} />
        </div>
      )}
      {state !== "open" && (
        <button
          type="button"
          className={className}
          aria-label={t("Invitation for {names}. Tap to open it.", { names: card.guests.join(" & ") })}
          onClick={(event) => {
            event.stopPropagation();
            // Tapped while it still arrives: it must be in place, or opening it jumps to the end.
            settle(event.currentTarget);
            setState("opening");
          }}
        >
          {cover}
        </button>
      )}
    </>
  );
}

const Postmark = ({ date, start }: { date: string; start: number }) => {
  const [day, year] = formatPostmark(date);
  return (
    <svg className="inv-postmark" style={vars({ "--d": start })} viewBox="0 0 210 110" aria-hidden="true">
      <circle cx="55" cy="55" r="49" />
      <circle cx="55" cy="55" r="34" />
      {[30, 48, 66, 84].map((y, index) => (
        <path key={y} d={`M${106 + (index % 2) * 2},${y}q13-9 26,0t26,0t26,0t21-2`} />
      ))}
      <text x="55" y="52" fontSize="18">
        {day}
      </text>
      <text x="55" y="71" fontSize="17">
        {year}
      </text>
    </svg>
  );
};

/** A postcard thrown on the table: the drawing on the front, a few handwritten words on the back. */
function Postcard({ card, still, onAnswer }: { card: Shown; still?: boolean; onAnswer?: () => void }) {
  const [flipped, setFlipped] = useState(false);
  const cats = hasCats(card.design);

  useEffect(() => {
    if (still || flipped) return;
    const timer = setTimeout(() => setFlipped(true), calm() ? 0 : 3100);
    return () => clearTimeout(timer);
  }, [still, flipped]);

  const front = (
    <span className="inv-side inv-front inv-still">
      {cats ? (
        <>
          <HeartDrawing start={0} cats />
          <Names names={card.names} date={card.date} start={0} size={0.1} width={0.74} />
        </>
      ) : (
        <>
          <Wreath start={0}>
            <div className="inv-in-wreath">
              <StackedNames names={card.names} start={0} size={0.115} width={0.36} />
            </div>
          </Wreath>
          <WeddingDate date={card.date} start={0} size={0.08} />
        </>
      )}
    </span>
  );
  if (still)
    return (
      <div className="inv-layer inv-desk">
        <span className="inv-postcard">
          <span className="inv-turn">{front}</span>
        </span>
      </div>
    );

  const note = handwriting(
    [`${dear(card.guests)} ${card.guests.join(" & ")},`, invite(card), t("With love, {names}", { names: card.names })],
    0.72,
    0.6,
    0.09,
  );
  const lines = note.paragraphs.flat().length;
  const pace = Math.min(0.5, 2.6 / lines);
  const written = 0.8 + lines * pace;
  let line = 0;
  const under = cats
    ? t("P.S. The cats have already picked their outfits.")
    : card.date && formatInvitationDate(card.date);
  return (
    <div className="inv-layer inv-desk">
      <button
        type="button"
        className={`inv-postcard${flipped ? " is-flipped" : ""}`}
        aria-label={flipped ? undefined : t("Turn the postcard over")}
        // Turned over there is nothing left to press; a tap only finishes the writing.
        tabIndex={flipped ? -1 : undefined}
        onClick={(event) => {
          if (flipped) return;
          event.stopPropagation();
          setFlipped(true);
        }}
      >
        <span className="inv-turn">
          {front}
          <span className="inv-side inv-back">
            <span className="inv-stamp">
              <span>{cats ? <Cats /> : <Wreath start={-20} />}</span>
            </span>
            {card.date && <Postmark date={card.date} start={written + 0.7} />}
            <span className="inv-note" style={{ fontSize: share(note.size) }}>
              {note.paragraphs.map((paragraph, index) => (
                <span key={index}>
                  {paragraph.map((words) => (
                    <span key={line}>
                      <Written start={0.8 + pace * line++} lasts={0.6}>
                        {words}
                      </Written>{" "}
                    </span>
                  ))}
                </span>
              ))}
            </span>
            <span className="inv-address" style={{ fontSize: share(handwrittenSize(under || "", 0.082, 0.71)) }}>
              <span>
                {under && (
                  <Written start={written + 0.2} lasts={0.7}>
                    {under}
                  </Written>
                )}
              </span>
              <span />
            </span>
          </span>
        </span>
      </button>
      {flipped ? <Answer start={written + 0.9} onAnswer={onAnswer} /> : <span className="inv-answer-space" />}
    </div>
  );
}

/**
 * The invitation a guest's link opens with. It plays once; a tap shows it
 * finished. `still` draws only how it looks, for the picker's small pictures.
 * Without `onAnswer` (a preview) its button does nothing. To play it again,
 * give it a new `key`. `inPage` is for a page with a title of its own.
 */
export function Invitation({
  card,
  still,
  inPage = still,
  onAnswer,
}: {
  card: Shown;
  still?: boolean;
  inPage?: boolean;
  onAnswer?: () => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(!!still);

  useEffect(() => {
    let gone = false;
    if (!still) void loadArt().then(() => !gone && setReady(true));
    return () => {
      gone = true;
    };
  }, [still]);

  function finish(event: MouseEvent) {
    if (still || (event.target as Element).closest(".inv-answer")) return;
    if (stage.current) settle(stage.current);
  }

  const View = opensOnTap(card.design) ? Closed : card.design.endsWith("postcard") ? Postcard : null;
  return (
    // Only a shortcut for impatient taps: with a keyboard the button is there to press from the start.
    <div
      ref={stage}
      role="presentation"
      className={`inv-stage ${script.variable} ${pen.variable}${still ? " inv-still" : ""}`}
      data-design={card.design}
      onClick={finish}
    >
      <InPage value={!!inPage}>
        {ready &&
          (View ? (
            <View card={card} still={still} onAnswer={onAnswer} />
          ) : (
            <Opened card={card} start={0.3} still={still} onAnswer={onAnswer} />
          ))}
      </InPage>
    </div>
  );
}
