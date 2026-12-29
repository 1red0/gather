import { z } from "zod";

import { REFUSALS } from "../refusals";
import {
  INVITATION_DESIGNS,
  LETTERINGS,
  LOOKS,
  MATERIALS,
  MAX_COUPLE_NAMES,
  MAX_INVITATION_MESSAGE,
  PALETTES,
} from "../enums";
import { optionalText } from "./fields";

export const paletteSchema = z.strictObject({ palette: z.enum(PALETTES) });

export const lookSchema = z.strictObject({ look: z.enum(LOOKS) });

export const letteringSchema = z.strictObject({ lettering: z.enum(LETTERINGS) });

export const materialSchema = z.strictObject({ material: z.enum(MATERIALS) });

/** What RSVP links open with, replaced as a whole. Without a design they open the form. */
export const invitationSchema = z
  .strictObject({
    design: z.enum(INVITATION_DESIGNS).nullable(),
    names: optionalText.pipe(z.string().max(MAX_COUPLE_NAMES).nullable()),
    message: optionalText.pipe(z.string().max(MAX_INVITATION_MESSAGE).nullable()),
  })
  .refine((value) => value.design === null || value.names !== null, {
    path: ["names"],
    error: REFUSALS.namesNeeded,
  });

export type InvitationInput = z.infer<typeof invitationSchema>;
