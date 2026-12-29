"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
  type ReactNode,
  type SetStateAction,
} from "react";

import { api, type ApiRecord } from "@/lib/client/api";
import { choiceLabel } from "@/lib/client/resources";
import {
  FEATURE_KINDS,
  FEATURE_SIZES,
  isUnlabelled,
  SNAP,
  arrangeTables,
  chairOffsets,
  clampToRoom,
  featureHalfExtent,
  featureName,
  featuresOutside,
  findClashes,
  layoutTables,
  planBounds,
  roomFor,
  snap,
  spotForFeature,
  tableHalfExtent,
  tableShape,
  tableSize,
  type PlanFeature,
  type PlanTable,
  type Point,
  type Room,
  type RoomPlanData,
  type TableShape,
} from "@/lib/client/room-plan";
import { seatsFor, tableNumber, tableTitle, type Party } from "@/lib/client/seating";
import { undoChange } from "@/lib/client/undo";
import { locale, t, tn, tServer } from "@/lib/i18n";

import { NavIcon } from "./Icons";
import { useToast } from "./Toast";

const kindName = (kind: string) => featureName({ kind, label: null });

/** Zoom steps; 100% shows the whole room in the space the screen has. */
const ZOOMS = [1, 1.5, 2, 3, 4] as const;
/** Table numbers never get smaller than this on screen, in pixels. */
const MIN_LABEL_PX = 11;
// Room kept around the walls for the size labels, in screen pixels.
const DIMENSION_ROOM_PX = 30;
/** The server's answer when the table was deleted meanwhile. */
const TABLE_GONE = "Table not found";
const fmt = (value: number) => new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 }).format(value);

type ItemType = "table" | "feature";
type Selection = { type: ItemType; id: number } | null;
interface TableChange {
  id: number;
  x: number;
  y: number;
  rotation?: number;
  shape?: TableShape | null;
}

interface Drag {
  type: ItemType;
  id: number;
  pointerId: number;
  start: Point;
  origin: Point;
  half: Point;
  moved: boolean;
  /** Where the item is now (kept here too: pointerup can come before React re-renders). */
  at: Point | null;
}

interface KeyMove {
  type: ItemType;
  id: number;
  at: Point;
  timer: number;
}

interface RoomPlanProps {
  tables: ApiRecord[];
  guests: ApiRecord[];
  parties: Party[];
  canEdit: boolean;
  selectedParty: Party | null;
  busy: boolean;
  reloadKey: number;
  onSeat: (holderId: number, tableId: number) => void;
  setTables: Dispatch<SetStateAction<ApiRecord[] | null>>;
  onEditTable: (table: ApiRecord) => void;
  onReload: () => void;
}

/** Loads the room, then shows the plan. */
export function RoomPlan(props: RoomPlanProps) {
  const showToast = useToast();
  const [data, setData] = useState<RoomPlanData | null>(null);
  const { reloadKey } = props;

  useEffect(() => {
    let cancelled = false;
    api<RoomPlanData>("/api/v1/room")
      .then((loaded) => !cancelled && setData(loaded))
      .catch(
        (error) =>
          !cancelled && showToast(tServer((error as Error).message) || t("Could not load the room plan."), true),
      );
    return () => {
      cancelled = true;
    };
  }, [reloadKey, showToast]);

  if (!data) return <div className="room-plan is-loading" aria-busy="true" />;
  return <RoomPlanView {...props} data={data} setData={setData} />;
}

