import { useCallback, useEffect, useRef, useState } from "react";
import { exportFileName } from "../model/export/exportMath.js";
import { PAPER } from "../model/export/paper.js";
import { EXPORT_SCOPE, buildExportScene, scopeNeedsPerson } from "../model/export/scope.js";
import { downloadBlob, exportTree } from "../utils/tree-editor/treeExport";

export function useTreeExport(editor, view, layout, scene) {
  const { clan, t, setStatus, people, canonicalTree, autoLayout, selectedId, focusedPersonId, couplePersonAction } = editor;
  const { setMobileTreePanel } = view;
  const { treeStyle, lineRoutes } = layout;
  const { renderPeople, displayNodes, lines, bloodLinePersonIds, selectedCoupleNode, accountPersonId, founderIds } = scene;
  const [exportDialogOpen, setExportDialogOpen] = useState(false);

  const [rootPersonId, setRootPersonId] = useState(null);

  // Bảng thông tin người che nút xuất ảnh và đóng nó là bỏ chọn, nên phải nhớ người vừa chọn hoặc vừa tìm.
  const pickedId = couplePersonAction?.personId || selectedId || focusedPersonId || selectedCoupleNode?.husband?.id;
  const lastPickedRef = useRef(null);
  useEffect(() => {
    if (pickedId) lastPickedRef.current = Number(pickedId);
  }, [pickedId]);

  // Người gốc mặc định khi xuất theo nhánh: người vừa chọn trên cây, không có thì chính mình, rồi tới thủy tổ.
  const openExportDialog = () => {
    const known = (id) => people.some((person) => Number(person.id) === Number(id));
    const candidates = [lastPickedRef.current, accountPersonId, ...founderIds, people[0]?.id];
    setRootPersonId(Number(candidates.find((id) => id && known(id))) || null);
    setMobileTreePanel(null);
    setExportDialogOpen(true);
    setStatus("");
  };

  // Chỉ dựng từ cây đã tải cho người đang xem, nên ảnh không có gì ngoài những thứ họ được thấy.
  const { cardOrientation } = treeStyle;
  const buildScene = useCallback((scope, personId) => {
    if (scope === EXPORT_SCOPE.VIEW) return { people: renderPeople, nodes: displayNodes, lines };
    return buildExportScene({
      scope, personId, people, families: canonicalTree.families, childRows: canonicalTree.childRows,
      references: autoLayout.references, lineRoutes, cardOrientation,
    });
  }, [autoLayout.references, canonicalTree, cardOrientation, displayNodes, lineRoutes, lines, people, renderPeople]);

  const handleExport = async ({ scene: exportScene, options, personName }, onProgress) => {
    const { blob, extension, scaleInfo, missingPhotos } = await exportTree({
      scene: exportScene, options, treeStyle, personName, t, onProgress,
      clanName: clan?.clan_name, directIds: [...bloodLinePersonIds],
    });
    const branch = scopeNeedsPerson(options.scope) ? personName : "";
    const paper = options.paper === PAPER.FIT ? "" : options.paper;
    downloadBlob(blob, exportFileName(clan?.clan_name, extension, { parts: [branch, paper] }));
    if (scaleInfo?.limited) {
      setStatus(t("tree.export.scaleLimited", { scale: Math.round(scaleInfo.scale * 100) / 100, width: scaleInfo.pixelWidth, height: scaleInfo.pixelHeight }));
    } else if (missingPhotos) {
      setStatus(t("tree.export.photosMissing", { count: missingPhotos }));
    } else {
      setStatus(t(extension === "svg" ? "tree.export.svgDone" : "tree.messages.exportSuccess"));
    }
  };

  return { exportDialogOpen, setExportDialogOpen, openExportDialog, handleExport, buildScene, defaultPersonId: rootPersonId, people, clanName: clan?.clan_name };
}
