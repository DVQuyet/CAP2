import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { saveTreeLayoutBatchAPI } from "../api";
import { onSocketEvent } from "../../../services/socket";
import { buildLayoutBatch, enqueueLayoutInto, restoreLayoutAfterFailure } from "../utils/tree-editor/treeEditorOps.js";
import { createLayoutWriter } from "../utils/tree-editor/layoutWriter.js";
import { normalizeCardSize } from "../utils/tree-editor/treeStorage";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { useStableCallback } from "./useStableCallback.js";

function createLayoutClientId() {
  return globalThis.crypto?.randomUUID?.() ?? `layout-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function useTreeLayoutQueue({ clan, t, setStatus }) {
  const [clientId] = useState(createLayoutClientId);
  const clanId = clan?.id;
  const layoutSaveEvents = useMemo(() => clanId ? new EventTarget() : null, [clanId]);
  const reportLayoutSave = useCallback((response) => layoutSaveEvents ? !layoutSaveEvents.dispatchEvent(
    new CustomEvent("saved", { detail: response, cancelable: true }),
  ) : false, [layoutSaveEvents]);
  const onError = useStableCallback((error) => setStatus(friendlyErrorMessage(error, t)));
  const writer = useMemo(() => createLayoutWriter({
    enqueue: (pending, changes) => enqueueLayoutInto(pending, changes, normalizeCardSize),
    build: (pending) => buildLayoutBatch(pending, clanId, clientId),
    save: async (batch) => reportLayoutSave(await saveTreeLayoutBatchAPI(batch.payload)),
    restore: (pending, batch) => restoreLayoutAfterFailure(pending, batch),
    onError,
  }), [clanId, clientId, onError, reportLayoutSave]);

  useLayoutEffect(() => writer.attach(), [writer]);
  return { clientId, layoutSaveEvents, reportLayoutSave, ...writer };
}

export function useLayoutListeners(editor, queue, applyRemoteLayoutUpdate) {
  const { clan, enableRealtime } = editor;
  const { clientId, flushLayoutChanges } = queue;
  useEffect(() => {
    if (!enableRealtime) return undefined;

    const offTreeUpdated = onSocketEvent("tree_updated", async (data) => {
      if (data?.clan_id && clan?.id && Number(data.clan_id) !== Number(clan.id)) {
        return;
      }

      if (data?.action === "tree_layout_updated") {
        if (data?.client_layout_id && data.client_layout_id === clientId) {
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
  }, [applyRemoteLayoutUpdate, enableRealtime, clan?.id, flushLayoutChanges, clientId]);

  useEffect(() => {
    const flushPendingLayout = () => {
      flushLayoutChanges();
    };

    window.addEventListener("pagehide", flushPendingLayout);
    window.addEventListener("beforeunload", flushPendingLayout);

    return () => {
      window.removeEventListener("pagehide", flushPendingLayout);
      window.removeEventListener("beforeunload", flushPendingLayout);
    };
  }, [flushLayoutChanges]);
}
