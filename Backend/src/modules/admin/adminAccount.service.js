const { updatePasswordHash } = require('../../shared/utils/passwordChange');
const bcrypt = require("bcryptjs");
const { ADMIN, MANAGER, MEMBER, ROLE_IDS, isRoleId } = require("../../config/permissions");
const { assertAllowed, transaction, reject, checkPassword } = require('./adminTransaction');
const { checkClanMove } = require('../genealogy/clanMove.service');
const repo = require('./adminAccount.repository');

const buildDisplayNameFromParts = (surname, middleName, firstName) => {
  const s = surname == null ? "" : String(surname).trim();
  const m = middleName == null ? "" : String(middleName).trim();
  const f = firstName == null ? "" : String(firstName).trim();
  return [s, m, f].filter(Boolean).join(" ").trim();
};

const normalizeText = (value) => (value == null ? "" : String(value).trim());
const normalizeNullable = (value) => {
  const text = normalizeText(value);
  return text === "" ? null : text;
};

async function profileValues(connection, data, fallbackEmail) {
  const displayName = normalizeText(data.display_name)
    || buildDisplayNameFromParts(data.surname, data.middle_name, data.first_name) || fallbackEmail;
  const clanId = data.clan_id === null || data.clan_id === "" || data.clan_id === undefined ? null : Number(data.clan_id);
  if (clanId !== null && !Number.isFinite(clanId)) reject(400, "clan_id không hợp lệ");
  if (clanId !== null && !await repo.clanExists(clanId, connection)) reject(400, "Dòng họ không tồn tại");
  return [clanId, displayName, normalizeNullable(data.first_name), normalizeNullable(data.middle_name), normalizeNullable(data.surname)];
}

async function createManagerAccount(data) {
  const {
    email,
    password,
    surname,
    middle_name,
    first_name,
    gender,
    birth_date,
    hometown,
    generation,
    clan_id: bodyClanId,
  } = data;

  const emailTrim = String(email || "").trim().toLowerCase();
  const pwd = String(password || "");
  if (!emailTrim || !pwd) {
    reject(400, "Vui lòng nhập email và mật khẩu");
  }
  checkPassword(pwd, { email: emailTrim });
  const sn = surname != null ? String(surname).trim() : "";
  const mid = middle_name != null ? String(middle_name).trim() : "";
  const fn = first_name != null ? String(first_name).trim() : "";
  if (!sn && !fn) {
    reject(400, "Cần ít nhất họ hoặc tên");
  }

  const cid = Number(bodyClanId);
  if (!Number.isFinite(cid)) {
    reject(400, "Cần clan_id (dòng họ) hợp lệ");
  }
  if (!await repo.clanExists(cid)) reject(400, 'clan_id không tồn tại');
  const genRaw =
    generation === undefined || generation === null || String(generation).trim() === ""
      ? 1
      : Number(generation);
  const gen = Number.isFinite(genRaw) && genRaw > 0 ? genRaw : 1;

  let gVal = null;
  if (gender !== undefined && gender !== null && String(gender).trim() !== "") {
    const g = Number(gender);
    gVal = g === 1 || g === 2 ? g : null;
  }

  const bd = birth_date && String(birth_date).trim() !== "" ? String(birth_date).trim() : null;
  const ht = hometown != null ? String(hometown).trim() : "";

  const displayName = buildDisplayNameFromParts(sn, mid, fn) || emailTrim;
  const hashedPassword = await bcrypt.hash(pwd, 10);
  // Email trùng làm lệnh thứ hai lỗi: không để lại hồ sơ người mồ côi trên cây.
  return transaction(connection =>
    repo.insertManager([cid, displayName, fn, mid, sn, gVal, bd, ht, gen], emailTrim, hashedPassword, connection));
}

async function createAccount(body) {
  const email = normalizeText(body.email).toLowerCase();
  const password = String(body.password || "");
  const roleId = Number(body.role_id || ROLE_IDS[MEMBER]);
  const status = normalizeText(body.status) || "active";

  if (!email || !password) reject(400, "Vui lòng nhập email và mật khẩu");
  checkPassword(password, { email });
  if (![ROLE_IDS[MANAGER], ROLE_IDS[MEMBER]].includes(roleId)) reject(400, "Chỉ được tạo Manager hoặc Member");
  if (!["pending", "active", "rejected"].includes(status)) reject(400, "Trạng thái không hợp lệ");
  return transaction(async connection => {
    const values = await profileValues(connection, body, email);
    const clanId = values[0];
    const personId = await repo.insertPerson(connection, values);
    const hashedPassword = await bcrypt.hash(password, 10);
    const accountId = await repo.insertAccount(connection, email, hashedPassword, personId, roleId, status);
    if (isRoleId(roleId, MANAGER) && clanId !== null) {
      await repo.assignClan(connection, accountId, clanId, personId);
    }
    return { account_id: accountId, person_id: personId };
  });
}

