import { useCallback, useEffect, useMemo, useState } from "react";
import { saveTreeLayoutAPI } from "../api";
import { asArray, snap } from "../utils/tree-editor/treePersonUtils.js";
import { clearCardSizes, clearLineRoutes, normalizeCardSize, normalizeLayoutObject, normalizeLayoutSettings } from "../utils/tree-editor/treeStorage";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { normalizeTreeStyle, normalizeTreeTitleLabel } from "../utils/tree-editor/treeStyle.js";
import { useTreeLayoutQueue, useLayoutListeners } from "./useTreeLayoutQueue.js";

const listFamilyTreeLocalStorageKeys = () => {
  if (typeof window === "undefined") return [];
  return Array.from({ length: window.localStorage.length }, (_, index) => window.localStorage.key(index))
    .filter((key) => key && key.startsWith("family-tree-"));
};

const clearFamilyTreeLocalStorage = () => {
  if (typeof window === "undefined") return [];
  const keys = listFamilyTreeLocalStorageKeys();
  keys.forEach((key) => window.localStorage.removeItem(key));
  return keys;
};

function useLayoutSettings(editor) {
  const { clan, layoutSettings } = editor;
  const databaseTreeStyle = useMemo(
    () => normalizeTreeStyle(layoutSettings?.tree_style || clan?.tree_style || null),
    [clan?.tree_style, layoutSettings?.tree_style],
  );

  const [treeTitleLabel, setTreeTitleLabel] = useState(() => normalizeTreeTitleLabel(null));

  const [treeStyle, setTreeStyle] = useState(() => databaseTreeStyle);

  const [lineRoutes, setLineRoutes] = useState(() => ({
    ...normalizeLayoutSettings(layoutSettings).line_routes,
  }));
  const [cardSizes, setCardSizes] = useState(() => ({
    ...normalizeLayoutSettings(layoutSettings).card_sizes,
  }));

  useEffect(() => {
    const normalizedSettings = normalizeLayoutSettings(layoutSettings);
    setLineRoutes({
      ...normalizedSettings.line_routes,
    });
    setCardSizes({
      ...normalizedSettings.card_sizes,
    });
  }, [clan?.id, layoutSettings]);

  useEffect(() => {
    setTreeTitleLabel(normalizeTreeTitleLabel(databaseTreeStyle.titleLabel || databaseTreeStyle.title_label));
    setTreeStyle(databaseTreeStyle);
  }, [databaseTreeStyle]);

  const updateTreeStyle = useCallback((patch) => {
    setTreeStyle((current) => normalizeTreeStyle({ ...current, ...patch }));
  }, []);

  return {
    treeTitleLabel, setTreeTitleLabel, databaseTreeStyle, treeStyle, setTreeStyle, lineRoutes,
    setLineRoutes, cardSizes, setCardSizes, updateTreeStyle,
  };
}

function useRemoteLayout(editor, settings) {
  const { setPeople } = editor;
  const { setTreeTitleLabel, setTreeStyle, setLineRoutes, setCardSizes } = settings;
  return useCallback((payload) => {
    const layout = payload?.layout;
    if (!layout || typeof layout !== "object") return;

    const nodeChanges = asArray(layout.nodes);
    if (nodeChanges.length) {
      setPeople((current) =>
        current.map((person) => {
          const change = nodeChanges.find((item) => Number(item.person_id ?? item.id) === Number(person.id));
          return change ? { ...person, tree_x: snap(change.tree_x), tree_y: snap(change.tree_y) } : person;
        }),
      );
    }

    const nextLineRoutesPatch = normalizeLayoutObject(layout.line_routes || layout.lineRoutes);
    if (layout.line_routes_full || Object.keys(nextLineRoutesPatch).length) {
      setLineRoutes((current) => {
        const next = layout.line_routes_full ? { ...nextLineRoutesPatch } : { ...current };
        if (!layout.line_routes_full) {
          Object.entries(nextLineRoutesPatch).forEach(([familyId, routes]) => {
            if (!routes || typeof routes !== "object" || Array.isArray(routes)) return;
            next[familyId] = { ...(next[familyId] || {}), ...routes };
          });
        }
        return next;
      });
    }

    const nextCardSizesPatch = normalizeLayoutObject(layout.card_sizes || layout.cardSizes);
    if (layout.card_sizes_full || Object.keys(nextCardSizesPatch).length) {
      setCardSizes((current) => {
        const next = layout.card_sizes_full ? {} : { ...current };
        Object.entries(nextCardSizesPatch).forEach(([personId, size]) => {
          next[personId] = normalizeCardSize(size);
        });
        return next;
      });
    }

    const nextTreeStyle = layout.tree_style || layout.treeStyle;
    if (nextTreeStyle && typeof nextTreeStyle === "object" && !Array.isArray(nextTreeStyle)) {
      const normalized = normalizeTreeStyle(nextTreeStyle);
      setTreeStyle(normalized);
      setTreeTitleLabel(normalizeTreeTitleLabel(normalized.titleLabel));
    }
  }, [setPeople, setLineRoutes, setCardSizes, setTreeStyle, setTreeTitleLabel]);
}

