import { useCallback, useEffect, useRef } from "react";
import { notify } from "../../../shared/utils/toast";
import { motionMs } from "../utils/tree-editor/treeFlash";
import { CARD_HEIGHT, CARD_WIDTH } from "../model/config.js";
import { fullName, toInt } from "../utils/tree-editor/treePersonUtils.js";
import { parseTreeFocusParams, TREE_FOCUS_EVENT } from "../utils/treeFocusParams";
import { normalizePathIds } from "../utils/treePathHighlight";
import { visibleViewport } from "../model/viewportFocus.js";
import { useTreeFlash, useTreeTimeout } from "./useTreeTimeout.js";

// Khung nổi có thể che cây. Khung trợ lý thuộc tính năng khác nên nhận qua DOM; khung mới chỉ cần gắn data-tree-cover.
const TREE_COVER_SELECTOR = "[data-tree-cover], .ai-chat-window";
const WAIT_FOR_CARD_STEPS = 5;

const visibleAreaOf = (viewport) => (
  visibleViewport(viewport.getBoundingClientRect(), document.querySelector(TREE_COVER_SELECTOR)?.getBoundingClientRect())
);

function usePersonFocus(editor, view, scene, scheduleFocus) {
  const { people, setSelectedId, setSelectedType, setSelectedCoupleId, setFocusedPersonId, setSelfPersonId } = editor;
  const { viewportRef, transformApiRef, autoFit } = view;
  const { treeSearch, treeViewMode, renderPersonById, displayNodeByPersonId, displayNodeByPersonIdRef } = scene;
  const flashTreeCard = useTreeFlash();
  const focusPerson = useCallback((personId, options = {}) => {
    const id = Number(personId);
    if (!Number.isFinite(id) || id <= 0) return false;
    const target = renderPersonById.get(id) || people.find((person) => Number(person.id) === id);
    const initialTargetNode = displayNodeByPersonId.get(id);
    if (!target) return false;
    treeViewMode.expandPathToPerson(id);
    setSelectedType("person");
    setSelectedCoupleId(null);
    if (options.select) {
      setSelectedId(id);
    } else {
      setSelectedId(null);
      setFocusedPersonId(id);
    }
    if (options.search) treeSearch.markResult(id);
    if (options.self) setSelfPersonId(id);

    autoFit.hold();
    const moveToPerson = (waited) => {
      const shownNode = displayNodeByPersonIdRef.current.get(id);
      // Cây lớn vẽ nhánh vừa mở chưa xong: chờ thẻ có vị trí rồi mới căn.
      if (!shownNode && waited < WAIT_FOR_CARD_STEPS) {
        scheduleFocus(() => moveToPerson(waited + 1), 60);
        return;
      }
      autoFit.release();
      const api = transformApiRef.current;
      const viewport = viewportRef.current;
      if (api?.setTransform && viewport) {
        const area = visibleAreaOf(viewport);
        const nextScale = options.scale || 1.25;
        const targetNode = shownNode || initialTargetNode;
        const targetCenterX = targetNode ? targetNode.x + targetNode.width / 2 : toInt(target.tree_x, 0) + CARD_WIDTH / 2;
        const targetCenterY = targetNode ? targetNode.y + targetNode.height / 2 : toInt(target.tree_y, 0) + CARD_HEIGHT / 2;
        const nextX = area.x + area.width / 2 - targetCenterX * nextScale;
        const nextY = area.y + area.height / 2 - targetCenterY * nextScale;
        // Không ghi mức zoom trước: onTransform báo lại từng khung hình, ghi trước thì lệch khi lệnh bị thư viện bỏ qua.
        api.setTransform(nextX, nextY, nextScale, motionMs(320));
        // Chờ hoạt ảnh 320 ms xong và thẻ được vẽ trong cửa sổ mới rồi mới nháy.
        scheduleFocus(() => flashTreeCard(id), 420);
        return;
      }

      const element = document.getElementById(`fte-person-${id}`);
      if (element?.scrollIntoView) {
        element.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
        flashTreeCard(id);
      }
    };
    scheduleFocus(() => moveToPerson(0), 120);
    return true;
  }, [
    autoFit, displayNodeByPersonId, displayNodeByPersonIdRef, people, renderPersonById, setFocusedPersonId,
    setSelectedCoupleId, setSelectedId, setSelectedType, setSelfPersonId, transformApiRef, treeSearch,
    treeViewMode, viewportRef, scheduleFocus, flashTreeCard,
  ]);
  return { focusPerson };
}

