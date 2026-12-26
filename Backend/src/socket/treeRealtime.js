const { forgetGraphVersion } = require('../modules/chatbot/graphVersion');
const { bumpTreeRevision } = require('../modules/genealogy/treeRevision');

function emitTreeUpdated(req, clanId, payload = {}) {
  // Trợ lý nhớ tạm phiên bản cây vài giây: bỏ ngay để câu hỏi kế tiếp đọc cây vừa sửa.
  if (clanId) forgetGraphVersion(Number(clanId));
  // Mọi đường ghi cây gọi hàm này: tăng số phiên bản cây ở đây, kể cả khi socket chưa sẵn sàng (trình duyệt hỏi qua HTTP).
  const bumped = clanId ? bumpTreeRevision(clanId) : null;
  const io = req.app?.locals?.io;

  if (!io || !clanId) {
    console.warn(" Không thể emit tree_updated: thiếu io hoặc clanId", {
      hasIo: Boolean(io),
      clanId,
    });
    return;
  }

  const data = {
    clan_id: clanId,
    action: payload.action || "updated",
    person_id: payload.person_id || null,
    family_id: payload.family_id || null,
    actor_account_id: req.user?.id || req.user?.account_id || null,
    updated_at: new Date().toISOString(),
    revision: bumped?.revision || null,
    previous_revision: bumped?.previous || null,
    ...payload,
  };

  io.to(`clan_${clanId}`).emit("tree_updated", data);

}

module.exports = {
  emitTreeUpdated,
};