function useLayoutReset(editor, settings, queue) {
  const { onReload, layoutSettings, t, setStatus } = editor;
  const { setTreeTitleLabel, databaseTreeStyle, setTreeStyle, setLineRoutes, setCardSizes } = settings;
  const { pendingLayoutRef, layoutFlushTimerRef } = queue;
  const resetLocalLayout = useCallback(() => {
    const removedKeys = clearFamilyTreeLocalStorage();
    const normalizedSettings = normalizeLayoutSettings(layoutSettings);
    setLineRoutes(normalizedSettings.line_routes);
    setCardSizes(normalizedSettings.card_sizes);
    setTreeStyle(databaseTreeStyle);
    setTreeTitleLabel(normalizeTreeTitleLabel(databaseTreeStyle.titleLabel));
    setStatus(t("tree.layoutStatus.clearedLocal", { count: removedKeys.length }));
  }, [databaseTreeStyle, layoutSettings, setCardSizes, setLineRoutes, setStatus, setTreeStyle, setTreeTitleLabel, t]);

  const resetLayoutFromDatabase = useCallback(async () => {
    clearFamilyTreeLocalStorage();
    pendingLayoutRef.current = {
      nodes: new Map(),
      lineRoutes: new Map(),
      cardSizes: new Map(),
    };
    if (layoutFlushTimerRef.current) {
      window.clearTimeout(layoutFlushTimerRef.current);
      layoutFlushTimerRef.current = null;
    }
    setTreeStyle(databaseTreeStyle);
    setTreeTitleLabel(normalizeTreeTitleLabel(databaseTreeStyle.titleLabel));
    setStatus(t("tree.layoutStatus.reloading"));
    await onReload?.();
  }, [databaseTreeStyle, layoutFlushTimerRef, onReload, pendingLayoutRef, setStatus, setTreeStyle, setTreeTitleLabel, t]);

  return { resetLocalLayout, resetLayoutFromDatabase };
}

function useLayoutActions(editor, view, settings, persistFullLayout) {
  const { clan, onReload, t, confirm, setPeople, autoLayout, canEditAll, setStatus, setSaving } = editor;
  const { setMobileTreePanel } = view;
  const { setLineRoutes, cardSizes, setCardSizes } = settings;
  const applyAutoLayoutAndSave = useCallback(async () => {
    if (!canEditAll) return;
    const ok = await confirm({ message: t("tree.messages.autoLayoutConfirm") });
    if (!ok) return;
    setSaving(true);
    setStatus("");
    const nextPeople = autoLayout.people;
    try {
      setPeople(nextPeople);
      setLineRoutes({});
      const saved = await persistFullLayout(nextPeople, {}, cardSizes);
      setStatus(saved ? t("tree.messages.autoLayoutSuccess") : t("tree.messages.autoLayoutError"));
      await onReload?.();
    } finally {
      setSaving(false);
    }
  }, [canEditAll, confirm, t, setSaving, setStatus, autoLayout.people, setPeople, setLineRoutes, persistFullLayout, cardSizes, onReload]);

  const resetLineRoutes = useCallback(async () => {
    if (!canEditAll) {
      setStatus(t("tree.messages.noPermissionAction"));
      return;
    }

    setSaving(true);
    setStatus("");
    setMobileTreePanel(null);
    setLineRoutes({});
    setCardSizes({});
    clearLineRoutes(clan?.id);
    clearCardSizes(clan?.id);
    try {
      const nextPeople = autoLayout.people;
      setPeople(nextPeople);
      const saved = await persistFullLayout(nextPeople, {}, {});
      if (saved) await onReload?.();
      setStatus(saved ? t("tree.messages.saveSuccess") : t("tree.messages.saveLayoutError"));
    } finally {
      setSaving(false);
    }
  }, [
    autoLayout.people, canEditAll, clan?.id, onReload, persistFullLayout, setCardSizes, setLineRoutes,
    setMobileTreePanel, setPeople, setSaving, setStatus, t,
  ]);

  return { applyAutoLayoutAndSave, resetLineRoutes };
}

export function useTreeLayout(editor, view) {
  const { clan, onReload, t, people, canEditAll, setStatus, setSaving } = editor;
  const settings = useLayoutSettings(editor);
  const queue = useTreeLayoutQueue(editor);
  const { layoutClientIdRef, flushLayoutChanges, enqueueLayoutChanges } = queue;
  const { lineRoutes, cardSizes, treeStyle, treeTitleLabel } = settings;
  const applyRemoteLayoutUpdate = useRemoteLayout(editor, settings);
  useLayoutListeners(editor, queue, applyRemoteLayoutUpdate);

  const persistFullLayout = useCallback(async (nextPeople = people, nextLineRoutes = lineRoutes, nextCardSizes = cardSizes) => {
    if (!canEditAll) return false;
    try {
      await saveTreeLayoutAPI(nextPeople, clan?.id, {
        lineRoutes: nextLineRoutes,
        cardSizes: nextCardSizes,
        treeStyle: normalizeTreeStyle({ ...treeStyle, titleLabel: treeTitleLabel }),
        clientLayoutId: layoutClientIdRef.current,
      });
      return true;
    } catch (error) {
      setStatus(friendlyErrorMessage(error, t));
      return false;
    }
  }, [people, lineRoutes, cardSizes, canEditAll, clan?.id, treeStyle, treeTitleLabel, layoutClientIdRef, setStatus, t]);

  const saveLayoutToDatabase = useCallback(async () => {
    if (!canEditAll) {
      setStatus(t("tree.messages.noPermissionAction"));
      return;
    }
    setSaving(true);
    setStatus("");
    try {
      await flushLayoutChanges();
      const saved = await persistFullLayout(people, lineRoutes, cardSizes);
      if (saved) {
        await onReload?.();
        setStatus(t("tree.layoutStatus.saved"));
      }
    } finally {
      setSaving(false);
    }
  }, [canEditAll, cardSizes, flushLayoutChanges, lineRoutes, onReload, people, persistFullLayout, setSaving, setStatus, t]);

  const resets = useLayoutReset(editor, settings, queue);
  const actions = useLayoutActions(editor, view, settings, persistFullLayout);
  return { ...settings, ...resets, ...actions, enqueueLayoutChanges, saveLayoutToDatabase };
}
