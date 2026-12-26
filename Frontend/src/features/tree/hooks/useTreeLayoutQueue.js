import { useCallback, useEffect, useRef } from "react";
import { saveTreeLayoutBatchAPI } from "../api";
import { onSocketEvent } from "../../../services/socket";
import { buildLayoutBatch, enqueueLayoutInto, LAYOUT_BATCH_SIZE, pendingLayoutCount, restoreLayoutAfterFailure } from "../utils/tree-editor/treeEditorOps.js";
import { normalizeCardSize } from "../utils/tree-editor/treeStorage";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";

const LAYOUT_FLUSH_DELAY_MS = 10000;

export function useTreeLayoutQueue({ clan, t, setStatus }) {
  const layoutClientIdRef = useRef(
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `layout-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const pendingLayoutRef = useRef({
    nodes: new Map(),
    lineRoutes: new Map(),
    cardSizes: new Map(),
  });
  const layoutFlushTimerRef = useRef(null);
  const layoutFlushInFlightRef = useRef(false);

  const getPendingLayoutChangeCount = useCallback(() => {
    return pendingLayoutCount(pendingLayoutRef.current);
  }, []);

  const flushLayoutChanges = useCallback(async () => {
    if (layoutFlushInFlightRef.current) return false;
    const pending = pendingLayoutRef.current;
    if (!pending.nodes.size && !pending.lineRoutes.size && !pending.cardSizes.size) return true;

    if (layoutFlushTimerRef.current) {
      window.clearTimeout(layoutFlushTimerRef.current);
      layoutFlushTimerRef.current = null;
    }

    const batch = buildLayoutBatch(pending, clan?.id, layoutClientIdRef.current);
    pendingLayoutRef.current = {
      nodes: new Map(),
      lineRoutes: new Map(),
      cardSizes: new Map(),
    };

    layoutFlushInFlightRef.current = true;
    try {
      await saveTreeLayoutBatchAPI(batch.payload);
      return true;
    } catch (error) {
      restoreLayoutAfterFailure(pendingLayoutRef.current, batch);
      setStatus(friendlyErrorMessage(error, t));
      return false;
    } finally {
      layoutFlushInFlightRef.current = false;
      if (getPendingLayoutChangeCount() > 0 && !layoutFlushTimerRef.current) {
        layoutFlushTimerRef.current = window.setTimeout(() => {
          layoutFlushTimerRef.current = null;
          flushLayoutChanges();
        }, LAYOUT_FLUSH_DELAY_MS);
      }
    }
  }, [clan?.id, getPendingLayoutChangeCount, setStatus, t]);

  const enqueueLayoutChanges = useCallback((changes = {}) => {
    const pending = pendingLayoutRef.current;

    enqueueLayoutInto(pending, changes, normalizeCardSize);

    if (getPendingLayoutChangeCount() >= LAYOUT_BATCH_SIZE) {
      flushLayoutChanges();
      return;
    }

    if (layoutFlushTimerRef.current) window.clearTimeout(layoutFlushTimerRef.current);
    layoutFlushTimerRef.current = window.setTimeout(() => {
      layoutFlushTimerRef.current = null;
      flushLayoutChanges();
    }, LAYOUT_FLUSH_DELAY_MS);
  }, [flushLayoutChanges, getPendingLayoutChangeCount]);

  return { layoutClientIdRef, pendingLayoutRef, layoutFlushTimerRef, flushLayoutChanges, enqueueLayoutChanges };
}

export function useLayoutListeners(editor, queue, applyRemoteLayoutUpdate) {
  const { clan, enableRealtime } = editor;
  const { layoutClientIdRef, layoutFlushTimerRef, flushLayoutChanges } = queue;
  useEffect(() => {
    if (!enableRealtime) return undefined;

    const offTreeUpdated = onSocketEvent("tree_updated", async (data) => {
      if (data?.clan_id && clan?.id && Number(data.clan_id) !== Number(clan.id)) {
        return;
      }

      if (data?.action === "tree_layout_updated") {
        if (data?.client_layout_id && data.client_layout_id === layoutClientIdRef.current) {
          return;
        }
        applyRemoteLayoutUpdate(data);
        return;
      }

      await flushLayoutChanges();
    });

    return () => {
      offTreeUpdated();
    };
  }, [applyRemoteLayoutUpdate, enableRealtime, clan?.id, flushLayoutChanges, layoutClientIdRef]);

  useEffect(() => {
    const flushPendingLayout = () => {
      flushLayoutChanges();
    };

    window.addEventListener("pagehide", flushPendingLayout);
    window.addEventListener("beforeunload", flushPendingLayout);

    return () => {
      window.removeEventListener("pagehide", flushPendingLayout);
      window.removeEventListener("beforeunload", flushPendingLayout);
      if (layoutFlushTimerRef.current) {
        window.clearTimeout(layoutFlushTimerRef.current);
        layoutFlushTimerRef.current = null;
      }
      flushLayoutChanges();
    };
  }, [flushLayoutChanges, layoutFlushTimerRef]);
}
