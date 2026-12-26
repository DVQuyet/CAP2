import { useEffect, useMemo, useRef, useState } from "react";
import { ALL_MISSING, filterMissingRows, missingInfoReport, nextMissingRow, parseMissingParam } from "../model/missingInfo.js";
import { TREE_FOCUS_EVENT } from "../utils/treeFocusParams.js";
import { useStableCallback } from "./useStableCallback.js";

const AFTER_AUTO_FIT_MS = 800;

// Bỏ ?missing= sau khi đã đọc để tải lại cây không mở lại hộp thoại.
function dropMissingParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("missing")) return;
  url.searchParams.delete("missing");
  window.history.replaceState(window.history.state, "", url);
}

// Người nằm trong nhánh đang thu gọn: mở nhánh làm cây tự canh lại cho vừa khung (useEditorFit) và ghi đè lệnh đưa tới,
// nên đưa tới lần nữa khi canh xong. Người dùng đã chọn người khác thì thôi; form đang mở vẫn giữ nguyên.
function useRefocusHidden(editor, scene, navigation) {
  const timerRef = useRef(0);
  const refocus = useStableCallback((id) => {
    const selected = Number(editor.selectedId) || null;
    if (!selected || selected === id) navigation.focusPerson(id, { scale: 1.2, select: selected === id });
  });
  useEffect(() => () => window.clearTimeout(timerRef.current), []);
  return (id) => {
    window.clearTimeout(timerRef.current);
    if (scene.visiblePeople.some((item) => Number(item.id) === id)) return;
    timerRef.current = window.setTimeout(() => refocus(id), AFTER_AUTO_FIT_MS);
  };
}

// "Hồ sơ cần bổ sung": hộp thoại danh sách và lượt điền lần lượt (session) để gợi ý người tiếp theo sau khi đóng form.
export function useMissingInfo(editor, view, scene, navigation, person) {
  const { people, canonicalTree, loading, canEditPerson, selectedId } = editor;
  const { viewportRef } = view;
  const { openPersonEditor } = person;
  const refocusIfHidden = useRefocusHidden(editor, scene, navigation);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState(ALL_MISSING);
  const [session, setSession] = useState(null); // { queue: [id], currentId }
  const [pendingFilter, setPendingFilter] = useState(() => parseMissingParam(window.location.search));
  useEffect(dropMissingParam, []);
  if (pendingFilter && !loading && people.length) {
    setPendingFilter(null);
    setFilter(pendingFilter);
    setOpen(true);
  }

  const active = open || Boolean(session);
  const report = useMemo(
    () => (active ? missingInfoReport(people, canonicalTree.families, canonicalTree.childRows) : null),
    [active, canonicalTree.childRows, canonicalTree.families, people],
  );
  const rows = useMemo(() => (report ? filterMissingRows(report.rows, filter) : []), [filter, report]);

  // Đưa cây tới người đó bằng đúng cơ chế "Xem trên cây" (?focus=&highlight=); có quyền sửa thì mở luôn form.
  const goTo = (id, queue) => {
    setOpen(false);
    setSession({ queue, currentId: id });
    window.dispatchEvent(new CustomEvent(TREE_FOCUS_EVENT, { detail: { focus: id, highlight: [id] } }));
    refocusIfHidden(id);
    // Hộp thoại đóng xong (hết khóa cuộn) thì kéo khung cây vào màn hình nếu đang ở dưới.
    window.setTimeout(() => viewportRef.current?.scrollIntoView({ block: "nearest" }), 0);
    if (canEditPerson(id)) openPersonEditor(people.find((item) => Number(item.id) === id));
  };
  const next = session ? nextMissingRow(rows, session.queue, session.currentId) : null;

  return {
    open, filter, setFilter, report, rows, next, canEditPerson,
    barVisible: Boolean(session) && !open && !selectedId,
    openList: () => { setFilter(ALL_MISSING); setOpen(true); },
    reopenList: () => setOpen(true),
    closeList: () => setOpen(false),
    pick: (id) => goTo(id, rows.map((row) => row.id)),
    goNext: () => next && goTo(next.id, session.queue),
    endSession: () => setSession(null),
  };
}
