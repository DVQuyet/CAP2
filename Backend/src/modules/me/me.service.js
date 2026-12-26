const jwt = require("jsonwebtoken");
const { getJwtSecret } = require("../../config/jwt");
const db = require("../../config/db");
const { getRoleName } = require("../../config/roles");
const { ensureProfileCompletedColumn } = require("../../shared/utils/profileCompletion");
const { can, isAdmin: isAdminRole } = require('../../config/permissions');
const { beginCapacityTransaction, checkNewMember } = require("../invitations/invitationGate.service");
const { withoutHiddenPeople } = require("../genealogy/hiddenPeople.service");
const { ensureArchivedMembersTable } = require("../manager/archive.service");
const repository = require("./me.repository");

const success = body => ({ body });
const failure = (status, message) => ({ status, body: { success: false, message } });

async function withConnection(run, onError) {
  const connection = await db.getConnection();
  try {
    return await run(connection);
  } catch (error) {
    try { await connection.rollback(); } catch (_) {}
    return onError(error);
  } finally {
    connection.release();
  }
}

function normalizeText(value) {
  return String(value ?? "").trim();
}

function splitFullName(fullName) {
  const parts = normalizeText(fullName).split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { surname: "", middle_name: "", first_name: "" };
  if (parts.length === 1) return { surname: "", middle_name: "", first_name: parts[0] };
  if (parts.length === 2) return { surname: parts[0], middle_name: "", first_name: parts[1] };
  return {
    surname: parts[0],
    middle_name: parts.slice(1, -1).join(" "),
    first_name: parts[parts.length - 1],
  };
}

function normalizeGender(value) {
  const raw = String(value ?? "").trim().toLowerCase();
  if (raw === "male" || raw === "1" || raw === "nam") return 1;
  if (raw === "female" || raw === "2" || raw === "nu" || raw === "nữ") return 2;
  if (raw === "other" || raw === "0" || raw === "unknown") return null;
  return undefined;
}

