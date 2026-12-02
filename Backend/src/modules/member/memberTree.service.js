const db = require("../../config/db");
const { getTreeLayoutSettings } = require("../../shared/utils/treeLayoutSettings");
const { ensureFamilyRelationshipColumns } = require("../genealogy/familyRelation.service");
const { TREE_CHILD_COLUMNS, TREE_FAMILY_COLUMNS, TREE_PERSON_EXTRA_COLUMNS } = require("../genealogy/treeQueries");
const { ensureArchivedMembersTable } = require("../manager/archive.service");
const { ACTIVE_TREE_MEMBER_WHERE_SQL, ARCHIVED_MEMBER_JOIN_SQL, filterTreeRelationsForVisiblePeople } = require("../manager/common.service");
const { fmtSqlDate } = require("./memberAccount.helpers");

/**
 * Cây gia phả: gốc = đời 1 (hoặc đời nhỏ nhất nếu không có đời 1).
 * Con cái: bảng children + families; ưu tiên nối con với cha (father_id), không có cha thì mẹ.
 */
const buildFamilyTree = (peopleRows, familyRows, childRows) => {
  const peopleMap = Object.fromEntries(peopleRows.map((p) => [p.id, p]));
  const childrenByFamily = new Map();
  for (const row of childRows) {
    if (!childrenByFamily.has(row.family_id)) childrenByFamily.set(row.family_id, []);
    childrenByFamily.get(row.family_id).push(row.person_id);
  }

  const childrenByParent = new Map();
  const spouseByPrimary = new Map();
  for (const fam of familyRows) {
    const kids = childrenByFamily.get(fam.id) || [];
    const parentId = fam.father_id || fam.mother_id;
    if (!parentId) continue;
    if (!childrenByParent.has(parentId)) childrenByParent.set(parentId, []);
    const list = childrenByParent.get(parentId);
    for (const cid of kids) {
      if (!list.includes(cid)) list.push(cid);
    }
    if (kids.length > 0 && fam.father_id && fam.mother_id) {
      const spouseId = parentId === fam.father_id ? fam.mother_id : fam.father_id;
      if (!spouseByPrimary.has(parentId)) spouseByPrimary.set(parentId, spouseId);
    }
  }

  const sortRoots = (arr) =>
    [...arr].sort((a, b) => {
      const ak = (childrenByParent.get(a.id) || []).length;
      const bk = (childrenByParent.get(b.id) || []).length;
      if (ak > 0 && bk === 0) return -1;
      if (ak === 0 && bk > 0) return 1;
      return a.id - b.id;
    });

  let roots = sortRoots(peopleRows.filter((p) => Number(p.generation) === 1));
  if (roots.length === 0 && peopleRows.length > 0) {
    const gens = peopleRows.map((p) => Number(p.generation)).filter((g) => Number.isFinite(g) && g > 0);
    const minGen = gens.length ? Math.min(...gens) : 1;
    roots = sortRoots(peopleRows.filter((p) => Number(p.generation) === minGen));
  }

  const placed = new Set();

  const buildNode = (personId) => {
    const person = peopleMap[personId];
    if (!person) return null;
    if (placed.has(personId)) return null;
    placed.add(personId);
    const spouseId = spouseByPrimary.get(personId);
    let spouse = null;
    if (spouseId && peopleMap[spouseId] && !placed.has(spouseId)) {
      spouse = peopleMap[spouseId];
      placed.add(spouseId);
    }
    const rawChildIds = childrenByParent.get(personId) || [];
    const children = [];
    for (const cid of rawChildIds) {
      const childNode = buildNode(cid);
      if (childNode) children.push(childNode);
    }
    return { person, spouse, children };
  };

  const rootNodes = [];
  for (const r of roots) {
    if (placed.has(r.id)) continue;
    const node = buildNode(r.id);
    if (node) rootNodes.push(node);
  }

  return { roots: rootNodes };
};
/**
 * Cây gia phả + danh sách người cho một dòng họ (Admin).
 * Mỗi người có thể có `account_id` nếu đã liên kết tài khoản.
 */
const loadClanTreeForAdmin = async (clanId) => {
  const cid = Number(clanId);
  if (!Number.isFinite(cid)) return { error: "bad_id" };
  const layoutSettings = await getTreeLayoutSettings(cid);
  const [crows] = await db.query(
    "SELECT id, clan_name, history, tree_style FROM clans WHERE id = ? LIMIT 1",
    [cid]
  );
  if (!crows.length) return { error: "not_found" };
  const clan = { ...crows[0], tree_style: layoutSettings.tree_style || {} };
  await ensureFamilyRelationshipColumns();
  await ensureArchivedMembersTable();

  const [peopleRows] = await db.query(
    `
    SELECT p.id, p.display_name, p.first_name, p.middle_name, p.surname, p.generation, p.branch,
           p.hometown, p.address, p.birth_date, p.death_date, p.is_living, p.gender,
           p.phone, p.email,
           COALESCE(p.pending_avatar_url, p.avatar_url) AS avatar_url,
           COALESCE(p.pending_avatar_media_id, p.avatar_media_id) AS avatar_media_id,
           p.pending_avatar_url,
           p.pending_avatar_media_id,
           p.bio, p.note, p.tree_x, p.tree_y, p.display_order, ${TREE_PERSON_EXTRA_COLUMNS},
           a.id AS account_id,
           a.role_id
    FROM people p
    LEFT JOIN accounts a ON a.person_id = p.id
    ${ARCHIVED_MEMBER_JOIN_SQL}
    WHERE p.clan_id = ?
      ${ACTIVE_TREE_MEMBER_WHERE_SQL}
    ORDER BY p.generation, p.display_order, p.surname, p.first_name
  `,
    [cid]
  );

  const [familyRows] = await db.query(
    `SELECT ${TREE_FAMILY_COLUMNS}
     FROM families WHERE clan_id = ? ORDER BY id ASC`,
    [cid]
  );
  const [childRows] = await db.query(
    `
    SELECT ${TREE_CHILD_COLUMNS}
    FROM families f
    STRAIGHT_JOIN children c ON c.family_id = f.id
    WHERE f.clan_id = ?
    ORDER BY c.family_id, c.sort_order, c.id
  `,
    [cid]
  );

  const visibleTree = filterTreeRelationsForVisiblePeople(familyRows, childRows, peopleRows);
  const familyTree = buildFamilyTree(peopleRows, visibleTree.familyRows, visibleTree.childRows);
  return { 
    clan, 
    treeMembers: peopleRows.map(p => ({
      ...p,
      birth_date: fmtSqlDate(p.birth_date),
      death_date: fmtSqlDate(p.death_date),
    })), 
    families: visibleTree.familyRows.map(f => ({
      ...f,
      marriage_date: f.marriage_date ? String(f.marriage_date).slice(0, 10) : null,
      ended_at: f.ended_at ? String(f.ended_at).slice(0, 10) : null,
    })),
    children: visibleTree.childRows,
    layoutSettings,
    familyTree 
  };
};

module.exports = {
  buildFamilyTree,
  loadClanTreeForAdmin,
};
