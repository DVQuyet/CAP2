const { hasTimeZone } = require('../../shared/utils/isoCalendar');
const db = require("../../config/db");
const { isAdmin, isManager } = require("../../config/permissions");
const { applyFamilyVisibility, canSeeSensitiveRelations } = require("../genealogy/treeVisibility");
const { vietnamToday } = require('../../shared/utils/vietnamDate');
/** Ghép họ + tên đệm + tên → display_name (khoảng trắng gọn) */
const buildDisplayNameFromParts = (surname, middleName, firstName) => {
  const s = surname == null ? "" : String(surname).trim();
  const m = middleName == null ? "" : String(middleName).trim();
  const f = firstName == null ? "" : String(firstName).trim();
  return [s, m, f].filter(Boolean).join(" ").trim();
};

const fmtSqlDate = (d) => {
  if (!d) return null;
  // mysql2 trả DATE là nửa đêm giờ địa phương: đọc theo giờ địa phương (toISOString lùi một ngày ở múi giờ +7).
  if (d instanceof Date && !Number.isNaN(d.getTime())) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  const text = String(d).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text) && !hasTimeZone(text)) return text.slice(0, 10);
  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime())) return hasTimeZone(text) ? vietnamToday(parsed) : fmtSqlDate(parsed);
  return text.length >= 10 ? text.slice(0, 10) : text || null;
};

const getAccountContext = async (accountId) => {
  const sql = `
    SELECT 
      a.id AS account_id,
      a.email AS account_email,
      a.role_id,
      a.status,
      a.profile_completed,
      COALESCE(a.person_id, ac.person_id) AS person_id,
      p.display_name,
      p.first_name,
      p.middle_name,
      p.surname,
      p.hometown,
      p.gender,
      p.birth_date,
      p.generation,
      COALESCE(p.clan_id, ac.clan_id) AS clan_id,
      CASE WHEN ac.clan_id = COALESCE(p.clan_id, ac.clan_id) THEN ac.created_at END AS clan_joined_at,
      p.bio,
      p.avatar_url,
      p.avatar_media_id,
      p.pending_bio,
      p.pending_avatar_url,
      p.pending_avatar_media_id,
      p.moderation_status,
      p.moderation_reason,
      c.clan_name,
      c.history AS clan_history,
      c.hall_address AS clan_hall_address
    FROM accounts a
    LEFT JOIN account_clans ac ON ac.account_id = a.id AND ac.status = 'active'
    LEFT JOIN people p ON p.id = COALESCE(a.person_id, ac.person_id)
    LEFT JOIN clans c ON c.id = COALESCE(p.clan_id, ac.clan_id)
    WHERE a.id = ?
    ORDER BY ac.id ASC
    LIMIT 1
  `;
  const [rows] = await db.query(sql, [accountId]);
  return rows[0] || null;
};

// Admin được quản lý nội dung mọi dòng họ. Tác giả và manager chỉ trong dòng họ hiện tại của mình: chuyển họ thì hết quyền ở họ cũ.
const canModifyClanContent = async (user, authorId, contentClanId, context) => {
  if (isAdmin(user)) return true;
  const isAuthor = Number(user.id) > 0 && Number(user.id) === Number(authorId);
  if (!isAuthor && !isManager(user)) return false;
  context ??= await getAccountContext(user.id);
  return context?.clan_id != null && Number(context.clan_id) === Number(contentClanId);
};

const parseNullableId = (value) => {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const parseChildrenIds = (value) => {
  if (Array.isArray(value)) {
    return [...new Set(value.map((v) => Number(v)).filter((v) => Number.isFinite(v)))];
  }
  if (typeof value === "string") {
    return [
      ...new Set(
        value
          .split(",")
          .map((v) => Number(v.trim()))
          .filter((v) => Number.isFinite(v))
      ),
    ];
  }
  return [];
};

const ensurePeopleExist = async (ids) => {
  if (!ids || ids.length === 0) return true;
  const placeholders = ids.map(() => "?").join(",");
  const [rows] = await db.query(`SELECT id FROM people WHERE id IN (${placeholders})`, ids);
  return rows.length === ids.length;
};

const NO_RELATIONS = Object.freeze({ family_id: null, spouse_id: null, children_ids: [] });

const findFamiliesOf = async (personIds) => {
  const [rows] = await db.query(
    `SELECT id, father_id, mother_id, visibility
     FROM families WHERE father_id IN (?) OR mother_id IN (?)
     ORDER BY id ASC`,
    [personIds, personIds]
  );
  return rows;
};

// Gia đình người xem được thấy, cùng bộ lọc với cây. Bộ lọc giấu bên có ít quan hệ hơn nên cần cả các gia đình của người bạn đời.
const findVisibleFamily = async (personId, user) => {
  let families = await findFamiliesOf([personId]);
  if (!canSeeSensitiveRelations(user) && families.some((family) => family.visibility === "managers")) {
    const partners = families.flatMap((family) => [family.father_id, family.mother_id]).filter(Boolean);
    families = applyFamilyVisibility({ families: await findFamiliesOf([...new Set(partners)]) }, user).families;
  }
  return families.find((family) => [family.father_id, family.mother_id].some((id) => Number(id) === Number(personId)));
};

const getOwnedFamilyRelations = async (personId, user) => {
  const family = personId ? await findVisibleFamily(personId, user) : null;
  if (!family) return { ...NO_RELATIONS };

  const spouseId = Number(family.father_id) === Number(personId) ? family.mother_id : family.father_id;
  const [childrenRows] = await db.query(
    "SELECT person_id FROM children WHERE family_id = ? ORDER BY id ASC",
    [family.id]
  );

  return {
    family_id: family.id,
    spouse_id: spouseId || null,
    children_ids: childrenRows.map((r) => r.person_id),
  };
};

// Thông tin hồ sơ của tài khoản đang đăng nhập (dùng cho dashboard và GET /profile).
function buildProfilePayload(context, relations) {
  return {
    account_id: context.account_id,
    person_id: context.person_id,
    role_id: context.role_id,
    status: context.status,
    profile_completed: Number(context.profile_completed || 0),
    email: context.account_email,
    display_name: context.display_name,
    first_name: context.first_name,
    middle_name: context.middle_name,
    surname: context.surname,
    hometown: context.hometown,
    gender: context.gender,
    birth_date: context.birth_date,
    generation: context.generation,
    bio: context.bio,
    avatar_url: context.avatar_url,
    avatar_media_id: context.avatar_media_id,
    pending_bio: context.pending_bio,
    pending_avatar_url: context.pending_avatar_url,
    pending_avatar_media_id: context.pending_avatar_media_id,
    moderation_status: context.moderation_status,
    moderation_reason: context.moderation_reason,
    family_id: relations.family_id,
    spouse_id: relations.spouse_id,
    children_ids: relations.children_ids,
  };
}

module.exports = {
  buildDisplayNameFromParts,
  fmtSqlDate,
  getAccountContext,
  canModifyClanContent,
  parseNullableId,
  parseChildrenIds,
  ensurePeopleExist,
  getOwnedFamilyRelations,
  buildProfilePayload,
};