async function updateSecurity(connection, targetId, selfId, acc, body) {
  let securityChanged = false;

  const email = normalizeText(body.email).toLowerCase();
  // Email của chính mình chỉ đổi ở trang hồ sơ, nơi có hỏi mật khẩu hiện tại.
  if (email && targetId === selfId && email !== normalizeText(acc.email).toLowerCase()) reject(400, "Email của chính bạn chỉ đổi được ở trang hồ sơ (cần mật khẩu hiện tại).");
  if (email) await repo.setEmail(connection, targetId, email);

  if (body.password != null && String(body.password).trim() !== "") {
    const pwd = String(body.password);
    checkPassword(pwd, { email: email || acc.email });
    const hashed = await bcrypt.hash(pwd, 10);
    // Đặt mật khẩu hộ: thu hồi token cũ của người đó (hiệu lực sau commit, xem bên dưới).
    await updatePasswordHash(connection, targetId, hashed);
    securityChanged = true;
  }

  if (body.role_id !== undefined) {
    if (targetId === selfId) reject(400, "Không thể đổi quyền của chính mình");
    if (isRoleId(acc.role_id, ADMIN)) reject(400, "Không chỉnh quyền tài khoản Admin qua màn hình này");
    const rid = Number(body.role_id);
    if (![ROLE_IDS[MANAGER], ROLE_IDS[MEMBER]].includes(rid)) reject(400, "Chỉ gán vai trò Manager hoặc Member");
    await repo.setRole(connection, targetId, rid);
    securityChanged = true;
  }

  if (body.status !== undefined) {
    const st = normalizeText(body.status);
    if (["pending", "active", "rejected"].includes(st)) {
      if (targetId === selfId && st !== "active") reject(400, "Không thể khóa tài khoản admin đang đăng nhập");
      await repo.setStatus(connection, targetId, st);
      securityChanged = true;
    }
  }
  return securityChanged;
}

const ACCOUNT_STATUSES = ['pending', 'active', 'rejected'];
const PROFILE_KEYS = ['display_name', 'first_name', 'middle_name', 'surname', 'clan_id'];

// Trường không gửi thì lấy giá trị đang lưu; đổi họ/đệm/tên mà không gửi tên hiển thị thì ghép lại tên hiển thị.
function mergeProfile(current, body) {
  const merged = { ...current };
  if (['first_name', 'middle_name', 'surname'].some(key => Object.hasOwn(body, key))) merged.display_name = null;
  for (const key of PROFILE_KEYS) if (Object.hasOwn(body, key)) merged[key] = body[key];
  return merged;
}

// Trả { securityChanged, clanIds }: clanIds là các dòng họ có cây thay đổi.
async function updateAccountAccess(targetId, selfId, body) {
  return transaction(async connection => {
    const acc = await repo.getAccount(connection, targetId);
    if (!acc) reject(404, 'Không tìm thấy tài khoản');
    const securityChanged = await updateSecurity(connection, targetId, selfId, acc, body);
    let personId = acc.person_id;
    const current = personId ? await repo.getProfile(connection, personId) : null;
    const status = ACCOUNT_STATUSES.includes(normalizeText(body.status)) ? normalizeText(body.status) : acc.status;
    let clanIds = (acc.status === 'active') !== (status === 'active') ? [current?.clan_id] : [];
    if (PROFILE_KEYS.some(key => Object.hasOwn(body, key))) {
      const values = await profileValues(connection, mergeProfile(current, body), normalizeText(body.email) || acc.email);
      assertAllowed(await checkClanMove(connection, personId, current?.clan_id ?? null, values[0], { accountActive: status === 'active' }));
      personId = await repo.saveProfile(connection, acc, values);
      clanIds = [current?.clan_id, values[0]];
    }
    if (Object.hasOwn(body, 'clan_id') || body.role_id !== undefined) {
      const roleId = body.role_id === undefined ? acc.role_id : Number(body.role_id);
      const clanSent = Object.hasOwn(body, 'clan_id');
      const wanted = clanSent ? body.clan_id : current?.clan_id;
      const clanId = wanted === null || wanted === "" || wanted === undefined ? null : Number(wanted);
      const staying = Number(current?.clan_id) === clanId;
      // Thành viên bị chuyển họ cũng cần liên kết mới: nhờ nó mà thông báo của họ cũ không hiện nữa.
      if ((isRoleId(roleId, MANAGER) || (clanSent && !staying)) && clanId !== null && Number.isFinite(clanId) && personId) {
        await repo.assignClan(connection, targetId, clanId, personId, staying);
      } else if (!isRoleId(roleId, MANAGER) || clanSent) {
        await repo.clearClans(connection, targetId);
      }
    }
    return { securityChanged, clanIds: [...new Set(clanIds.filter(Boolean).map(Number))] };
  });
}

async function deleteAccount(targetId, archivedByAccountId) {
  return transaction(async connection => {
    const account = await repo.getAccount(connection, targetId);
    if (!account) reject(404, "Không tìm thấy tài khoản");
    if (isRoleId(account.role_id, ADMIN)) reject(400, "Không xóa tài khoản Admin qua màn hình này");
    const archived = await repo.archivePersonOrAccountForAdmin({
      accountId: targetId, personId: account.person_id ? Number(account.person_id) : null,
      archivedByAccountId, reason: "Admin chuyển tài khoản/người trên cây vào kho lưu trữ", connection,
    });
    if (!archived.ok) reject(archived.status, archived.message);
    return archived;
  });
}

module.exports = {
  buildDisplayNameFromParts, listAccounts: repo.listAccounts, createManagerAccount, createAccount,
  updateAccountAccess, deleteAccount, archivePersonOrAccountForAdmin: repo.archivePersonOrAccountForAdmin,
};
