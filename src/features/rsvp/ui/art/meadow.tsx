"use client";

import { smoothLine } from "@/shared/appearance/vine-lines";

import { Blooms, LeavesAlong, Stem } from "./growth";
import { stalk, STALKS } from "./meadow-stalks";

const MEADOW = { width: 540, height: 300 };

const GRASS = [12, 48, 60, 104, 118, 150, 204, 216, 258, 310, 322, 362, 410, 424, 462, 508];

/** Flowers that grow from the bottom of the screen, as wide as it is. */
export const Meadow = ({ start }: { start: number }) => (
  <div className="inv-meadow">
    {[-3, -2, -1, 0, 1, 2, 3].map((tile) => (
      <div key={tile} style={{ left: `${tile * 99}%` }}>
        <svg viewBox="0 0 540 300" aria-hidden="true">
          {GRASS.map((x, index) => (
            <Stem
              key={x}
              d={`M${x},304Q${x + (index % 2 ? 5 : -4)},${276 - (index % 3) * 9} ${x + (index % 2 ? 15 : -13)},${258 - (index % 4) * 9}`}
              start={start + (index % 5) * 0.12}
              lasts={0.7}
              width={1.3}
            />
          ))}
          {STALKS.map(([x, tall, lean], index) => (
            <Stem
              key={x}
              d={smoothLine(stalk(x, tall, lean)).d}
              start={start + 0.2 + (index % 4) * 0.22}
              lasts={1.5}
              width={1.8}
            />
          ))}
        </svg>
        {STALKS.map(([x, tall, lean, bloom, wide, leaves], index) => {
          const growth = { ...MEADOW, start: start + 0.2 + (index % 4) * 0.22, lasts: 1.5 };
          return (
            <div key={x}>
              <LeavesAlong points={stalk(x, tall, lean)} leaves={leaves} {...growth} />
              <Blooms blooms={[[bloom, x + lean, 304 - tall, wide, 0.85]]} {...growth} />
            </div>
          );
        })}
      </div>
    ))}
  </div>
);
