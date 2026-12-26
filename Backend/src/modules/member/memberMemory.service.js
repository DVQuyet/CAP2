const { getAccountContext } = require("./memberAccount.helpers");
const { findClanReaders } = require("./memberMemory.repository");
const { canSeeAllContacts } = require("../genealogy/contactPrivacy");
const { withoutHiddenPeople } = require("../genealogy/hiddenPeople.service");
const { ensureArchivedMembersTable } = require("../manager/archive.service");

// Email người khác chỉ trả cho người có quyền xem liên hệ; thành viên thường chọn theo tên và đời.
async function listMemoryReaders(user) {
  const context = await getAccountContext(user.id);
  if (!context?.clan_id) return null;
  await ensureArchivedMembersTable();
  const readers = await findClanReaders(context.clan_id);
  if (canSeeAllContacts(user)) return readers;
  const visible = await withoutHiddenPeople(context.clan_id, user, readers, (reader) => reader.person_id);
  return visible.map(({ email: _email, ...reader }) => reader);
}

module.exports = { listMemoryReaders };
