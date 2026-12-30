"use client";

import { api } from "@/shared/client/api";
import { failedWith } from "@/shared/client/error-text";
import { useUndoChange } from "@/shared/hooks/useUndo";
import { t } from "@/shared/i18n";

import { spotForFeature } from "../model/room/feature-spot";
import { featureName, kindName, newFeatureSize } from "../model/room/features";
import type { PlanFeature, Room, RoomPlanData } from "../model/room/types";
import type { LoadedSeating } from "./useSeating";
import type { RoomLayout } from "./useRoomLayout";
import { useUnconfirmed } from "./useSaveQueue";
import type { Saving } from "./useTableSpots";

interface Saved {
  change_id: number | null;
}
type SavedFeature = Saved & { feature: PlanFeature };

const withRows = (data: RoomPlanData, rows: PlanFeature[]): RoomPlanData => {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return { ...data, features: data.features.map((feature) => byId.get(feature.id) ?? feature) };
};

/** Saves the room's size and the items in it (the bar, the dance floor and so on). */
export function useRoomItems(
  { tables, reload }: LoadedSeating,
  { room, spots, resting }: RoomLayout,
  sizeIsSaved: boolean,
  { changeRoom, queue }: Saving,
) {
  const sayUndo = useUndoChange(reload);
  const show = (rows: PlanFeature[]) => changeRoom((data) => withRows(data, rows));
  const unconfirmed = useUnconfirmed(show);
  const say = (message: string, changeId: number | null) => {
    if (!queue.justFailed()) sayUndo(message, changeId);
  };

  /** Someone else deleted the item meanwhile: the plan loads again without it. */
  const refused = (failure: unknown): never => {
    if (failedWith(failure, "roomItemNotFound")) queue.afterAll(reload);
    throw failure;
  };

  return {
    /** Shown at once, and put back when it can't be saved. */
    async save(feature: PlanFeature, changes: Partial<PlanFeature>, message: string) {
      const settle = unconfirmed([feature]);
      show([{ ...feature, ...changes }]);
      const send = () =>
        api<SavedFeature>(`/api/v1/room/features/${feature.id}`, { method: "PATCH", body: changes, keepalive: true });
      const result = await queue.inTurn(send).catch((failure: unknown) => {
        settle([]);
        return refused(failure);
      });
      settle([result.feature]);
      say(message, result.change_id);
    },

    /** Put in the room that is shown, so its size is saved with it when none is yet. */
    async add(kind: string): Promise<PlanFeature> {
      const size = newFeatureSize(kind, room);
      const at = spotForFeature({ kind, ...size }, { room, tables, positions: spots, features: resting.features });
      const body = { kind, ...size, ...at, ...(!sizeIsSaved && { room }) };
      const result = await queue.inTurn(() =>
        api<SavedFeature & { room: Room | null }>("/api/v1/room/features", { method: "POST", body }),
      );
      changeRoom((data) => ({
        ...data,
        ...(result.room && { ...result.room, saved: true }),
        features: [...data.features, result.feature],
      }));
      say(t("{item} added to the room.", { item: kindName(kind) }), result.change_id);
      return result.feature;
    },

    async remove(feature: PlanFeature) {
      const send = () => api<Saved>(`/api/v1/room/features/${feature.id}`, { method: "DELETE" });
      const result = await queue.inTurn(send).catch(refused);
      changeRoom((data) => ({ ...data, features: data.features.filter(({ id }) => id !== feature.id) }));
      say(t("{item} removed from the room.", { item: featureName(feature) }), result.change_id);
    },

    /** What had to move with the walls comes back with the tables, which load again. */
    async resize(size: Room) {
      const result = await queue.inTurn(() => api<RoomPlanData & Saved>("/api/v1/room", { method: "PUT", body: size }));
      changeRoom(() => result);
      queue.afterAll(reload);
      say(t("Room size saved."), result.change_id);
    },
  };
}
