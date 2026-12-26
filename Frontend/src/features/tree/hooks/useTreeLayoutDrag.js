import { useCallback, useState } from "react";
import { snap, snapLine, clamp } from "../utils/tree-editor/treePersonUtils.js";
import { getCardSize, normalizeCardSize } from "../utils/tree-editor/treeStorage";
import { dragPreview } from "../utils/tree-editor/dragPreview.js";

export function useLineDrag(editor, view, layout) {
  const { canEditAll } = editor;
  const { scaleRef } = view;
  const { lineRoutes, setLineRoutes, enqueueLayoutChanges } = layout;
  const [draggingLineId, setDraggingLineId] = useState(null);

  const beginLineDrag = useCallback((event, controlLine) => {
    if (!canEditAll || (event.button != null && event.button !== 0)) return;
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
      };
    });
    setDraggingLineId(`${familyId}:${routeKey}`);
    let values = controls.map(({ origin }) => origin);
    const apply = (current, positions) => {
      const routes = { ...current?.[familyId] };
      controls.forEach(({ route }, index) => { routes[route] = positions[index]; });
      return { ...current, [familyId]: routes };
    };
    const preview = dragPreview((positions) => setLineRoutes((current) => apply(current, positions)));

    const handleMove = (moveEvent) => {
      moveEvent.preventDefault();
      const scale = scaleRef.current || 1;
      values = controls.map(({ origin, min, max, client }) =>
        snapLine(clamp(origin + (moveEvent[client] - event[client]) / scale, min, max)),
      );
      preview.schedule(values);
    };

    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      preview.cancel();
      setDraggingLineId(null);
      setLineRoutes((current) => {
        const next = apply(current, values);
        enqueueLayoutChanges({
          lineRoutes: controls.map(({ route }, index) => ({
            family_id: familyId, route_key: route, value: values[index],
          })),
        });
        return next;
      });
    };

    window.addEventListener("pointermove", handleMove, { passive: false });
    window.addEventListener("pointerup", handleUp);
  }, [canEditAll, enqueueLayoutChanges, lineRoutes, scaleRef, setLineRoutes]);

  return { draggingLineId, beginLineDrag };
}

export function useCardResize(editor, view, layout) {
  const { canEditPerson } = editor;
  const { scaleRef } = view;
  const { cardSizes, setCardSizes, enqueueLayoutChanges } = layout;
  return useCallback((event, person) => {
    if (!canEditPerson(person.id) || (event.button != null && event.button !== 0)) return;
    event.preventDefault();
    event.stopPropagation();

    const personId = Number(person.id);
    const startX = event.clientX;
    const startY = event.clientY;
    const origin = getCardSize(cardSizes, personId);
    let latest = origin;
    const preview = dragPreview((size) => setCardSizes((current) => ({ ...current, [personId]: size })));

    const handleMove = (moveEvent) => {
      moveEvent.preventDefault();
      const scale = scaleRef.current || 1;
      latest = normalizeCardSize({
        width: snap(origin.width + (moveEvent.clientX - startX) / scale),
        height: snap(origin.height + (moveEvent.clientY - startY) / scale),
      });
      preview.schedule(latest);
    };

    const handleUp = () => {
      preview.cancel();
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      setCardSizes((current) => {
        const next = { ...current, [personId]: latest };
        enqueueLayoutChanges({
          cardSizes: [{ person_id: personId, ...latest }],
        });
        return next;
      });
    };

    window.addEventListener("pointermove", handleMove, { passive: false });
    window.addEventListener("pointerup", handleUp);
  }, [canEditPerson, cardSizes, enqueueLayoutChanges, scaleRef, setCardSizes]);
}
