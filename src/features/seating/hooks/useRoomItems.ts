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
import type { ChangeRoom } from "./useTableSpots";

interface Saved {
  change_id: number | null;
}
type SavedFeature = Saved & { feature: PlanFeature };

/** Saves the room's size and the items in it (the bar, the dance floor and so on). */
export function useRoomItems(
  { tables, reload }: LoadedSeating,
  { room, positions, features }: RoomLayout,
  changeRoom: ChangeRoom,
) {
  const sayUndo = useUndoChange(reload);
  const show = (shown: PlanFeature) =>
    changeRoom((data) => ({
      ...data,
      features: data.features.map((feature) => (feature.id === shown.id ? shown : feature)),
    }));

  /** Someone else deleted the item meanwhile: the plan loads again without it. */
  const refused = (failure: unknown): never => {
    if (failedWith(failure, "roomItemNotFound")) reload();
    throw failure;
  };

  return {
    /** Shown at once, and put back when it can't be saved. */
    async save(feature: PlanFeature, changes: Partial<PlanFeature>, message: string) {
      show({ ...feature, ...changes });
      const result = await api<SavedFeature>(`/api/v1/room/features/${feature.id}`, {
        method: "PATCH",
        body: changes,
      }).catch((failure: unknown) => {
        show(feature);
        return refused(failure);
      });
      show(result.feature);
      sayUndo(message, result.change_id);
    },

    async add(kind: string): Promise<PlanFeature> {
      const size = newFeatureSize(kind, room);
      const at = spotForFeature({ kind, ...size }, { room, tables, positions, features });
      const result = await api<SavedFeature>("/api/v1/room/features", {
        method: "POST",
        body: { kind, ...size, ...at },
      });
      changeRoom((data) => ({ ...data, features: [...data.features, result.feature] }));
      sayUndo(t("{item} added to the room.", { item: kindName(kind) }), result.change_id);
      return result.feature;
    },

    async remove(feature: PlanFeature) {
      const result = await api<Saved>(`/api/v1/room/features/${feature.id}`, { method: "DELETE" }).catch(refused);
      changeRoom((data) => ({ ...data, features: data.features.filter(({ id }) => id !== feature.id) }));
      sayUndo(t("{item} removed from the room.", { item: featureName(feature) }), result.change_id);
    },

    async resize(size: Room) {
      const result = await api<RoomPlanData & Saved>("/api/v1/room", { method: "PUT", body: size });
      changeRoom(() => result);
      sayUndo(t("Room size saved."), result.change_id);
    },
  };
}