function useChatFocus(editor, view, scene, focusPerson, scheduleFocus) {
  const {
    loading, people, setSelectedId, setSelectedCoupleId, setPathHighlightIds, setChatHighlightIds,
    setStatus,
  } = editor;
  const { setMobileTreePanel } = view;
  const { treeViewMode, visiblePeople } = scene;
  // "Xem trên cây" từ trợ lý AI: nhảy tới người trọng tâm và làm nổi bật các người được nhắc.
  const fitToPersonIds = useFitPath(view, scene, scheduleFocus);
  const applyChatFocus = useCallback((target) => {
    if (!target?.focus) return false;
    if (!people.some((person) => Number(person.id) === target.focus)) return false;
    setStatus("");
    setMobileTreePanel(null);
    if (!visiblePeople.some((person) => Number(person.id) === target.focus)) treeViewMode.setFullMode();
    setChatHighlightIds(new Set(target.highlight));
    const pathIds = normalizePathIds(target.path).filter((id) => people.some((person) => Number(person.id) === id));
    if (pathIds.length >= 2) {
      // Hiện tạm các người trên đường đi (không đổi trạng thái thu gọn đã lưu) rồi thu phóng vừa đường đi.
      setSelectedId(null);
      setSelectedCoupleId(null);
      setPathHighlightIds(pathIds);
      treeViewMode.setRevealIds(new Set(pathIds));
      fitToPersonIds(pathIds);
      return true;
    }
    setPathHighlightIds(null);
    treeViewMode.setRevealIds(null);
    focusPerson(target.focus, { scale: 1.2 });
    return true;
  }, [
    fitToPersonIds, focusPerson, people, setChatHighlightIds, setMobileTreePanel, setPathHighlightIds, setSelectedCoupleId,
    setSelectedId, setStatus, treeViewMode, visiblePeople,
  ]);
  const clearPathHighlight = useCallback(() => {
    setPathHighlightIds(null);
    setChatHighlightIds(null);
    treeViewMode.setRevealIds(null);
  }, [setChatHighlightIds, setPathHighlightIds, treeViewMode]);
  const applyChatFocusRef = useRef(applyChatFocus);
  useEffect(() => { applyChatFocusRef.current = applyChatFocus; }, [applyChatFocus]);
  const pendingChatFocusRef = useRef(null);

  // Đang ở trang cây: trợ lý gửi sự kiện; vừa chuyển trang: đọc ?focus=&highlight= khi dữ liệu đã tải.
  useEffect(() => {
    pendingChatFocusRef.current = parseTreeFocusParams(window.location.search);
    const handleEvent = (event) => {
      pendingChatFocusRef.current = event.detail || null;
      if (pendingChatFocusRef.current && applyChatFocusRef.current(pendingChatFocusRef.current)) {
        pendingChatFocusRef.current = null;
      }
    };
    window.addEventListener(TREE_FOCUS_EVENT, handleEvent);
    return () => window.removeEventListener(TREE_FOCUS_EVENT, handleEvent);
  }, []);
  useEffect(() => {
    if (loading || !pendingChatFocusRef.current || !people.length) return;
    if (applyChatFocusRef.current(pendingChatFocusRef.current)) pendingChatFocusRef.current = null;
  }, [loading, people.length, applyChatFocus]);
  return { clearPathHighlight };
}

