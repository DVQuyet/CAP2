const repo = require('./adminClan.repository');
const { updateClanDetails } = require('../clan/clan.repository');
const { loadClanTreeForAdmin } = require('../member/memberTree.service');
const { transaction, reject, checkPassword } = require('./adminTransaction');
const { insertManager } = require('./adminAccount.repository');
const { buildDisplayNameFromParts } = require('./adminAccount.service');
// Không dùng bản của manager/task.service: bản đó còn UPDATE ngày sự kiện của mọi dòng họ.
const { ensureTaskTables } = require('../member/memberTasks.helpers');
const bcrypt = require("bcryptjs");
const { ADMIN, isRoleId } = require("../../config/permissions");
const { ensureFreeSubscriptionForClan } = require("../billing/billing.service");

async function listClans(period) {
  await ensureTaskTables();
  return repo.listClans(period);
}

async function tasksForClan(clanId) {
  await ensureTaskTables();
  const clan = await repo.clanDetails(clanId);
  if (!clan) reject(404, 'Không tìm thấy dòng họ');
  return { clan, tasks: await repo.tasksForClan(clanId) };
}

const normalizeOptionalString = (value) => (value == null ? "" : String(value).trim());

const managerPayloadPresent = (body = {}) => {
  return [
    body.manager_email,
    body.manager_password,
    body.manager_surname,
    body.manager_middle_name,
    body.manager_first_name,
    body.manager_display_name,
  ].some((value) => normalizeOptionalString(value) !== "");
};

async function createManagerForClan(connection, clanId, body = {}) {
  const email = normalizeOptionalString(body.manager_email || body.email).toLowerCase();
  const password = String(body.manager_password || body.password || "");
  const surname = normalizeOptionalString(body.manager_surname || body.surname);
  const middleName = normalizeOptionalString(body.manager_middle_name || body.middle_name);
  const firstName = normalizeOptionalString(body.manager_first_name || body.first_name);
  const displayName =
    normalizeOptionalString(body.manager_display_name || body.display_name) ||
    buildDisplayNameFromParts(surname, middleName, firstName) ||
    email;

  if (!email || !password) reject(400, "Vui lòng nhập email và mật khẩu Manager phụ trách dòng họ");
  checkPassword(password, { email });
  if (!surname && !firstName && !displayName) reject(400, "Vui lòng nhập họ tên Manager phụ trách dòng họ");
  const hash = await bcrypt.hash(password, 10);
  const person = [clanId, displayName, firstName || null, middleName || null, surname || null];
  const ids = await insertManager(person, email, hash, connection);
  return { ...ids, email, display_name: displayName };
}

async function createClan(clanName, history, hallAddress, body) {
  return transaction(async connection => {
    if (await repo.nameExists(clanName, null, connection)) reject(409, "Dòng họ này đã tồn tại");
    const clanId = await repo.insertClan(connection, clanName, history, hallAddress);
    await ensureFreeSubscriptionForClan(clanId, connection);
    const manager = managerPayloadPresent(body) ? await createManagerForClan(connection, clanId, body) : null;
    return { clanId, manager };
  });
}

async function updateClan(clanId, clanName, details) {
  const clan = await repo.findClan(clanId);
  if (!clan) reject(404, 'Không tìm thấy dòng họ');
  const current = String(clan.clan_name || '').trim();
  if (current.localeCompare(clanName, 'vi', { sensitivity: 'accent' }) !== 0
      && await repo.nameExists(clanName, clanId)) {
    reject(409, 'Tên dòng họ này đã tồn tại');
  }
  await updateClanDetails(clanId, clanName, details);
}

// Chỉ tài khoản thuộc riêng dòng họ mới bị xóa theo. Admin và người có hồ sơ (hoặc vai trò) ở họ khác được giữ lại.
const belongsOnlyTo = (clanId) => (account) => {
  if (isRoleId(account.role_id, ADMIN)) return false;
  if (account.person_clan_id != null) return Number(account.person_clan_id) === clanId;
  return Number(account.other_clans) === 0;
};

async function deleteClan(clanId) {
  return transaction(async connection => {
    if (!await repo.findClan(clanId, connection)) reject(404, 'Không tìm thấy dòng họ');
    const linked = await repo.accountsLinkedToClan(connection, clanId);
    const accountIds = linked.filter(belongsOnlyTo(clanId)).map((account) => Number(account.id));
    await repo.deleteClan(connection, clanId, accountIds);
    return accountIds;
  });
}

module.exports = { listClans, tasksForClan, createClan, updateClan, deleteClan, loadClanTreeForAdmin };
