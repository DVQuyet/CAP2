import { useCallback, useEffect, useRef, useState } from "react";
import { exportFileName } from "../model/export/exportMath.js";
import { PAPER } from "../model/export/paper.js";
import { PRINT_LAYOUT } from "../model/export/printSheets.js";
import { EXPORT_SCOPE, buildExportScene, scopeNeedsPerson } from "../model/export/scope.js";
import { downloadBlob, exportTree } from "../utils/tree-editor/treeExport";

const FILE_PARTS = { [PRINT_LAYOUT.FOLD]: (count) => `gap-nhanh-${count}-to`, [PRINT_LAYOUT.LIST]: (count) => `danh-sach-${count}-trang` };
const DONE_MESSAGES = { svg: "tree.export.svgDone", pdf: "tree.export.pdfDone" };

export function useTreeExport(editor, view, layout, scene) {
  const { clan, t, setStatus, people, canonicalTree, autoLayout, selectedId, focusedPersonId, couplePersonAction } = editor;
  const { setMobileTreePanel } = view;
  const { treeStyle, lineRoutes } = layout;
  const { renderPeople, displayNodes, lines, bloodLinePersonIds, selectedCoupleNode, accountPersonId, founderIds } = scene;
  const [exportDialogOpen, setExportDialogOpen] = useState(false);

  // Lựa chọn sẵn khi mở hộp thoại: { scope, personId }.
  const [start, setStart] = useState(null);

  // Bảng thông tin người che nút xuất ảnh và đóng nó là bỏ chọn, nên phải nhớ người vừa chọn hoặc vừa tìm.
  const pickedId = couplePersonAction?.personId || selectedId || focusedPersonId || selectedCoupleNode?.husband?.id;
  const lastPickedRef = useRef(null);
  useEffect(() => {
    if (pickedId) lastPickedRef.current = Number(pickedId);
  }, [pickedId]);

  const openDialog = (choice) => {
    setStart(choice);
    setMobileTreePanel(null);
    setExportDialogOpen(true);
    setStatus("");
  };

  // Người gốc mặc định khi xuất theo nhánh: người vừa chọn trên cây, không có thì chính mình, rồi tới thủy tổ.
  const openExportDialog = () => {
    const known = (id) => people.some((person) => Number(person.id) === Number(id));
    const candidates = [lastPickedRef.current, accountPersonId, ...founderIds, people[0]?.id];
    openDialog({ personId: Number(candidates.find((id) => id && known(id))) || null });
  };

  // Nút "Xuất nhánh này" trong bảng thông tin người.
  const openBranchExport = (personId) => openDialog({ scope: EXPORT_SCOPE.DESCENDANTS, personId: Number(personId) });

  // Chỉ dựng từ cây đã tải cho người đang xem, nên ảnh không có gì ngoài những thứ họ được thấy.
  const { cardOrientation } = treeStyle;
  const buildScene = useCallback((scope, personId) => {
    const { families, childRows } = canonicalTree;
    // families, childRows: hai bố cục in gọn tự xếp lại cây từ quan hệ, không dùng vị trí thẻ.
    if (scope === EXPORT_SCOPE.VIEW) return { people: renderPeople, nodes: displayNodes, lines, families, childRows };
    return { ...buildExportScene({ scope, personId, people, families, childRows, references: autoLayout.references, lineRoutes, cardOrientation }), families, childRows };
  }, [autoLayout.references, canonicalTree, cardOrientation, displayNodes, lineRoutes, lines, people, renderPeople]);

  const handleExport = async ({ scene: exportScene, options, personName }, { onProgress, signal } = {}) => {
    const { blob, extension, scaleInfo, missingPhotos, sheets, pages, asImages } = await exportTree({
      scene: exportScene, options, treeStyle, personName, t, onProgress, signal,
      clanName: clan?.clan_name, directIds: [...bloodLinePersonIds],
    });
    const branch = scopeNeedsPerson(options.scope) ? personName : "";
    const paper = options.paper === PAPER.FIT ? "" : options.paper;
    downloadBlob(blob, exportFileName(clan?.clan_name, extension, { parts: [branch, paper, sheets ? `ghep-${sheets}-to` : "", pages ? FILE_PARTS[options.layout](pages) : ""] }));
    if (scaleInfo?.limited && !sheets) {
      setStatus(t("tree.export.scaleLimited", { scale: Math.round(scaleInfo.scale * 100) / 100, width: scaleInfo.pixelWidth, height: scaleInfo.pixelHeight }));
    } else if (pages) {
      setStatus(t(asImages ? "tree.export.pdfAsImage" : "tree.export.compactDone", { count: pages }));
    } else if (missingPhotos) {
      setStatus(t("tree.export.photosMissing", { count: missingPhotos }));
    } else if (sheets) {
      setStatus(t("tree.export.posterDone", { count: sheets }));
    } else {
      setStatus(t(DONE_MESSAGES[extension] || "tree.messages.exportSuccess"));
    }
  };

  return { exportDialogOpen, setExportDialogOpen, openExportDialog, openBranchExport, handleExport, buildScene, start, people, clanName: clan?.clan_name };
}
