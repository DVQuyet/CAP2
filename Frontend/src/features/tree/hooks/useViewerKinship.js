import { useEffect, useState } from "react";
import { getRelationshipById } from "../../../api/chatbotService";
import { createKinshipLookup, KINSHIP_STATUS } from "../model/viewerKinship.js";

const SELECT_DELAY_MS = 250; // lướt nhanh qua nhiều người thì chỉ hỏi người dừng lại

const newLookup = (clanId, tree) => ({
  clanId,
  tree,
  lookup: createKinshipLookup((personId, signal) => getRelationshipById(personId, { clanId }, { signal })),
});

// Người đang đăng nhập gọi người được chọn là gì. Kết quả nhớ theo bản dữ liệu cây đang mở (tree): cây tải lại thì hỏi lại,
// rời trang thì mất. Đổi người giữa chừng thì hủy yêu cầu cũ.
export function useViewerKinship({ clanId, tree, personId }) {
  const [session, setSession] = useState(() => newLookup(clanId, tree));
  if (session.clanId !== clanId || session.tree !== tree) setSession(newLookup(clanId, tree));
  const [latest, setLatest] = useState(null);
  const { lookup } = session;

  useEffect(() => {
    if (!personId || !clanId || lookup.peek(personId)) return undefined;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const result = await lookup.fetch(personId, controller.signal);
      if (!controller.signal.aborted) setLatest({ lookup, personId, result });
    }, SELECT_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [clanId, lookup, personId]);

  if (!personId || !clanId) return { status: KINSHIP_STATUS.HIDDEN };
  if (latest?.lookup === lookup && latest.personId === personId) return latest.result;
  return lookup.peek(personId) || { status: KINSHIP_STATUS.LOADING };
}
