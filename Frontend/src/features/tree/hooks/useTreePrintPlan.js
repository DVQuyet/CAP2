import { useEffect, useState } from "react";
import { exportMeasureContext } from "../utils/tree-editor/treeExport";
import { composePrint } from "../utils/tree-editor/treeExportPrint.js";
import { loadPrintFonts } from "../utils/tree-editor/treeExportPrintFonts.js";

const START_DELAY_MS = 30;

// Dàn trang bản in gọn ở ngoài lượt vẽ: cây nghìn người mất vài trăm mili giây, nút bấm phải phản hồi trước.
// request: đầu vào của composePrint (đã memo) hoặc null. Trả null khi chưa tính xong.
export function useTreePrintPlan(request) {
  const [done, setDone] = useState({ request: null, print: null });
  useEffect(() => {
    if (!request) return undefined;
    let live = true;
    const timer = setTimeout(async () => {
      const fonts = await loadPrintFonts(exportMeasureContext());
      if (live) setDone({ request, print: composePrint({ ...request, fonts }) });
    }, START_DELAY_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [request]);
  return request && done.request === request ? done.print : null;
}
