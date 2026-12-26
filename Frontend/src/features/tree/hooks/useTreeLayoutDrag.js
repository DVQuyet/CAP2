import { useCallback, useState } from "react";
import { snap, snapLine, clamp } from "../utils/tree-editor/treePersonUtils.js";
import { getCardSize, normalizeCardSize } from "../utils/tree-editor/treeStorage";
import { dragPreview } from "../utils/tree-editor/dragPreview.js";
import { restoreLinePreview, restorePreview } from "../utils/tree-editor/pointerDrag.js";
import { shouldSkipNodeDrag } from "../model/touchDrag.js";
import { usePointerDrag } from "./usePointerDrag.js";

export function useLineDrag(editor, view, layout, scene) {
  const { canEditAll } = editor;
  const { scaleRef } = view;
  const { routeShift } = scene;
  const track = usePointerDrag();
  const { lineRoutes, setLineRoutes, enqueueLayoutChanges } = layout;
  const [draggingLineId, setDraggingLineId] = useState(null);

  const beginLineDrag = useCallback((event, controlLine) => {
    if (!canEditAll || shouldSkipNodeDrag(event)) return;
    event.preventDefault();
    event.stopPropagation();
    const familyId = Number(controlLine.familyId);
    if (!Number.isFinite(familyId)) return;
    const routeKey = controlLine.routeKey || "baseY";
    const axis = controlLine.dragAxis === "xy" ? "xy" : controlLine.dragAxis === "x" ? "x" : "y";
    const axes = axis === "xy" ? ["x", "y"] : [axis];
    const controls = axes.map((key) => {
      const suffix = key.toUpperCase();
      const route = axis === "xy" ? controlLine[`routeKey${suffix}`] || routeKey + suffix : routeKey;
      return {
        route,
        origin: Number(controlLine[key] ?? lineRoutes?.[familyId]?.[route]),
        min: Number(controlLine[`min${suffix}`]),
        max: Number(controlLine[`max${suffix}`]),
        client: `client${suffix}`,
        shift: routeShift(familyId, route), // cây đang xếp gọn: lưu theo vị trí của cả cây
      };
    });
    setDraggingLineId(`${familyId}:${routeKey}`);
    let values = controls.map(({ origin, shift }) => origin - shift);
    const apply = (current, positions) => {
      const routes = { ...current?.[familyId] };
      controls.forEach(({ route }, index) => { routes[route] = positions[index]; });
      return { ...current, [familyId]: routes };
    };
    let painted;
    const preview = dragPreview((positions) => {
      painted = apply({}, positions)[familyId];
      setLineRoutes((current) => apply(current, positions));
    });
    const handleMove = (moveEvent) => {
      moveEvent.preventDefault();
      const scale = scaleRef.current || 1;
      values = controls.map(({ origin, min, max, client, shift }) =>
        snapLine(clamp(origin + (moveEvent[client] - event[client]) / scale, min, max)) - shift,
      );
      preview.schedule(values);
    };
    track(event, {
      move: handleMove, cleanup: preview.cancel,
      cancel() {
        setDraggingLineId(null);
        if (painted) setLineRoutes((current) => restoreLinePreview(current, lineRoutes, familyId, painted));
      },
      up() {
        setDraggingLineId(null);
        setLineRoutes((current) => apply(current, values));
        enqueueLayoutChanges({
          lineRoutes: controls.map(({ route }, index) => ({
            family_id: familyId, route_key: route, value: values[index],
          })),
        });
      },
    });
  }, [canEditAll, enqueueLayoutChanges, lineRoutes, routeShift, scaleRef, setLineRoutes, track]);

  return { draggingLineId, beginLineDrag };
}

export function useCardResize(editor, view, layout) {
  const { canEditPerson } = editor;
  const { scaleRef } = view;
  const track = usePointerDrag();
  const { cardSizes, setCardSizes, enqueueLayoutChanges } = layout;
  return useCallback((event, person) => {
    if (!canEditPerson(person.id) || shouldSkipNodeDrag(event)) return;
    event.preventDefault();
    event.stopPropagation();
    const personId = Number(person.id);
    const startX = event.clientX;
    const startY = event.clientY;
    const origin = getCardSize(cardSizes, personId);
    let latest = origin;
    let painted;
    const preview = dragPreview((size) => {
      painted = { [personId]: size };
      setCardSizes((current) => ({ ...current, [personId]: size }));
    });
    const handleMove = (moveEvent) => {
      moveEvent.preventDefault();
      const scale = scaleRef.current || 1;
      latest = normalizeCardSize({
        width: snap(origin.width + (moveEvent.clientX - startX) / scale),
        height: snap(origin.height + (moveEvent.clientY - startY) / scale),
      });
      preview.schedule(latest);
    };
    track(event, {
      move: handleMove, cleanup: preview.cancel,
      cancel: () => { if (painted) setCardSizes((current) => restorePreview(current, cardSizes, painted)); },
      up() {
        setCardSizes((current) => ({ ...current, [personId]: latest }));
        enqueueLayoutChanges({ cardSizes: [{ person_id: personId, ...latest }] });
      },
    });
  }, [canEditPerson, cardSizes, enqueueLayoutChanges, scaleRef, setCardSizes, track]);
}
