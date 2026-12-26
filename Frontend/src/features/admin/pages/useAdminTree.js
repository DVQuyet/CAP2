import { useCallback, useEffect, useRef } from "react";
import { getAdminClanTree } from "../../../api/adminService";
import { onSocketEvent } from "../../../services/socket";
import useAsyncData from "../../../shared/hooks/useAsyncData";

const EMPTY_TREE_VIEW = { clanId: null, clan: null, people: [], families: [], children: [], layoutSettings: { line_routes: {}, card_sizes: {} } };

export function useAdminTree(selectedClanId) {
    const treeReloadTimerRef = useRef(null);

    const loadTree = useCallback(async () => {
        if (!selectedClanId) return EMPTY_TREE_VIEW;
        const res = await getAdminClanTree(selectedClanId);
        return {
            clanId: selectedClanId,
            clan: res.clan,
            people: res.treeMembers || [],
            families: res.families || [],
            children: res.children || [],
            layoutSettings: res.layoutSettings || EMPTY_TREE_VIEW.layoutSettings,
        };
    }, [selectedClanId]);
    const { data: treeData, loading: treeLoading, error: treeError, reload: fetchTree } = useAsyncData(loadTree, { initialData: EMPTY_TREE_VIEW });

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
    }, [scheduleReloadTree, selectedClanId]);

    useEffect(() => {
        return () => {
            if (treeReloadTimerRef.current) {
                window.clearTimeout(treeReloadTimerRef.current);
                treeReloadTimerRef.current = null;
            }
        };
    }, []);

    return { treeData, treeLoading, treeError, fetchTree, scheduleReloadTree };
}
