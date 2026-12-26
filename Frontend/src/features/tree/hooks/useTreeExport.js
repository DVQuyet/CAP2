import { useCallback, useState } from "react";
import { downloadBlob, exportFileName, exportPreparedTree, prepareTreeExportPayload } from "../utils/tree-editor/treeExport";

export function useTreeExport(editor, view, layout, scene) {
  const { clan, t, setStatus } = editor;
  const { setMobileTreePanel } = view;
  const { treeStyle, lineRoutes } = layout;
  const { visibleFamilies, visibleChildRows, renderPeople, displayNodes, lines, bloodLinePersonIds } = scene;
  const [exportDialogOpen, setExportDialogOpen] = useState(false);

  const openExportDialog = useCallback(() => {
    setMobileTreePanel(null);
    setExportDialogOpen(true);
    setStatus("");
  }, [setMobileTreePanel, setStatus]);

  const handleExport = async (exportChoice, onProgress) => {
    const payload = prepareTreeExportPayload({
      people: renderPeople,
      families: visibleFamilies,
      childRows: visibleChildRows,
      options: {
        ...exportChoice,
        lineRoutes,
        directLineagePersonIds: Array.from(bloodLinePersonIds),
        displayNodes,
        displayLines: lines,
        treeStyle,
      },
      t,
    });
    const result = await exportPreparedTree({ ...payload, t, clan, onProgress });
    downloadBlob(result.blob, exportFileName(clan?.clan_name, result.extension));
    const info = result.scaleInfo;
    if (info?.limited) {
      setStatus(t("tree.export.scaleLimited", { scale: Math.round(info.scale * 100) / 100, width: info.pixelWidth, height: info.pixelHeight }));
    } else {
      setStatus(result.missingPhotos ? t("tree.export.photosMissing", { count: result.missingPhotos }) : t(result.extension === "svg" ? "tree.export.svgDone" : "tree.messages.exportSuccess"));
    }
  };

  return { exportDialogOpen, setExportDialogOpen, openExportDialog, handleExport };
}
