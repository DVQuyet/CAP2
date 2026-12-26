import { useCallback, useState } from "react";
import { motionMs } from "../utils/tree-editor/treeFlash";
import { focusPoint } from "../model/viewportFocus.js";
import { fitPathViewport, stepPathIndex } from "../model/pathView.js";
import { useTreeFlash } from "./useTreeTimeout.js";
import { visibleAreaOf } from "./treeVisibleArea.js";

const STEP_SCALE = 0.8;

// Đường quan hệ: thu phóng cho vừa cả đường; đường quá dài không vừa thì cho đi lần lượt tới từng người.
export function usePathTour(view, scene, schedule) {
  const { viewportRef, transformApiRef, isTreeMobile, autoFit } = view;
  const { displayNodeByPersonIdRef } = scene;
  const flashTreeCard = useTreeFlash();
  const [tour, setTour] = useState(null); // { ids, index } khi đường không vừa khung, ngược lại null

  // Chạy sau khi cây vẽ lại với các nhánh được hiện tạm.
  const fitToPersonIds = useCallback((ids) => {
    autoFit.hold();
    setTour(null);
    schedule(() => {
      autoFit.release();
      const api = transformApiRef.current;
      const viewport = viewportRef.current;
      if (!api?.setTransform || !viewport) return;
      const nodes = ids.map((id) => displayNodeByPersonIdRef.current.get(Number(id))).filter(Boolean);
      const fit = fitPathViewport(nodes, visibleAreaOf(viewport), { mobile: isTreeMobile });
      if (!fit) return;
      api.setTransform(fit.x, fit.y, fit.scale, motionMs(320));
      setTour(fit.fits ? null : { ids, index: 0 });
    }, 260);
  }, [autoFit, displayNodeByPersonIdRef, isTreeMobile, schedule, transformApiRef, viewportRef]);

  const stepPath = useCallback((delta) => {
    if (!tour) return;
    const index = stepPathIndex(tour.index, delta, tour.ids.length);
    setTour({ ...tour, index });
    const id = Number(tour.ids[index]);
    const api = transformApiRef.current;
    const viewport = viewportRef.current;
    const node = displayNodeByPersonIdRef.current.get(id);
    if (!api?.setTransform || !viewport || !node) return;
    const area = visibleAreaOf(viewport);
    const scale = Math.max(STEP_SCALE, api.state?.scale || 0);
    const center = focusPoint(node, id, area.width / scale);
    api.setTransform(area.x + area.width / 2 - center.x * scale, area.y + area.height / 2 - center.y * scale, scale, motionMs(320));
    schedule(() => flashTreeCard(id), 420);
  }, [displayNodeByPersonIdRef, flashTreeCard, schedule, tour, transformApiRef, viewportRef]);

  return { tour, fitToPersonIds, stepPath };
}