function RoomPlanView({
  data,
  setData,
  tables,
  guests,
  parties,
  canEdit,
  selectedParty,
  busy,
  reloadKey,
  onSeat,
  setTables,
  onEditTable,
  onReload,
}: RoomPlanProps & { data: RoomPlanData; setData: Dispatch<SetStateAction<RoomPlanData | null>> }) {
  const showToast = useToast();
  const [selection, setSelection] = useState<Selection>(null);
  // The item being dragged or nudged, where it is now (saved when let go).
  const [moving, setMoving] = useState<{ type: ItemType; id: number; at: Point } | null>(null);
  const [dropTable, setDropTable] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [sizing, setSizing] = useState<{ width: string; length: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [canvasWidth, setCanvasWidth] = useState(0);
  const [screenHeight, setScreenHeight] = useState(800);
  const svgRef = useRef<SVGSVGElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const drag = useRef<Drag | null>(null);
  // Arrow-key moves are saved once the keys stop.
  const keyMove = useRef<KeyMove | null>(null);
  const flushKeyMove = useRef<() => void>(() => {});

  // The plan fits the space it has: the box's width, and most of the screen's height.
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const measure = () => {
      setCanvasWidth(canvas.clientWidth);
      setScreenHeight(window.innerHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [data]);

  // Touch: a finger on a table or item drags it instead of scrolling the page
  // (CSS touch-action is not applied to SVG shapes everywhere). Elsewhere the page scrolls.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !canEdit) return;
    const onTouchStart = (event: TouchEvent) => {
      const target = event.target as Element | null;
      if (event.touches.length === 1 && target?.closest(".room-table, .room-feature")) event.preventDefault();
    };
    svg.addEventListener("touchstart", onTouchStart, { passive: false });
    return () => svg.removeEventListener("touchstart", onTouchStart);
  }, [canEdit, data]);

  // A pending arrow-key move is saved, not lost, when the plan closes.
  useEffect(() => () => flushKeyMove.current(), []);

  // The selected table or item stays in sight next to its panel: on a phone the
  // page scrolls it above the sheet; on a computer the panel moves to the other
  // side when it would cover it. Opened with the keyboard, the panel takes focus.
  const [panelLeft, setPanelLeft] = useState(false);
  const focusPanel = useRef(false);
  useEffect(() => {
    const panel = panelRef.current;
    if (!selection || !panel) return;
    const item = svgRef.current?.querySelector(`[data-item="${selection.type}-${selection.id}"]`);
    const itemBox = item?.getBoundingClientRect();
    const panelBox = panel.getBoundingClientRect();
    const style = getComputedStyle(panel);
    if (itemBox && style.position === "fixed") {
      // Where the sheet's top will be once it has slid in.
      const sheetTop = window.innerHeight - (Number.parseFloat(style.bottom) || 0) - panel.offsetHeight;
      const hidden = itemBox.bottom + 12 - sheetTop;
      if (hidden > 0) window.scrollBy({ top: hidden, behavior: "smooth" });
    } else if (itemBox) {
      const covers =
        itemBox.right > panelBox.left &&
        itemBox.left < panelBox.right &&
        itemBox.bottom > panelBox.top &&
        itemBox.top < panelBox.bottom;
      if (covers) setPanelLeft((left) => !left);
    }
    if (focusPanel.current) {
      focusPanel.current = false;
      panel.focus({ preventScroll: true });
    }
  }, [selection]);

  // On a phone the plan comes into view when it opens.
  useEffect(() => {
    if (window.innerWidth <= 860) canvasRef.current?.closest(".room-plan")?.scrollIntoView?.({ block: "start" });
  }, []);

  const planTables = tables as unknown as PlanTable[];
  const room = useMemo(() => roomFor(data, planTables), [data, planTables]);
  const features = useMemo(() => {
    const list = data.features;
    if (moving?.type !== "feature") return list;
    return list.map((feature) => (feature.id === moving.id ? { ...feature, x: moving.at.x, y: moving.at.y } : feature));
  }, [data, moving]);
  const layout = useMemo(() => layoutTables(planTables, room, data.features), [planTables, room, data]);
  const positions = useMemo(() => {
    const map = new Map<number, Point>(layout);
    if (moving?.type === "table") map.set(moving.id, moving.at);
    return map;
  }, [layout, moving]);
  const clashes = useMemo(
    () => findClashes(planTables, positions, room, features),
    [planTables, positions, room, features],
  );
  const outside = useMemo(() => featuresOutside(features, room), [features, room]);
  const unplaced = [...layout.values()].filter((spot) => !spot.placed).length;

  const offerUndo = useCallback(
    (message: string, changeId: number | null) => {
      showToast(
        message,
        false,
        changeId == null
          ? undefined
          : {
              label: t("Undo"),
              onClick: async () => {
                try {
                  await undoChange(changeId);
                  showToast(t("Change undone."));
                  onReload();
                } catch (error) {
                  showToast(tServer((error as Error).message) || t("Could not undo this change."), true);
                }
              },
            },
      );
    },
    [onReload, showToast],
  );

  const selectedTable =
    selection?.type === "table" ? (tables.find((table) => table.id === selection.id) ?? null) : null;
  const selectedFeature =
    selection?.type === "feature" ? (data.features.find((feature) => feature.id === selection.id) ?? null) : null;
  const seatsTaken = (tableId: number) => seatsFor(guests.filter((guest) => guest.table_id === tableId));
  const freeSeats = (table: ApiRecord) => Number(table.capacity) - seatsTaken(table.id);

  /**
   * Saves table spots, shown at once. Tables not placed yet are saved where
   * they stand, and the room's suggested size with them, so nothing jumps
   * around afterwards. Only the tables this save touches are put back if it fails.
   * When some were deleted meanwhile, the rest are saved and the plan reloads.
   */
  async function saveTables(changes: TableChange[], message: string) {
    const byId = new Map(changes.map((change) => [change.id, change]));
    const loose = [...layout.entries()]
      .filter(([id, spot]) => !spot.placed && !byId.has(id))
      .map(([id, spot]) => ({ id, x: spot.x, y: spot.y }));
    const body = [...changes, ...loose];
    const touched = new Map(body.map((change) => [change.id, change]));
    const previous = new Map(tables.filter((table) => touched.has(table.id)).map((table) => [table.id, table]));
    const patch = (table: ApiRecord, change: TableChange): ApiRecord => ({
      ...table,
      plan_x: change.x,
      plan_y: change.y,
      ...(change.rotation !== undefined ? { plan_rotation: change.rotation } : {}),
      ...(change.shape !== undefined ? { plan_shape: change.shape } : {}),
    });
    setTables(
      (current) =>
        current && current.map((table) => (touched.has(table.id) ? patch(table, touched.get(table.id)!) : table)),
    );
    const saveRoom = data.saved ? undefined : { width: room.width, length: room.length };
    try {
      const result = await api<{ tables: ApiRecord[]; change_id: number | null }>("/api/v1/room/tables", {
        method: "PUT",
        body: { tables: body, ...(saveRoom ? { room: saveRoom } : {}) },
      });
      const saved = new Map(result.tables.map((row) => [row.id, row]));
      setTables(
        (current) =>
          current && current.map((table) => (saved.has(table.id) ? { ...table, ...saved.get(table.id) } : table)),
      );
      if (saveRoom) setData((current) => current && { ...current, ...saveRoom, saved: true });
      if (changes.some((change) => saved.has(change.id))) offerUndo(message, result.change_id);
      else showToast(tServer(TABLE_GONE), true);
      if (body.some((change) => !saved.has(change.id))) onReload();
    } catch (error) {
      const reason = (error as Error).message;
      setTables((current) => current && current.map((table) => previous.get(table.id) ?? table));
      showToast(tServer(reason) || t("Could not save the room plan."), true);
      if (reason === TABLE_GONE) onReload();
    }
  }

  async function saveFeature(id: number, changes: Partial<PlanFeature>, message: string) {
    const previous = data.features.find((feature) => feature.id === id);
    const update = (fn: (feature: PlanFeature) => PlanFeature) =>
      setData(
        (current) =>
          current && {
            ...current,
            features: current.features.map((feature) => (feature.id === id ? fn(feature) : feature)),
          },
      );
    update((feature) => ({ ...feature, ...changes }));
    try {
      const result = await api<{ feature: PlanFeature; change_id: number | null }>(`/api/v1/room/features/${id}`, {
        method: "PATCH",
        body: changes,
      });
      update(() => result.feature);
      offerUndo(message, result.change_id);
    } catch (error) {
      if (previous) update(() => previous);
      showToast(tServer((error as Error).message) || t("Could not save the room plan."), true);
    }
  }

  async function addFeature(kind: string) {
    const size = FEATURE_SIZES[kind] ?? FEATURE_SIZES.other;
    const fitted = { width: Math.min(size.width, room.width), length: Math.min(size.length, room.length) };
    const at = spotForFeature(fitted, room, planTables, positions, features, kind);
    setSaving(true);
    try {
      const result = await api<{ feature: PlanFeature; change_id: number | null }>("/api/v1/room/features", {
        method: "POST",
        body: { kind, ...fitted, x: at.x, y: at.y },
      });
      setData((current) => current && { ...current, features: [...current.features, result.feature] });
      setSelection({ type: "feature", id: result.feature.id });
      offerUndo(t("{item} added to the room.", { item: kindName(kind) }), result.change_id);
    } catch (error) {
      showToast(tServer((error as Error).message) || t("Could not save the room plan."), true);
    } finally {
      setSaving(false);
    }
  }

  async function deleteFeature(feature: PlanFeature) {
    try {
      const result = await api<{ change_id: number | null }>(`/api/v1/room/features/${feature.id}`, {
        method: "DELETE",
      });
      setData(
        (current) => current && { ...current, features: current.features.filter((item) => item.id !== feature.id) },
      );
      setSelection(null);
      offerUndo(t("{item} removed from the room.", { item: featureName(feature) }), result.change_id);
    } catch (error) {
      showToast(tServer((error as Error).message) || t("Could not save the room plan."), true);
    }
  }

  async function saveRoomSize(width: number, length: number) {
    setSaving(true);
    try {
      const result = await api<RoomPlanData & { change_id: number | null }>("/api/v1/room", {
        method: "PUT",
        body: { width, length },
      });
      setData(result);
      setSizing(null);
      offerUndo(t("Room size saved."), result.change_id);
    } catch (error) {
      showToast(tServer((error as Error).message) || t("Could not save the room plan."), true);
    } finally {
      setSaving(false);
    }
  }

  async function arrange() {
    setSaving(true);
    try {
      const spots = arrangeTables(planTables, room, data.features);
      const misses = spots.filter((spot) => !spot.fits).length;
      const message = misses
        ? `${t("Tables arranged.")} ${tn(misses, "{n} table doesn't fit: make the room bigger.", "{n} tables don't fit: make the room bigger.")}`
        : t("Tables arranged.");
      await saveTables(
        spots.map(({ id, x, y, rotation }) => ({ id, x, y, rotation })),
        message,
      );
    } finally {
      setSaving(false);
    }
  }

  // ---- Moving tables and room items ----------------------------------------------------------

  // What the plan shows: the room, and anything left outside its walls.
  const bounds = planBounds(planTables, positions, features, room);
  // The margin holds the room's size labels: at least DIMENSION_ROOM_PX on screen, whatever the zoom.
  const baseMargin = Math.max(1.2, Math.max(room.width, room.length) / 25);
  const phone = typeof window !== "undefined" && window.innerWidth <= 860;
  const fitHeight = Math.max(180, phone ? screenHeight - 150 : screenHeight * 0.62);
  const fitWidthFor = (width: number, height: number) =>
    Math.max(120, Math.min(canvasWidth || 320, (fitHeight * width) / height));
  const contentWidth = bounds.right - bounds.left;
  const contentHeight = bounds.bottom - bounds.top;
  const roughPx =
    (fitWidthFor(contentWidth + baseMargin * 2, contentHeight + baseMargin * 2) * zoom) /
    (contentWidth + baseMargin * 2);
  const margin = Math.max(baseMargin, DIMENSION_ROOM_PX / roughPx);
  const view = {
    x: bounds.left - margin,
    y: bounds.top - margin,
    width: bounds.right - bounds.left + margin * 2,
    height: bounds.bottom - bounds.top + margin * 2,
  };
  // 100% fits the whole plan in the box's width and most of the screen's height.
  // On a phone: the height left between the top bar and the tab bar.
  const fitWidth = fitWidthFor(view.width, view.height);
  const svgWidth = fitWidth * zoom;
  const pxPerMetre = svgWidth / view.width;
  const minLabel = MIN_LABEL_PX / pxPerMetre;
  const gridStep = Math.max(room.width, room.length) > 60 ? 5 : 1;
  const dimensionSize = 12 / pxPerMetre;
  // Size labels sit halfway between the walls and the plan's edge (or 1.2 em off the wall when the
  // plan reaches further, with tables left outside).
  const dimensionGap = Math.min(margin / 2, dimensionSize * 1.2);
  const clashCount = clashes.size + outside.size;
  const zoomIndex = ZOOMS.indexOf(zoom as (typeof ZOOMS)[number]);

  const toPlan = (event: { clientX: number; clientY: number }): Point => {
    const matrix = svgRef.current?.getScreenCTM();
    if (!matrix) return { x: 0, y: 0 };
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x: point.x, y: point.y };
  };

  const halfOf = (type: ItemType, id: number): Point => {
    if (type === "table") {
      const table = planTables.find((item) => item.id === id);
      return table ? tableHalfExtent(table) : { x: 0, y: 0 };
    }
    const feature = data.features.find((item) => item.id === id);
    return feature ? featureHalfExtent(feature) : { x: 0, y: 0 };
  };

  const saveMove = (type: ItemType, id: number, at: Point) => {
    if (type === "table") {
      const table = tables.find((item) => item.id === id);
      void saveTables([{ id, x: at.x, y: at.y }], t("{table} moved.", { table: table ? tableTitle(table) : "" }));
    } else {
      const feature = data.features.find((item) => item.id === id);
      void saveFeature(id, { x: at.x, y: at.y }, t("{item} moved.", { item: feature ? featureName(feature) : "" }));
    }
  };

  const toggle = (type: ItemType, id: number) =>
    setSelection((selected) => (selected?.type === type && selected.id === id ? null : { type, id }));

  const startDrag = (event: PointerEvent, type: ItemType, id: number, origin: Point) => {
    if (!canEdit || event.button !== 0) return;
    event.stopPropagation();
    flushKeyMove.current();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = {
      type,
      id,
      pointerId: event.pointerId,
      start: toPlan(event),
      origin,
      half: halfOf(type, id),
      moved: false,
      at: null,
    };
  };

  const moveDrag = (event: PointerEvent) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const point = toPlan(event);
    const dx = point.x - current.start.x;
    const dy = point.y - current.start.y;
    // A small wobble is still a tap.
    if (!current.moved && Math.hypot(dx, dy) < 6 / pxPerMetre) return;
    current.moved = true;
    current.at = clampToRoom({ x: snap(current.origin.x + dx), y: snap(current.origin.y + dy) }, current.half, room);
    setMoving({ type: current.type, id: current.id, at: current.at });
  };

  const endDrag = (event: PointerEvent) => {
    const current = drag.current;
    if (!current) {
      // A tap on the empty floor clears the selection.
      const target = event.target as Element;
      if (target === svgRef.current || target.classList.contains("room-floor")) setSelection(null);
      return;
    }
    if (current.pointerId !== event.pointerId) return;
    drag.current = null;
    setMoving(null);
    if (!current.moved || !current.at) {
      toggle(current.type, current.id);
      return;
    }
    // A drag only moves: the sheet on a phone would hide where the table landed.
    if (current.at.x !== current.origin.x || current.at.y !== current.origin.y)
      saveMove(current.type, current.id, current.at);
  };

  const cancelDrag = () => {
    drag.current = null;
    setMoving(null);
  };

  // Saves an arrow-key move at once (another item is being moved, or the plan closes).
  const flushPending = () => {
    const pending = keyMove.current;
    if (!pending) return;
    window.clearTimeout(pending.timer);
    keyMove.current = null;
    setMoving((current) => (current?.type === pending.type && current.id === pending.id ? null : current));
    saveMove(pending.type, pending.id, pending.at);
  };
  useEffect(() => {
    flushKeyMove.current = flushPending;
  });

  /** Arrow keys nudge the focused table or item (Shift: a whole metre); Enter selects it. */
  const onItemKey = (event: KeyboardEvent, type: ItemType, id: number, origin: Point) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      focusPanel.current = true;
      toggle(type, id);
      return;
    }
    if (event.key === "Escape") {
      setSelection(null);
      return;
    }
    const step = event.shiftKey ? 1 : SNAP;
    const moves: Record<string, Point> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    const move = moves[event.key];
    if (!move || !canEdit) return;
    event.preventDefault();
    let pending = keyMove.current;
    if (pending && (pending.type !== type || pending.id !== id)) {
      flushKeyMove.current();
      pending = null;
    }
    const from = pending?.at ?? origin;
    // Only the arrow's direction moves (the other one keeps its exact value).
    const next = { x: move.x ? snap(from.x + move.x) : from.x, y: move.y ? snap(from.y + move.y) : from.y };
    const at = clampToRoom(next, halfOf(type, id), room);
    if (pending) window.clearTimeout(pending.timer);
    setMoving({ type, id, at });
    keyMove.current = { type, id, at, timer: window.setTimeout(() => flushKeyMove.current(), 600) };
  };

  /** Viewers select with a click; so do screen readers, whose clicks come without a pointer. */
  const onItemClick = (event: MouseEvent, type: ItemType, id: number) => {
    if (!canEdit || event.detail === 0) {
      event.stopPropagation();
      toggle(type, id);
    }
  };

  // Guests dragged from the list onto a table in the plan.
  const tableDropProps = (table: ApiRecord) =>
    canEdit
      ? {
          onDragOver: (event: DragEvent) => {
            event.preventDefault();
            if (dropTable !== table.id) setDropTable(table.id);
          },
          onDragLeave: () => setDropTable((current) => (current === table.id ? null : current)),
          onDrop: (event: DragEvent) => {
            event.preventDefault();
            setDropTable(null);
            const holderId = Number(event.dataTransfer.getData("text/plain"));
            if (holderId) onSeat(holderId, table.id);
          },
        }
      : {};

  const turnTable = (table: ApiRecord, by: number) => {
    const at = positions.get(table.id);
    if (!at) return;
    const rotation = (((Number(table.plan_rotation ?? 0) + by) % 360) + 360) % 360;
    const fitted = clampToRoom(at, tableHalfExtent(table as unknown as PlanTable, rotation), room);
    void saveTables(
      [{ id: table.id, x: fitted.x, y: fitted.y, rotation }],
      t("{table} turned.", { table: tableTitle(table) }),
    );
  };

  const reshapeTable = (table: ApiRecord, shape: TableShape) => {
    const at = positions.get(table.id);
    if (!at) return;
    const fitted = clampToRoom(at, tableHalfExtent({ ...(table as unknown as PlanTable), plan_shape: shape }), room);
    void saveTables(
      [{ id: table.id, x: fitted.x, y: fitted.y, shape }],
      t("{table} is now {shape}.", { table: tableTitle(table), shape: shape === "round" ? t("round") : t("long") }),
    );
  };

  return (
    <div className="room-plan">
      <div className="room-toolbar no-print">
        {canEdit && (
          <>
            <label className="visually-hidden" htmlFor="room-add">
              {t("Add to the room")}
            </label>
            <select
              id="room-add"
              value=""
              disabled={saving}
              onChange={(event) => {
                if (event.target.value) void addFeature(event.target.value);
              }}
            >
              <option value="">{t("+ Add to the room…")}</option>
              {FEATURE_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {kindName(kind)}
                </option>
              ))}
            </select>
            <button
              className="button button-secondary"
              type="button"
              aria-expanded={sizing !== null}
              onClick={() =>
                setSizing((current) => (current ? null : { width: String(room.width), length: String(room.length) }))
              }
            >
              {t("Room size")}
            </button>
            <button
              className="button button-secondary"
              type="button"
              disabled={saving || tables.length === 0}
              onClick={arrange}
            >
              {t("Arrange tables")}
            </button>
          </>
        )}
        <span className="room-zoom" role="group" aria-label={t("Zoom")}>
          <button
            type="button"
            className="icon-button"
            aria-label={t("Zoom out")}
            disabled={zoomIndex <= 0}
            onClick={() => setZoom(ZOOMS[Math.max(0, zoomIndex - 1)])}
          >
            −
          </button>
          <button
            type="button"
            className="room-zoom-level"
            title={t("Fit the room")}
            aria-label={t("Fit the room")}
            disabled={zoom === 1}
            onClick={() => setZoom(1)}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={t("Zoom in")}
            disabled={zoomIndex >= ZOOMS.length - 1}
            onClick={() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, zoomIndex + 1)])}
          >
            +
          </button>
        </span>
      </div>

      {sizing && canEdit && (
        <form
          className="room-size-form no-print"
          onSubmit={(event) => {
            event.preventDefault();
            const width = Number(sizing.width.replace(",", "."));
            const length = Number(sizing.length.replace(",", "."));
            if (!(width >= 3 && width <= 200 && length >= 3 && length <= 200)) {
              showToast(t("The room must be between 3 and 200 metres on each side."), true);
              return;
            }
            void saveRoomSize(width, length);
          }}
        >
          <label>
            <span>{t("Width (m)")}</span>
            <input
              inputMode="decimal"
              value={sizing.width}
              onChange={(event) => setSizing({ ...sizing, width: event.target.value })}
            />
          </label>
          <span aria-hidden="true">×</span>
          <label>
            <span>{t("Length (m)")}</span>
            <input
              inputMode="decimal"
              value={sizing.length}
              onChange={(event) => setSizing({ ...sizing, length: event.target.value })}
            />
          </label>
          <button className="button button-primary" type="submit" disabled={saving}>
            {t("Save")}
          </button>
          <button className="button button-secondary" type="button" onClick={() => setSizing(null)}>
            {t("Cancel")}
          </button>
        </form>
      )}

      <p className="room-status" aria-live="polite">
        {t("Room {width} × {length} m", { width: fmt(room.width), length: fmt(room.length) })}
        {!data.saved && canEdit && ` · ${t("size not set yet")}`}
        {unplaced > 0 && canEdit && ` · ${tn(unplaced, "{n} table not placed yet", "{n} tables not placed yet")}`}
        {clashCount > 0 && canEdit && (
          <strong className="room-warning">
            {" · "}
            {clashes.size > 0 &&
              tn(clashes.size, "{n} table overlaps or sticks out", "{n} tables overlap or stick out")}
            {clashes.size > 0 && outside.size > 0 && ", "}
            {outside.size > 0 && tn(outside.size, "{n} room item sticks out", "{n} room items stick out")}
          </strong>
        )}
      </p>

      <div className="room-stage">
        <div className="room-canvas" ref={canvasRef}>
          <svg
            ref={svgRef}
            className={`room-svg${canEdit ? " is-editable" : ""}`}
            viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}
            width={svgWidth}
            height={(svgWidth * view.height) / view.width}
            role="group"
            aria-label={t("Room plan")}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={cancelDrag}
          >
            <defs>
              <pattern id="room-grid" width={gridStep} height={gridStep} patternUnits="userSpaceOnUse">
                <path
                  d={`M ${gridStep} 0 L 0 0 0 ${gridStep}`}
                  className="room-grid-line"
                  vectorEffect="non-scaling-stroke"
                />
              </pattern>
            </defs>
            <rect className="room-floor" x={0} y={0} width={room.width} height={room.length} />
            <rect
              className="room-grid"
              x={0}
              y={0}
              width={room.width}
              height={room.length}
              fill="url(#room-grid)"
              pointerEvents="none"
            />
            <rect
              className="room-walls"
              x={0}
              y={0}
              width={room.width}
              height={room.length}
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
            <PlanText
              className="room-dimension"
              x={room.width / 2}
              y={-dimensionGap}
              size={dimensionSize}
            >{`${fmt(room.width)} m`}</PlanText>
            <PlanText
              className="room-dimension"
              x={-dimensionGap}
              y={room.length / 2}
              size={dimensionSize}
              rotate={-90}
            >{`${fmt(room.length)} m`}</PlanText>

            {features.map((feature) => {
              const selected = selection?.type === "feature" && selection.id === feature.id;
              const name = featureName(feature);
              const turned = feature.rotation % 180 === 90;
              const across = turned ? feature.length : feature.width;
              const deep = turned ? feature.width : feature.length;
              const sideways = deep > across * 1.6 && across < 1.6;
              const along = sideways ? deep : across;
              // Item names may go a little smaller than table numbers before they are cut short.
              const fontSize = Math.max(
                minLabel * 0.82,
                Math.min(0.55, (along * 0.9) / Math.max(3, name.length * 0.6), (sideways ? across : deep) * 0.5),
              );
              // Zoomed out, a name longer than its item is cut short (the full name is in the tooltip
              // and the panel); on an item too thin for any text, no label.
              const fitsChars = Math.floor((along * 0.94) / (fontSize * 0.56));
              const thick = (sideways ? across : deep) >= fontSize * 1.1;
              const label =
                isUnlabelled(feature.kind) || !thick || fitsChars < 2
                  ? ""
                  : name.length <= fitsChars
                    ? name
                    : `${name.slice(0, Math.max(1, fitsChars - 1)).trimEnd()}…`;
              const at = { x: feature.x, y: feature.y };
              return (
                <g
                  key={`feature-${feature.id}`}
                  data-item={`feature-${feature.id}`}
                  className={`room-feature kind-${feature.kind}${selected ? " is-selected" : ""}${outside.has(feature.id) ? " is-outside" : ""}${moving?.type === "feature" && moving.id === feature.id ? " is-dragging" : ""}`}
                  transform={`translate(${feature.x} ${feature.y})`}
                  tabIndex={0}
                  role="button"
                  aria-pressed={selected}
                  aria-label={`${name}, ${fmt(feature.width)} × ${fmt(feature.length)} m`}
                  onPointerDown={(event) => startDrag(event, "feature", feature.id, at)}
                  onClick={(event) => onItemClick(event, "feature", feature.id)}
                  onKeyDown={(event) => onItemKey(event, "feature", feature.id, at)}
                >
                  <title>{name}</title>
                  <rect
                    className="room-feature-shape"
                    x={-feature.width / 2}
                    y={-feature.length / 2}
                    width={feature.width}
                    height={feature.length}
                    rx={0.15}
                    transform={`rotate(${feature.rotation})`}
                    vectorEffect="non-scaling-stroke"
                  />
                  {label && (
                    <PlanText className="room-feature-label" size={fontSize} rotate={sideways ? -90 : 0}>
                      {label}
                    </PlanText>
                  )}
                </g>
              );
            })}

            {tables.map((table) => {
              const plan = table as unknown as PlanTable;
              const at = positions.get(table.id);
              if (!at) return null;
              const rotation = Number(table.plan_rotation ?? 0);
              const { shape, width, depth } = tableSize(plan);
              const taken = seatsTaken(table.id);
              const capacity = Number(table.capacity);
              const selected = selection?.type === "table" && selection.id === table.id;
              const placed = layout.get(table.id)?.placed ?? false;
              const fits =
                selectedParty && selectedParty.tableId !== table.id && freeSeats(table) >= selectedParty.seats;
              const classes = [
                "room-table",
                `type-${String(table.table_type)}`,
                selected && "is-selected",
                !placed && "is-unplaced",
                clashes.has(table.id) && "is-clash",
                taken > capacity && "is-over",
                taken >= capacity && "is-full",
                dropTable === table.id && "is-drop-target",
                fits && "can-seat",
                moving?.type === "table" && moving.id === table.id && "is-dragging",
              ]
                .filter(Boolean)
                .join(" ");
              // Labels: as big as the table allows, never under MIN_LABEL_PX on screen. The seat count
              // shows only where it fits inside the table (it's in the panel and tooltip otherwise).
              // Long tables are shallow: number and seats side by side on one line.
              const digits = String(tableNumber(table)).length;
              const countText = `${taken}/${capacity}`;
              const roundTwoLines = shape === "round" && width * pxPerMetre >= 34;
              const textSize =
                shape === "round"
                  ? Math.max(
                      minLabel,
                      Math.min(0.62, (width * (roundTwoLines ? 0.34 : 0.5)) / Math.max(1, digits * 0.6)),
                    )
                  : Math.max(minLabel, Math.min(0.5, depth * 0.6));
              // Zoomed out, a small table is drawn just big enough to hold its number, and its chairs
              // move out with its edge so they stay visible around it.
              const roundRadius = shape === "round" ? Math.max(width / 2, textSize * (0.42 + 0.3 * digits)) : 0;
              const drawWidth = shape === "round" ? roundRadius * 2 : Math.max(width, (digits * 0.6 + 0.8) * textSize);
              const drawDepth = shape === "round" ? roundRadius * 2 : Math.max(depth, textSize * 1.35);
              const chairs = chairOffsets(plan).map((chair) =>
                shape === "round"
                  ? {
                      x: chair.x * ((roundRadius - width / 2) / Math.hypot(chair.x, chair.y) + 1),
                      y: chair.y * ((roundRadius - width / 2) / Math.hypot(chair.x, chair.y) + 1),
                    }
                  : { x: (chair.x * drawWidth) / width, y: chair.y + Math.sign(chair.y) * ((drawDepth - depth) / 2) },
              );
              // Labels stay upright: across a turned long table, only its depth is left for them.
              const turn = ((rotation % 180) + 180) % 180;
              const across = turn < 45 || turn > 135 ? drawWidth : drawDepth;
              // Text width, roughly: 0.6 em a character.
              const longFitsCount = (digits + 0.7 + countText.length * 0.75) * 0.6 * textSize <= across * 0.92;
              return (
                <g
                  key={`table-${table.id}`}
                  data-item={`table-${table.id}`}
                  className={classes}
                  transform={`translate(${at.x} ${at.y})`}
                  tabIndex={0}
                  role="button"
                  aria-pressed={selected}
                  aria-label={`${tableTitle(table)}, ${t("{taken} of {capacity} seats taken", { taken, capacity })}`}
                  onPointerDown={(event) => startDrag(event, "table", table.id, at)}
                  onClick={(event) => onItemClick(event, "table", table.id)}
                  onKeyDown={(event) => onItemKey(event, "table", table.id, at)}
                  {...tableDropProps(table)}
                >
                  <title>{`${tableTitle(table)} · ${taken}/${capacity}`}</title>
                  <g transform={`rotate(${rotation})`}>
                    {chairs.map((chair, index) => (
                      <circle
                        key={index}
                        className={`room-chair${index < taken ? " is-taken" : ""}`}
                        cx={chair.x}
                        cy={chair.y}
                        r={0.21}
                        vectorEffect="non-scaling-stroke"
                      />
                    ))}
                    {shape === "round" ? (
                      <circle className="room-tabletop" r={roundRadius} vectorEffect="non-scaling-stroke" />
                    ) : (
                      <rect
                        className="room-tabletop"
                        x={-drawWidth / 2}
                        y={-drawDepth / 2}
                        width={drawWidth}
                        height={drawDepth}
                        rx={0.08}
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                  </g>
                  {shape === "round" ? (
                    <>
                      <PlanText className="room-table-number" y={roundTwoLines ? -textSize * 0.32 : 0} size={textSize}>
                        {String(tableNumber(table))}
                      </PlanText>
                      {roundTwoLines && (
                        <PlanText className="room-table-count" y={textSize * 0.5} size={textSize * 0.62}>
                          {countText}
                        </PlanText>
                      )}
                    </>
                  ) : (
                    <PlanText className="room-table-label" size={textSize}>
                      <tspan className="room-table-number">{tableNumber(table)}</tspan>
                      {longFitsCount && (
                        <tspan
                          className="room-table-count"
                          fontSize={textSize * 0.75 * TEXT_UNIT}
                          dx={textSize * 0.4 * TEXT_UNIT}
                        >
                          {countText}
                        </tspan>
                      )}
                    </PlanText>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {selectedTable && (
          <TablePanel
            left={panelLeft}
            panelRef={panelRef}
            table={selectedTable}
            parties={parties.filter((party) => party.tableId === selectedTable.id)}
            taken={seatsTaken(selectedTable.id)}
            canEdit={canEdit}
            selectedParty={selectedParty}
            busy={busy}
            onSeat={() => selectedParty && onSeat(selectedParty.holder.id, selectedTable.id)}
            onTurn={(by) => turnTable(selectedTable, by)}
            onShape={(shape) => reshapeTable(selectedTable, shape)}
            onEdit={() => onEditTable(selectedTable)}
            onClose={() => setSelection(null)}
          />
        )}
        {selectedFeature && (
          <FeaturePanel
            key={`${selectedFeature.id}-${reloadKey}`}
            left={panelLeft}
            panelRef={panelRef}
            feature={selectedFeature}
            room={room}
            canEdit={canEdit}
            onSave={(changes) =>
              saveFeature(
                selectedFeature.id,
                changes,
                t("{item} updated.", { item: featureName({ ...selectedFeature, ...changes }) }),
              )
            }
            onInvalid={(message) => showToast(message, true)}
            onDelete={() => deleteFeature(selectedFeature)}
            onClose={() => setSelection(null)}
          />
        )}
      </div>
      {!selection && (
        <p className="room-hint no-print">
          {canEdit ? (
            <>
              <span className="hint-pointer">
                {t(
                  "Drag tables and room items to move them, or select one and use the arrow keys. Drop guests from the list onto a table to seat them.",
                )}
              </span>
              <span className="hint-touch">
                {t(
                  "Drag a table with your finger to move it. Tap a table to see who sits there; to seat someone, tap them under Not seated first, then tap a table here.",
                )}
              </span>
            </>
          ) : (
            t("Select a table to see who sits there.")
          )}
        </p>
      )}
    </div>
  );
}

/**
 * Text on the plan, centred on (x, y) in metres. Safari (iPhone included) lays out SVG text with a
 * font size under 1 unit wrongly: letters drift, overlap or sit off-centre once the plan scales it
 * up. So the text is drawn 100 times bigger and scaled back down. Centred with dy, since Safari
 * doesn't pass dominant-baseline on to tspans.
 */
const TEXT_UNIT = 100;
function PlanText({
  x = 0,
  y = 0,
  size,
  rotate = 0,
  className,
  children,
}: {
  x?: number;
  y?: number;
  size: number;
  rotate?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <text
      className={className}
      transform={`translate(${x} ${y})${rotate ? ` rotate(${rotate})` : ""} scale(${1 / TEXT_UNIT})`}
      textAnchor="middle"
      dy="0.35em"
      fontSize={size * TEXT_UNIT}
    >
      {children}
    </text>
  );
}

function TablePanel({
  left,
  panelRef,
  table,
  parties,
  taken,
  canEdit,
  selectedParty,
  busy,
  onSeat,
  onTurn,
  onShape,
  onEdit,
  onClose,
}: {
  left: boolean;
  panelRef: RefObject<HTMLElement | null>;
  table: ApiRecord;
  parties: Party[];
  taken: number;
  canEdit: boolean;
  selectedParty: Party | null;
  busy: boolean;
  onSeat: () => void;
  onTurn: (by: number) => void;
  onShape: (shape: TableShape) => void;
  onEdit: () => void;
  onClose: () => void;
}) {
  const capacity = Number(table.capacity);
  const shape = tableShape(table as unknown as PlanTable);
  const free = capacity - taken;
  const canPlace = canEdit && selectedParty && selectedParty.tableId !== table.id;
  return (
    <section
      className={`room-panel${left ? " is-left" : ""}`}
      aria-label={tableTitle(table)}
      ref={panelRef}
      tabIndex={-1}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
    >
      <header>
        <div>
          <strong>{tableTitle(table)}</strong>
          <span>
            {choiceLabel("table_type", table.table_type)} ·{" "}
            {t("{taken} of {capacity} seats taken", { taken, capacity })}
          </span>
        </div>
        <button className="icon-button" type="button" aria-label={t("Close")} onClick={onClose}>
          ×
        </button>
      </header>
      {canPlace && (
        <button
          className="button button-primary room-seat-here"
          type="button"
          disabled={busy || free < selectedParty.seats}
          onClick={onSeat}
        >
          {free < selectedParty.seats
            ? t("No room")
            : t("Seat {name} here", { name: selectedParty.members.map((member) => member.name).join(" & ") })}
        </button>
      )}
      {parties.length ? (
        <ul className="room-panel-guests">
          {parties.map((party) => (
            <li key={party.key}>
              {party.members.map((member) => member.name).join(" & ")}
              {party.children > 0 && (
                <span className="tag tag-children">{tn(party.children, "{n} child", "{n} children")}</span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="panel-empty">{t("Empty table")}</p>
      )}
      {canEdit && (
        <div className="room-panel-actions">
          <span className="segmented" role="radiogroup" aria-label={t("Shape")}>
            {(["round", "long"] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={shape === value}
                onClick={() => shape !== value && onShape(value)}
              >
                {value === "round" ? t("Round") : t("Long")}
              </button>
            ))}
          </span>
          {shape === "long" && (
            <>
              <button
                className="button button-secondary room-turn"
                type="button"
                onClick={() => onTurn(-45)}
                aria-label={t("Turn left")}
                title={t("Turn left")}
              >
                ↺
              </button>
              <button
                className="button button-secondary room-turn"
                type="button"
                onClick={() => onTurn(45)}
                aria-label={t("Turn right")}
                title={t("Turn right")}
              >
                ↻
              </button>
            </>
          )}
          <button
            className="action-button icon-action"
            type="button"
            title={t("Edit table")}
            aria-label={`${t("Edit")}: ${tableTitle(table)}`}
            onClick={onEdit}
          >
            <NavIcon name="edit" />
          </button>
        </div>
      )}
    </section>
  );
}

function FeaturePanel({
  left,
  panelRef,
  feature,
  room,
  canEdit,
  onSave,
  onInvalid,
  onDelete,
  onClose,
}: {
  left: boolean;
  panelRef: RefObject<HTMLElement | null>;
  feature: PlanFeature;
  room: Room;
  canEdit: boolean;
  onSave: (changes: Partial<PlanFeature>) => void;
  onInvalid: (message: string) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [label, setLabel] = useState(feature.label ?? "");
  const [width, setWidth] = useState(String(feature.width));
  const [length, setLength] = useState(String(feature.length));
  const name = featureName(feature);
  const header = (
    <header>
      <div>
        <strong>{name}</strong>
        <span>
          {fmt(feature.width)} × {fmt(feature.length)} m
        </span>
      </div>
      <button className="icon-button" type="button" aria-label={t("Close")} onClick={onClose}>
        ×
      </button>
    </header>
  );

  if (!canEdit) {
    return (
      <section
        className={`room-panel${left ? " is-left" : ""}`}
        aria-label={name}
        ref={panelRef}
        tabIndex={-1}
        onKeyDown={(event) => event.key === "Escape" && onClose()}
      >
        {header}
      </section>
    );
  }

  /** Changes that keep the item inside the room at its new size or turn. */
  const keepInside = (changes: Partial<PlanFeature>): Partial<PlanFeature> => {
    const at = clampToRoom(feature, featureHalfExtent({ ...feature, ...changes }), room);
    return { ...changes, ...(at.x !== feature.x ? { x: at.x } : {}), ...(at.y !== feature.y ? { y: at.y } : {}) };
  };

  const submit = () => {
    const w = Number(width.replace(",", "."));
    const l = Number(length.replace(",", "."));
    const changes: Partial<PlanFeature> = {};
    if (label.trim() !== (feature.label ?? "")) changes.label = label.trim() || null;
    const limit = Math.max(room.width, room.length);
    const valid = (value: number) => Number.isFinite(value) && value >= 0.1 && value <= limit;
    if (!valid(w) || !valid(l)) {
      onInvalid(t("Sizes go from 0.1 m up to the room's size ({max} m).", { max: fmt(limit) }));
      setWidth(String(feature.width));
      setLength(String(feature.length));
    } else {
      if (w !== feature.width) changes.width = w;
      if (l !== feature.length) changes.length = l;
    }
    if (Object.keys(changes).length) onSave(keepInside(changes));
  };

  return (
    <section
      className={`room-panel${left ? " is-left" : ""}`}
      aria-label={name}
      ref={panelRef}
      tabIndex={-1}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
    >
      {header}
      <form
        className="room-feature-form"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <label>
          <span>{t("Type")}</span>
          <select value={feature.kind} onChange={(event) => onSave({ kind: event.target.value })}>
            {FEATURE_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {kindName(kind)}
              </option>
            ))}
          </select>
        </label>
        {!isUnlabelled(feature.kind) && (
          <label>
            <span>{t("Label")}</span>
            <input
              value={label}
              maxLength={60}
              placeholder={kindName(feature.kind)}
              onChange={(event) => setLabel(event.target.value)}
              onBlur={submit}
            />
          </label>
        )}
        <label>
          <span>{t("Width (m)")}</span>
          <input inputMode="decimal" value={width} onChange={(event) => setWidth(event.target.value)} onBlur={submit} />
        </label>
        <label>
          <span>{t("Length (m)")}</span>
          <input
            inputMode="decimal"
            value={length}
            onChange={(event) => setLength(event.target.value)}
            onBlur={submit}
          />
        </label>
        <button type="submit" className="visually-hidden" tabIndex={-1}>
          {t("Save")}
        </button>
      </form>
      <div className="room-panel-actions">
        <button
          className="button button-secondary"
          type="button"
          onClick={() => onSave(keepInside({ rotation: (feature.rotation + 45) % 360 }))}
        >
          ↻ {t("Turn")}
        </button>
        <button
          className="action-button icon-action delete"
          type="button"
          title={t("Delete")}
          aria-label={`${t("Delete")}: ${name}`}
          onClick={onDelete}
        >
          <NavIcon name="trash" />
        </button>
      </div>
    </section>
  );
}