function normalizeDate(value) {
  const text = normalizeText(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}

function toPositiveId(value) {
  const id = Number(value);
  return Number.isFinite(id) && id > 0 ? id : null;
}

function buildPersonName(person) {
  if (!person) return null;
  const display = normalizeText(person.display_name);
  if (display) return display;
  return [person.surname, person.middle_name, person.first_name]
    .map((part) => normalizeText(part))
    .filter(Boolean)
    .join(" ") || `Thành viên #${person.id || person.person_id}`;
}

// Người được chọn có thể bị ẩn khỏi thành viên thường sau lúc chọn: xét lại như khi chọn mới.
async function canStillView(connection, account, person, clanId) {
  if (isAdminRole(account)) return true;
  if (Number(person.clan_id) !== clanId) return false;
  return (await withoutHiddenPeople(clanId, { role_id: account.role_id }, [person], row => row.id, connection)).length > 0;
}

// Người mà tài khoản đang đại diện. "Góc nhìn" đã lưu (account_people) chỉ dùng khi người đó còn trong dòng họ hiện tại
// của tài khoản: chuyển họ rồi mà dòng cũ còn đó thì không được mở lại dữ liệu họ cũ. Admin không gắn với họ nào nên không xét.
async function findCurrentPerson(connection, account, clanId) {
  const mappedId = toPositiveId(account.mapped_person_id);
  const ownId = toPositiveId(account.account_person_id) || toPositiveId(account.membership_person_id);
  if (mappedId && mappedId !== ownId && (clanId || isAdminRole(account))) {
    await ensureArchivedMembersTable(connection);
    const mapped = await repository.findSavedViewPerson(connection, mappedId);
    if (mapped && await canStillView(connection, account, mapped, clanId)) return mapped;
  }
  return ownId ? repository.findContextPerson(connection, ownId) : null;
}

async function resolveMyContext(connection, accountId) {
  await repository.ensureAccountPeopleTable();
  const account = await repository.getAccountBaseContext(connection, accountId);
  if (!account) return null;

  // Cùng thứ tự với getAccountContext của module member: họ của hồ sơ chính, rồi liên kết đang hoạt động.
  const officialClanId = toPositiveId(account.own_clan_id) || toPositiveId(account.membership_clan_id);
  const person = await findCurrentPerson(connection, account, officialClanId);
  const clanId = toPositiveId(person?.clan_id) || officialClanId;

  const clan = clanId ? await repository.findClan(connection, clanId) : null;

  return {
    account,
    person,
    clan,
    accountId: account.account_id,
    clanId: clanId || null,
    currentMemberId: person?.id || null,
    currentMemberName: buildPersonName(person),
  };
}

function signAuthToken(account) {
  const secret = getJwtSecret();
  const roleName = getRoleName(account.role_id);

  return jwt.sign(
    {
      id: account.id,
      account_id: account.id,
      person_id: account.person_id,
      role_id: account.role_id,
      role_name: roleName,
      role: roleName,
      email: account.email,
      profile_completed: Number(account.profile_completed || 0),
    },
    secret,
    { expiresIn: "24h" }
  );
}

function buildUser(account) {
  const roleName = getRoleName(account.role_id);
  return {
    id: account.id,
    account_id: account.id,
    person_id: account.person_id,
    role_id: account.role_id,
    role_name: roleName,
    role: roleName,
    status: account.status,
    email: account.email,
    name: account.display_name || account.email,
    display_name: account.display_name || "",
    profile_completed: Number(account.profile_completed || 0),
  };
}

// Đã có hồ sơ thì họ của hồ sơ là chuẩn; liên kết, lời mời chỉ dùng khi chưa có hồ sơ.
async function resolveClanId(connection, account, jwtClanId) {
  const person = account.person_id ? await repository.findContextPerson(connection, account.person_id) : null;
  if (person?.clan_id) return person.clan_id;

  const membershipClanId = await repository.findMembershipClan(connection, account.id);
  if (membershipClanId) return membershipClanId;

  const invitedClanId = Number(jwtClanId);
  if (Number.isFinite(invitedClanId) && invitedClanId > 0) return invitedClanId;
  return repository.findInviteClan(connection, account.id);
}

async function resolveInviteGeneration(connection, accountId, jwtGeneration) {
  const tokenGeneration = Number(jwtGeneration);
  if (Number.isInteger(tokenGeneration) && tokenGeneration > 0) return tokenGeneration;

  const generation = Number(await repository.findInviteGeneration(connection, accountId));
  return Number.isInteger(generation) && generation > 0 ? generation : null;
}

function profileFields(body) {
  const fields = {};
  if ("full_name" in body || "display_name" in body) {
    fields.display_name = normalizeText(body.full_name || body.display_name);
    Object.assign(fields, splitFullName(fields.display_name));
  }
  if ("gender" in body) fields.gender = normalizeGender(body.gender);
  if ("birth_date" in body) fields.birth_date = normalizeDate(body.birth_date);
  for (const key of ["phone", "address", "hometown", "bio", "avatar_url"]) {
    if (Object.hasOwn(body, key)) fields[key] = normalizeText(body[key]) || null;
  }
  return fields;
}

async function saveProfilePerson(connection, account, clanId, fields, jwtGeneration) {
  if (account.person_id) {
    return repository.updateProfilePerson(connection, account, fields);
  }

  const generation = await resolveInviteGeneration(connection, account.id, jwtGeneration);
  return repository.createProfilePerson(connection, account, clanId, fields, generation);
}

async function updateMyProfile(connection, accountId, user, body) {
  await ensureProfileCompletedColumn();
  await beginCapacityTransaction(connection);
  const account = await repository.findAccountForUpdate(connection, accountId);
  if (!account) {
    await connection.rollback();
    return failure(404, "Không tìm thấy tài khoản.");
  }

  const fields = profileFields(body || {});
  const completing = !account.person_id || Number(account.profile_completed) === 0;
  if ((completing || "display_name" in fields) && !fields.display_name) {
    await connection.rollback();
    return failure(400, "Vui lòng nhập họ và tên.");
  }
  if ((completing || "gender" in fields) && fields.gender === undefined) {
    await connection.rollback();
    return failure(400, "Vui lòng chọn giới tính.");
  }
  // Hồ sơ đã hoàn thiện: tiểu sử và ảnh đại diện của thành viên phải qua duyệt, như khi gửi ở trang hồ sơ.
  if (!completing && !can({ role_id: account.role_id }, "content.autoApprove")) {
    if (fields.bio || fields.avatar_url) {
      await connection.rollback();
      return failure(403, "Tiểu sử và ảnh đại diện cần quản lý duyệt. Hãy gửi yêu cầu cập nhật ở trang hồ sơ.");
    }
    delete fields.bio;
    delete fields.avatar_url;
  }
  const clanId = await resolveClanId(connection, account, user?.invite_clan_id);
  if (!clanId) {
    await connection.rollback();
    return failure(400, "Không xác định được dòng họ của lời mời.");
  }
  const refused = account.person_id ? null : await checkNewMember(connection, clanId);
  if (refused) {
    await connection.rollback();
    return refused;
  }

  const personId = await saveProfilePerson(connection, account, clanId, fields, user?.invite_generation);
  const fresh = await repository.completeProfile(connection, accountId, clanId, personId, Boolean(account.person_id));
  await connection.commit();

  return success({
    success: true,
    message: "Đã hoàn thiện hồ sơ.",
    token: signAuthToken(fresh),
    user: buildUser(fresh),
    profile: {
      account_id: fresh.id,
      person_id: fresh.person_id,
      email: fresh.email,
      display_name: fresh.display_name,
      full_name: fresh.display_name,
      gender: fresh.gender,
      generation: fresh.generation,
      clan_id: clanId,
      profile_completed: 1,
    },
  });
}

async function getMyContext(user) {
  const accountId = toPositiveId(user?.id || user?.account_id);
  if (!accountId) return failure(401, "Chưa đăng nhập.");

  const context = await resolveMyContext(db, accountId);
  if (!context) return failure(404, "Không tìm thấy tài khoản.");

  return success({
    success: true,
    accountId: context.accountId,
    clanId: context.clanId,
    clanName: context.clan?.clan_name || null,
    currentMemberId: context.currentMemberId,
    currentMemberName: context.currentMemberName,
    needsPersonSelection: Boolean(context.clanId && !context.currentMemberId),
    roleId: context.account.role_id,
    status: context.account.status,
    profileCompleted: Number(context.account.profile_completed || 0),
  });
}

async function listContextPeople(user, query) {
  const accountId = toPositiveId(user?.id || user?.account_id);
  if (!accountId) return failure(401, "Chưa đăng nhập.");

  const context = await resolveMyContext(db, accountId);
  if (!context?.clanId) {
    return { status: 400, body: {
      success: false,
      code: "CLAN_CONTEXT_REQUIRED",
      message: "Tài khoản chưa liên kết dòng họ.",
    } };
  }

  const search = normalizeText(query.search || query.q).toLowerCase();
  const limit = Math.min(Math.max(Number(query.limit || 80), 1), 200);
  await ensureArchivedMembersTable();
  const found = await repository.listContextPeople(context.clanId, search, limit);
  const rows = await withoutHiddenPeople(context.clanId, user, found, person => person.id);

  return success({
    success: true,
    clanId: context.clanId,
    people: rows.map((person) => ({
      id: person.id,
      name: buildPersonName(person),
      display_name: person.display_name,
      gender: person.gender,
      generation: person.generation,
      birth_date: person.birth_date,
      death_date: person.death_date,
    })),
  });
}

async function setCurrentPerson(connection, user, body) {
  const accountId = toPositiveId(user?.id || user?.account_id);
  const personId = toPositiveId(body?.personId || body?.person_id);
  const requestedClanId = toPositiveId(body?.clanId || body?.clan_id);
  if (!accountId || !personId) {
    return failure(400, "accountId hoặc personId không hợp lệ.");
  }

  await repository.ensureAccountPeopleTable();
  await ensureArchivedMembersTable(connection);
  // READ COMMITTED: chờ khóa hồ sơ xong phải thấy người vừa nhận hồ sơ đó.
  await beginCapacityTransaction(connection);

  const context = await resolveMyContext(connection, accountId);
  if (!context) {
    await connection.rollback();
    return failure(404, "Không tìm thấy tài khoản.");
  }

  const person = await repository.findPersonForUpdate(connection, personId);
  if (!person) {
    await connection.rollback();
    return failure(404, "Không tìm thấy thành viên trong gia phả.");
  }

  const clanId = toPositiveId(person.clan_id);
  // Chỉ chọn người trong dòng họ của chính tài khoản; clanId client gửi lên không được mở rộng phạm vi (trừ admin).
  const allowedClanId = isAdminRole(user) ? (requestedClanId || context.clanId) : context.clanId;
  if (!clanId || !allowedClanId || Number(clanId) !== Number(allowedClanId)) {
    await connection.rollback();
    return failure(403, "Thành viên không thuộc dòng họ hiện tại.");
  }
  // Người bị ẩn trên cây: trả lời như không tồn tại, không để lộ tên.
  if (!(await withoutHiddenPeople(clanId, user, [person], row => row.id, connection)).length) {
    await connection.rollback();
    return failure(404, "Không tìm thấy thành viên trong gia phả.");
  }
  if (person.is_living !== null && person.is_living !== undefined && Number(person.is_living) === 0) {
    await connection.rollback();
    return failure(400, "Không thể chọn người đã mất làm hồ sơ của bạn.");
  }
  // Hồ sơ đã thuộc tài khoản khác thì không cho nhận.
  if (await repository.hasOtherOwner(connection, personId, accountId)) {
    await connection.rollback();
    return failure(409, "Hồ sơ này đã gắn với một tài khoản khác. Hãy nhờ quản lý dòng họ kiểm tra.");
  }

  // Chỉ lưu "góc nhìn" cho trợ lý (account_people). Không ghi accounts.person_id hay account_clans:
  // các trang khác dùng hai chỗ đó để biết hồ sơ của tài khoản (sửa hồ sơ, quyền), việc gắn chính thức do quản lý làm.
  await repository.setDefaultPerson(connection, accountId, personId, clanId);
  await connection.commit();

  return success({
    success: true,
    accountId,
    clanId,
    currentMemberId: personId,
    currentMemberName: buildPersonName(person),
  });
}

module.exports = {
  withConnection, toPositiveId, updateMyProfile, getMyContext, listContextPeople, setCurrentPerson,
  ensureAccountPeopleTable: repository.ensureAccountPeopleTable,
};
