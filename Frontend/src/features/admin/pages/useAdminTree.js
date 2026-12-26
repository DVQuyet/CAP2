import { useCallback, useEffect, useRef } from "react";
import { getAdminClanTree } from "../../../api/adminService";
import { onSocketEvent } from "../../../services/socket";
import useAsyncData from "../../../shared/hooks/useAsyncData";

const EMPTY_TREE_VIEW = { clanId: null, clan: null, revision: null, people: [], families: [], children: [], layoutSettings: { line_routes: {}, card_sizes: {} } };

export function shouldWatchAdminRevision(revision) {
    return revision != null && revision !== "";
}

export function useAdminTree(selectedClanId) {
    const treeReloadTimerRef = useRef(null);

    const loadTree = useCallback(async () => {
        if (!selectedClanId) return EMPTY_TREE_VIEW;
        const res = await getAdminClanTree(selectedClanId);
        return {
            clanId: selectedClanId,
            clan: res.clan,
            revision: res.revision ?? null,
            people: res.treeMembers || [],
            families: res.families || [],
            children: res.children || [],
            layoutSettings: res.layoutSettings || EMPTY_TREE_VIEW.layoutSettings,
        };
    }, [selectedClanId]);
    const { data, loading: treeLoading, error: treeError, reload: fetchTree } = useAsyncData(loadTree, { initialData: EMPTY_TREE_VIEW });
    // useAsyncData giữ kết quả cũ khi đổi họ. Không đưa cây của họ trước vào trình sửa mới.
    const treeData = data.clanId === selectedClanId ? data : EMPTY_TREE_VIEW;
    const watchRevision = shouldWatchAdminRevision(treeData.revision);

    const scheduleReloadTree = useCallback(() => {
        if (treeReloadTimerRef.current) {
            window.clearTimeout(treeReloadTimerRef.current);
        }

        treeReloadTimerRef.current = window.setTimeout(() => {
            treeReloadTimerRef.current = null;
            fetchTree();
        }, 500);
    }, [fetchTree]);

    useEffect(() => {
        // Khi có phiên bản, trình sửa cây tự hoãn tải lại nếu người dùng đang làm dở.
        if (watchRevision) return undefined;
        const offTreeUpdated = onSocketEvent("tree_updated", (payload) => {
            if (
                payload?.clan_id &&
                selectedClanId &&
                Number(payload.clan_id) !== Number(selectedClanId)
            ) {
                return;
            }

            if (payload?.action === "tree_layout_updated") {
                return;
            }

            scheduleReloadTree();
        });

        return () => {
            offTreeUpdated();
        };
    }, [scheduleReloadTree, selectedClanId, watchRevision]);

    useEffect(() => {
        return () => {
            if (treeReloadTimerRef.current) {
                window.clearTimeout(treeReloadTimerRef.current);
                treeReloadTimerRef.current = null;
            }
        };
    }, [selectedClanId, watchRevision]);

    return { treeData, treeLoading, treeError, fetchTree, scheduleReloadTree, watchRevision };
}
