import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { onSocketEvent } from "../../../services/socket";
import { getTreeRevisionAPI } from "../treeRevisionApi.js";
import {
  REVISION_POLL_MS, STALE_RECHECK_MS, classifyTreeEvent, decideRevisionAction, isTreeBusy, normalizeRevision,
  shouldAskRevision, shouldRequestReload,
} from "../model/treeRevision.js";
import { classifyLayoutSave } from "./layoutSaveRevision.js";
import { useStableCallback } from "./useStableCallback.js";

// Theo dõi số phiên bản cây: socket báo nhanh; hỏi lại qua HTTP khi tab được mở lại và mỗi ~50 giây khi tab đang hiện.
// Số đổi thì gọi onReload; đang bận (isBusy) thì hoãn và trả stale = true để giao diện hiện dòng báo có nút Tải lại.
export function useTreeRevisionWatch({ enabled = false, clanId, revision, selfAccountId, isBusy, onReload, layoutSaveEvents }) {
  const known = normalizeRevision(revision);
  const knownRef = useRef(known); // số mới nhất đã ghi nhận (gồm cả lần đổi bố cục nhận qua socket)
  const loadedRef = useRef(known); // số của bản cây đang hiện
  const requestedRef = useRef({ revision: null, at: 0 });
  const pollRef = useRef(null);
  const deferredRef = useRef(null);
  // Dòng báo gắn với bản cây đang hiện: tải được bản mới (số đổi) là tự hết.
  const [staleFor, setStaleFor] = useState(undefined);
  const scope = useMemo(() => ({ clanId, enabled }), [clanId, enabled]);
  const stale = staleFor?.scope === scope && staleFor.revision === known;
  const busy = useStableCallback(() => Boolean(isBusy?.()));
  const reload = useStableCallback(() => onReload?.());

  // Hai họ chưa có lần ghi nào có thể cùng số phiên bản. Mỗi lần mở cây cần một phiên hỏi riêng.
  useLayoutEffect(() => {
    pollRef.current = scope.enabled && scope.clanId ? { scope, lastAskedAt: 0 } : null;
    requestedRef.current = { revision: null, at: 0 };
    deferredRef.current = null;
    return () => { pollRef.current = null; };
  }, [scope]);

  useLayoutEffect(() => {
    knownRef.current = known;
    loadedRef.current = known;
  }, [clanId, known]);

  const requestReload = useCallback((incoming) => {
    const now = Date.now();
    if (!shouldRequestReload({ incoming, requested: requestedRef.current, now })) return;
    requestedRef.current = { revision: normalizeRevision(incoming), at: now };
    setStaleFor(undefined);
    reload();
  }, [reload]);

  const evaluate = useCallback((incoming, { force = false, self = false } = {}) => {
    const action = decideRevisionAction({ known: knownRef.current, incoming, busy: busy(), force });
    if (action === "reload") requestReload(incoming);
    // Chính mình vừa lưu (form còn mở trong lúc lưu): luồng lưu tự tải lại, không báo "người khác sửa".
    else if (action === "defer" && !self) {
      deferredRef.current = normalizeRevision(incoming);
      setStaleFor({ scope, revision: loadedRef.current });
    }
  }, [busy, scope, requestReload]);

  const ask = useCallback(async () => {
    const now = Date.now();
    const visible = typeof document === "undefined" || document.visibilityState === "visible";
    const poll = pollRef.current;
    if (poll?.scope !== scope || !shouldAskRevision({ visible, now, lastAskedAt: poll.lastAskedAt })) return;
    poll.lastAskedAt = now;
    const knownAtRequest = knownRef.current;
    const incoming = await getTreeRevisionAPI(clanId);
    if (pollRef.current === poll && knownRef.current === knownAtRequest) evaluate(incoming);
  }, [clanId, evaluate, scope]);

  useEffect(() => {
    if (!enabled || !clanId) return undefined;
    const offTreeUpdated = onSocketEvent("tree_updated", (payload) => {
      const event = classifyTreeEvent({ payload, clanId, known: knownRef.current, selfAccountId });
      if (event.kind === "adopt") knownRef.current = event.revision;
      if (event.kind === "check") evaluate(event.incoming, event);
    });
    const onLayoutSave = (event) => {
      const result = classifyLayoutSave(event.detail, knownRef.current);
      if (result.kind === "ignore") return;
      event.preventDefault();
      if (result.kind === "adopt") knownRef.current = result.revision;
      if (result.kind === "check") evaluate(result.incoming, { force: true });
    };
    layoutSaveEvents?.addEventListener("saved", onLayoutSave);
    const timer = window.setInterval(ask, REVISION_POLL_MS);
    document.addEventListener("visibilitychange", ask);
    window.addEventListener("focus", ask);
    return () => {
      offTreeUpdated();
      layoutSaveEvents?.removeEventListener("saved", onLayoutSave);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", ask);
      window.removeEventListener("focus", ask);
    };
  }, [ask, clanId, enabled, evaluate, layoutSaveEvents, selfAccountId]);

  const reloadNow = useCallback(() => {
    requestedRef.current = { revision: null, at: 0 };
    requestReload(deferredRef.current);
  }, [requestReload]);

  // Đang hoãn: hết bận (đóng form, lưu xong bố cục) thì tự tải lại, không cần người dùng bấm.
  useEffect(() => {
    if (!stale) return undefined;
    const timer = window.setInterval(() => {
      if (!busy()) reloadNow();
    }, STALE_RECHECK_MS);
    return () => window.clearInterval(timer);
  }, [busy, reloadNow, stale]);

  return { stale, reloadNow };
}

// Gắn vào trình sửa cây: "bận" = đang mở form sửa/thêm người, đang lưu, đang kéo, hoặc còn bố cục chưa gửi lên máy chủ.
export function useEditorRevisionWatch(props, { editor, dialogs, layout, person, drag }) {
  const isBusy = () => isTreeBusy({
    formOpen: Boolean((editor.selectedPerson && person.selectedCanEdit) || dialogs.dialog || dialogs.relationDialog
      || dialogs.quickCreateDialog || dialogs.treeRelationPicker),
    saving: editor.saving || dialogs.dialogSaving,
    dragging: drag.draggingId != null || drag.draggingLineId != null,
    pendingLayout: Boolean(layout.hasPendingLayout?.()),
  });
  return useTreeRevisionWatch({
    enabled: props.watchRevision === true && editor.enableRealtime,
    clanId: editor.clan?.id || editor.clan?.clan_id,
    revision: props.revision,
    selfAccountId: editor.currentAccount?.account_id ?? editor.currentAccount?.accountId ?? editor.currentAccount?.id,
    isBusy,
    onReload: editor.onReload,
    layoutSaveEvents: layout.layoutSaveEvents,
  });
}
