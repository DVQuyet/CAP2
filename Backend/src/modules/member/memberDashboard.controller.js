const db = require("../../config/db");
const { getTreeEditSessionForAccount, readTreeEditKeyFromRequest } = require("../../shared/utils/treeEditPermissions");
const { getTreeLayoutSettings } = require("../../shared/utils/treeLayoutSettings");
const { ensureFamilyRelationshipColumns } = require("../genealogy/familyRelation.service");
const { TREE_CHILD_COLUMNS, TREE_FAMILY_COLUMNS, TREE_PERSON_EXTRA_COLUMNS } = require("../genealogy/treeQueries");
const { applyFamilyVisibility } = require("../genealogy/treeVisibility");
const { canSeeAllContacts, redactContactFields } = require("../genealogy/contactPrivacy");
const { ensureArchivedMembersTable } = require("../manager/archive.service");
const { ensureProfileCompletedColumn } = require("../../shared/utils/profileCompletion");
const { ACTIVE_TREE_MEMBER_WHERE_SQL, ARCHIVED_MEMBER_JOIN_SQL, filterTreeRelationsForVisiblePeople } = require("../manager/common.service");
const {
  fmtSqlDate,
  getAccountContext,
  getOwnedFamilyRelations,
  buildProfilePayload,
} = require("./memberAccount.helpers");
const { ensureTaskTables } = require("./memberTasks.helpers");
const { buildFamilyTree } = require("./memberTree.service");

exports.getDashboard = async (req, res) => {
  try {
    await ensureProfileCompletedColumn();
    await ensureTaskTables();
    const accountId = req.user.id;
    const context = await getAccountContext(accountId);
    if (!context) {
      return res.status(404).json({ success: false, message: "Không tìm thấy tài khoản" });
    }

    const clanId = context.clan_id;
    let treeMembers = [];
    let reminders = [];
    let assignedTasks = [];
    let notifications = [];
    let familyTree = { roots: [] };
    let families = [];
    let children = [];
    let layoutSettings = { line_routes: {}, card_sizes: {} };

    if (clanId) {
      await ensureFamilyRelationshipColumns();
      await ensureArchivedMembersTable();
      const [rawPeopleRows] = await db.query(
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
          ORDER BY p.generation, p.display_order, p.surname, p.middle_name, p.first_name, p.id
        `,
        [clanId]
      );
      // Thành viên thường không nhận SĐT/email/địa chỉ của người khác, trừ những người nằm trong phạm vi khóa sửa tạm đang dùng.
      const editKey = canSeeAllContacts(req.user) ? "" : readTreeEditKeyFromRequest(req);
      const editSession = editKey ? await getTreeEditSessionForAccount(accountId, editKey) : null;
      const peopleRows = redactContactFields(rawPeopleRows, {
        user: req.user,
        viewerPersonId: context.person_id,
        editablePersonIds: editSession?.allowedNodeIds || [],
      });
      treeMembers = peopleRows.map((person) => ({
        ...person,
        birth_date: fmtSqlDate(person.birth_date),
        death_date: fmtSqlDate(person.death_date),
      }));

      const [familyRows] = await db.query(
        `SELECT ${TREE_FAMILY_COLUMNS}
         FROM families WHERE clan_id = ? ORDER BY id ASC`,
        [clanId]
      );
      const [childRows] = await db.query(
        `
          SELECT ${TREE_CHILD_COLUMNS}
          FROM families f
          STRAIGHT_JOIN children c ON c.family_id = f.id
          WHERE f.clan_id = ?
          ORDER BY c.family_id, c.sort_order, c.id
        `,
        [clanId]
      );
      const scoped = applyFamilyVisibility({ people: peopleRows, families: familyRows, children: childRows }, req.user);
      if (scoped.people.length !== peopleRows.length) {
        const visibleIds = new Set(scoped.people.map((person) => Number(person.id)));
        treeMembers = treeMembers.filter((person) => visibleIds.has(Number(person.id)));
      }
      const visibleTree = filterTreeRelationsForVisiblePeople(scoped.families, scoped.children, scoped.people);
      families = visibleTree.familyRows.map((family) => ({
        ...family,
        marriage_date: family.marriage_date ? String(family.marriage_date).slice(0, 10) : null,
        ended_at: family.ended_at ? String(family.ended_at).slice(0, 10) : null,
      }));
      children = visibleTree.childRows;
      layoutSettings = await getTreeLayoutSettings(clanId);
      familyTree = buildFamilyTree(scoped.people, visibleTree.familyRows, visibleTree.childRows);

      const [eventRows] = await db.query(
        `
          SELECT id, title, event_date, description
          FROM events
          WHERE clan_id = ?
          ORDER BY event_date DESC, id DESC
          LIMIT 50
        `,
        [clanId]
      );
      reminders = eventRows;

      const [taskRows] = await db.query(
        `
          SELECT
            a.id,
            a.task_id,
            t.title,
            t.description,
            t.due_date,
            t.created_at,
            t.event_id,
            e.title AS event_title,
            e.event_date,
            e.description AS event_description,
            a.status,
            a.assigned_at,
            a.completed_at,
            COALESCE(pm.display_name, am.email, 'Manager') AS manager_name
          FROM manager_task_assignments a
          INNER JOIN manager_tasks t ON t.id = a.task_id
          LEFT JOIN events e ON e.id = t.event_id
          INNER JOIN accounts am ON am.id = t.manager_account_id
          LEFT JOIN people pm ON pm.id = am.person_id
          WHERE a.member_account_id = ?
          ORDER BY
            CASE a.status
              WHEN 'assigned' THEN 0
              WHEN 'in_progress' THEN 1
              WHEN 'completed' THEN 2
              ELSE 3
            END,
            t.created_at DESC,
            a.id DESC
        `,
        [accountId]
      );
      assignedTasks = taskRows;

      const [notificationRows] = await db.query(
        `
          SELECT id, type, title, message, is_read, link_url, created_at
          FROM notifications
          WHERE receiver_account_id = ?
             OR (
                  receiver_account_id IS NULL
                  AND receiver_person_id = ?
                )
          ORDER BY created_at DESC, id DESC
          LIMIT 50
        `,
        [accountId, context.person_id || 0]
      );
      notifications = notificationRows;
    }

    const discoverItems = [
      {
        title: context.clan_name || "Chưa liên kết dòng họ",
        desc: context.clan_name
          ? `Dòng họ hiện tại có ${treeMembers.length} thành viên.`
          : "Tài khoản của bạn chưa liên kết dòng họ.",
        tag: "Dòng họ",
      },
      ...treeMembers.map((m) => ({
        title: m.display_name || [m.surname, m.middle_name, m.first_name].filter(Boolean).join(" "),
        desc: `Đời thứ ${m.generation || "—"} • ${m.hometown || "Chưa cập nhật"}`,
        tag: "Thành viên",
      })),
    ];

    const relations = await getOwnedFamilyRelations(context.person_id);

    return res.json({
      success: true,
      profile: buildProfilePayload(context, relations),
      clan: {
        clan_id: context.clan_id,
        clan_name: context.clan_name,
        history: context.clan_history,
        hall_address: context.clan_hall_address,
        tree_style: layoutSettings.tree_style || {},
      },
      treeMembers,
      families,
      children,
      layoutSettings,
      familyTree,
      discoverItems,
      reminders,
      assignedTasks,
      notifications,
    });
  } catch (error) {
    console.error("getDashboard error:", error);
    return res.status(500).json({ success: false, message: "Lỗi lấy dữ liệu trang thành viên" });
  }
};
