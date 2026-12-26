const { getAccountContext } = require("./memberAccount.helpers");
const { findClanReaders } = require("./memberMemory.repository");
const { canSeeAllContacts } = require("../genealogy/contactPrivacy");

// Email người khác chỉ trả cho người có quyền xem liên hệ; thành viên thường chọn theo tên và đời.
async function listMemoryReaders(user) {
  const context = await getAccountContext(user.id);
  if (!context?.clan_id) return null;
  const readers = await findClanReaders(context.clan_id);
  if (canSeeAllContacts(user)) return readers;
  return readers.map(({ email: _email, ...reader }) => reader);
}

module.exports = { listMemoryReaders };