function useFitPath(view, scene, scheduleFit) {
  const { viewportRef, transformApiRef, isTreeMobile, autoFit } = view;
  const { displayNodeByPersonIdRef } = scene;
  // Thu phóng vừa các người trên đường quan hệ (sau khi cây vẽ lại với các nhánh được hiện tạm).
  return useCallback((ids) => {
    autoFit.hold();
    scheduleFit(() => {
      autoFit.release();
      const api = transformApiRef.current;
      const viewport = viewportRef.current;
      if (!api?.setTransform || !viewport) return;
      const nodes = ids.map((id) => displayNodeByPersonIdRef.current.get(Number(id))).filter(Boolean);
      if (!nodes.length) return;
      const area = visibleAreaOf(viewport);
      if (!area.width || !area.height) return;
      const left = Math.min(...nodes.map((node) => toInt(node.x, 0)));
      const top = Math.min(...nodes.map((node) => toInt(node.y, 0)));
      const right = Math.max(...nodes.map((node) => toInt(node.x, 0) + node.width));
      const bottom = Math.max(...nodes.map((node) => toInt(node.y, 0) + node.height));
      const padding = isTreeMobile ? 36 : 90;
      const scale = Math.min(1.4, Math.max(0.3, Math.min((area.width - padding * 2) / Math.max(1, right - left), (area.height - padding * 2) / Math.max(1, bottom - top))));
      api.setTransform(area.x + area.width / 2 - ((left + right) / 2) * scale, area.y + area.height / 2 - ((top + bottom) / 2) * scale, scale, motionMs(320));
    }, 260);
  }, [autoFit, displayNodeByPersonIdRef, isTreeMobile, transformApiRef, viewportRef, scheduleFit]);
}

export function useTreeNavigation(editor, view, scene) {
  const { t, currentAccount, people, setStatus } = editor;
  const { setMobileTreePanel } = view;
  const { treeSearch, treeViewMode, visiblePeople } = scene;
  const scheduleFocus = useTreeTimeout();
  const { focusPerson } = usePersonFocus(editor, view, scene, scheduleFocus);
  const { clearPathHighlight } = useChatFocus(editor, view, scene, focusPerson, scheduleFocus);
  const handleFindMe = useCallback(() => {
    const accountId = Number(currentAccount?.account_id || currentAccount?.accountId || currentAccount?.id);
    const personIdFromAccount = Number(currentAccount?.person_id || currentAccount?.personId);
    const matched = Number.isFinite(personIdFromAccount) && personIdFromAccount > 0
      ? people.find((person) => Number(person.id) === personIdFromAccount)
      : people.find((person) => Number(person.account_id) === accountId);

    if (!matched) {
      // Toast tự tắt (banner trạng thái không tự mất nên người dùng tưởng là lỗi treo).
      notify(t("tree.messages.noAccountLinked"), "info");
      return;
    }
    setStatus("");
    setMobileTreePanel(null);
    if (!visiblePeople.some((person) => Number(person.id) === Number(matched.id))) {
      treeViewMode.setFullMode();
    }
    focusPerson(matched.id, { self: true });
  }, [currentAccount, focusPerson, people, setMobileTreePanel, setStatus, t, treeViewMode, visiblePeople]);

  const treeSearchProps = {
    query: treeSearch.query,
    onQueryChange: treeSearch.setQuery,
    onSubmit: treeSearch.submitSearch,
    onClear: treeSearch.clearSearch,
    submittedQuery: treeSearch.submittedQuery,
    results: treeSearch.results,
    onFindMe: handleFindMe,
    onResultClick: (person) => {
      if (!visiblePeople.some((item) => Number(item.id) === Number(person.id))) {
        treeViewMode.setFullMode();
      }
      focusPerson(person.id, { search: true });
    },
  };
  const rootPersonForToolbar = people.find((person) => Number(person.id) === Number(treeViewMode.rootPersonId));
  const rootSelectorProps = {
    people,
    mode: treeViewMode.mode,
    rootPersonId: treeViewMode.rootPersonId,
    rootName: rootPersonForToolbar ? fullName(rootPersonForToolbar, "") : "",
    onFullMode: treeViewMode.setFullMode,
    onRootMode: (personId) => {
      treeViewMode.setRootMode(personId);
      focusPerson(personId);
    },
  };

  return { focusPerson, clearPathHighlight, handleFindMe, treeSearchProps, rootSelectorProps };
}
