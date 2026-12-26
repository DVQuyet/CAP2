import { useCallback, useEffect, useRef } from "react";
import { notify } from "../../../shared/utils/toast";
import { motionMs } from "../utils/tree-editor/treeFlash";
import { CARD_HEIGHT, CARD_WIDTH } from "../model/config.js";
import { fullName, toInt } from "../utils/tree-editor/treePersonUtils.js";
import { parseTreeFocusParams, TREE_FOCUS_EVENT } from "../utils/treeFocusParams";
import { normalizePathIds } from "../utils/treePathHighlight";
import { focusPoint } from "../model/viewportFocus.js";
import { usePathTour } from "./usePathTour.js";
import { useTreeFlash, useTreeTimeout } from "./useTreeTimeout.js";
import { visibleAreaOf } from "./treeVisibleArea.js";

const WAIT_FOR_CARD_STEPS = 5;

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
        const center = targetNode
          ? focusPoint(targetNode, id, area.width / nextScale)
          : { x: toInt(target.tree_x, 0) + CARD_WIDTH / 2, y: toInt(target.tree_y, 0) + CARD_HEIGHT / 2 };
        const nextX = area.x + area.width / 2 - center.x * nextScale;
        const nextY = area.y + area.height / 2 - center.y * nextScale;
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
  const { tour: pathTour, fitToPersonIds, stepPath } = usePathTour(view, scene, scheduleFocus);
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
  return { clearPathHighlight, pathTour, stepPath };
}

export function useTreeNavigation(editor, view, scene) {
  const { t, currentAccount, people, setStatus } = editor;
  const { setMobileTreePanel } = view;
  const { treeSearch, treeViewMode, visiblePeople } = scene;
  const scheduleFocus = useTreeTimeout();
  const { focusPerson } = usePersonFocus(editor, view, scene, scheduleFocus);
  const { clearPathHighlight, pathTour, stepPath } = useChatFocus(editor, view, scene, focusPerson, scheduleFocus);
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

  return { focusPerson, clearPathHighlight, pathTour, stepPath, handleFindMe, treeSearchProps, rootSelectorProps };
}
