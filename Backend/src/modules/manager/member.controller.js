const { invalidateAccountCache } = require('../../middleware/authMiddleware');
const { updatePasswordHash } = require('../../shared/utils/passwordChange');
const { rejectWeakPassword, weakPasswordBody } = require('../../shared/validation/passwordPolicy');
const { disconnectAccountSockets } = require('../../shared/utils/realtime');
const { MANAGER, MEMBER, can, isAdmin, isManager, isRoleId } = require('../../config/permissions');
const { ensureArchivedMembersTable } = require('./archive.service');
const {
    bcrypt,
    buildDisplayNameFromPartsMgr,
    buildTreeEditMemberName,
    createTemporaryTreeEditKeyRecord,
    db,
    deletePersonCompletely,
    ensureCanAddAccount,
    ensureMemberTreeEditKeysTable,
    fetchPeopleLabelsMap,
    fmtSqlDate,
    normalizeTreeEditKeyMemberIds,
    parseNullableId,
} = require('./common.service');
const {
    applyBloodlineForPerson,
    applyMarriageRelationsForPerson,
    applyMarriageToDraft,
    getChildBloodline,
    getOwnedFamilyRelations,
} = require('../genealogy/familyRelation.service');
const {
    normalizeBinaryGender,
    validatePersonLifeDates,
} = require('../genealogy/familyValidation.service');
const {
    RelationDraft,
    RelationError,
    evaluateAndCommit,
    readOverrideOptions,
    relationResultPayload,
    successExtras,
    withRelationTransaction,
} = require('../genealogy/relationCommand.service');


const NO_TABLE_OR_COLUMN_PURGE = new Set(['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR']);

const queryMaybePurge = async(connection, sql, params = []) => {
    try {
        return await connection.query(sql, params);
    } catch (error) {
        if (NO_TABLE_OR_COLUMN_PURGE.has(error.code)) {
            return [{ affectedRows: 0 }, []];
        }
        throw error;
    }
};

const extractArchivedPersonId = (archived) => {
    if (archived?.person_id) return Number(archived.person_id);
    try {
        const obj = typeof archived?.person_json === 'string' ? JSON.parse(archived.person_json || 'null') : archived?.person_json;
        return obj?.id ? Number(obj.id) : null;
    } catch (_) {
        return null;
    }
};

const purgeArchivedMemberRows = async({ rows, connection }) => {
    let deletedArchives = 0;
    const deletedAccountIds = [];
    const deletedPersonIds = [];

    for (const row of rows) {
        const archiveId = Number(row.id);
        const accountId = Number(row.account_id);
        const personId = extractArchivedPersonId(row);

        if (Number.isFinite(personId) && personId > 0) {
            const [exists] = await connection.query('SELECT id FROM people WHERE id = ? LIMIT 1', [personId]);
            if (exists.length) {
                await deletePersonCompletely(personId, { deleteAccounts: true, connection });
                deletedPersonIds.push(personId);
            }
        }

        if (Number.isFinite(accountId) && accountId > 0) {
            await queryMaybePurge(connection, 'DELETE FROM account_clans WHERE account_id = ?', [accountId]);
            const [accDelete] = await queryMaybePurge(connection, 'DELETE FROM accounts WHERE id = ?', [accountId]);
            if ((accDelete?.affectedRows || 0) > 0) deletedAccountIds.push(accountId);
        }

        const [archiveDelete] = await connection.query('DELETE FROM archived_members WHERE id = ?', [archiveId]);
        deletedArchives += archiveDelete?.affectedRows || 0;
    }

    return { deletedArchives, deletedAccountIds, deletedPersonIds };
};
const {
    assertCanManageAccount,
    canManageTarget,
    getManagedMemberFullContext,
    getManagerClanId,
    loadTreeEditKeyTargets,
    resolveManagedClanId,
} = require('./managerClan.service');

const relationHttpStatus = (result) => result?.requiresConfirmation ? 409 : 400;
const relationPayload = (result) => relationResultPayload(result);


const getMemberRelations = async(req, res) => {
    try {
        const targetAccountId = Number(req.params.id);
        const gate = await assertCanManageAccount(req, targetAccountId);
        if (!gate.ok) return res.status(gate.status).json({ success: false, message: gate.message });
        const { context } = gate;
        const bloodline = await getChildBloodline(context.person_id);
        const marriage = await getOwnedFamilyRelations(context.person_id);

        const labelIds = [];
        if (bloodline?.parent_father_id) labelIds.push(bloodline.parent_father_id);
        if (bloodline?.parent_mother_id) labelIds.push(bloodline.parent_mother_id);
        if (marriage.spouse_id) labelIds.push(marriage.spouse_id);
        if (Array.isArray(marriage.children_ids)) labelIds.push(...marriage.children_ids);
        for (const family of marriage.families || marriage.marriages || []) {
            if (family.spouse_id) labelIds.push(family.spouse_id);
            if (Array.isArray(family.children_ids)) labelIds.push(...family.children_ids);
        }
        const labelMap = await fetchPeopleLabelsMap(labelIds);

        const bloodlineOut = bloodline ? {
                family_id: bloodline.family_id,
                parent_father_id: bloodline.parent_father_id,
                parent_mother_id: bloodline.parent_mother_id,
                parent_father_name: bloodline.parent_father_id ?
                    labelMap.get(bloodline.parent_father_id) || null : null,
                parent_mother_name: bloodline.parent_mother_id ?
                    labelMap.get(bloodline.parent_mother_id) || null : null,
            } :
            null;

        const children_ids = marriage.children_ids || [];
        const children = children_ids.map((cid) => ({
            person_id: cid,
            name: labelMap.get(cid) || `Hồ sơ #${cid}`,
        }));

        return res.json({
            success: true,
            account_id: context.account_id,
            person_id: context.person_id,
            clan_id: context.clan_id,
            gender: context.gender,
            bloodline: bloodlineOut,
            marriage: {
                family_id: marriage.family_id,
                spouse_id: marriage.spouse_id,
                spouse_name: marriage.spouse_id ? labelMap.get(marriage.spouse_id) || null : null,
                relationship_status: marriage.relationship_status || 'active',
                marriage_date: fmtSqlDate(marriage.marriage_date),
                ended_at: fmtSqlDate(marriage.ended_at),
                relation_note: marriage.relation_note || null,
                children_ids,
                children,
                families: (marriage.families || marriage.marriages || []).map((family) => ({
                    ...family,
                    spouse_name: family.spouse_id ? labelMap.get(family.spouse_id) || family.spouse_name || null : null,
                    marriage_date: fmtSqlDate(family.marriage_date),
                    ended_at: fmtSqlDate(family.ended_at),
                    children: (family.children_ids || []).map((cid) => ({
                        person_id: cid,
                        id: cid,
                        name: labelMap.get(cid) || `Ho so #${cid}`,
                        display_name: labelMap.get(cid) || `Ho so #${cid}`,
                    })),
                })),
                is_married: Boolean(marriage.spouse_id),
            },
        });
    } catch (error) {
        console.error('getMemberRelations error:', error);
        res.status(500).json({ success: false, message: 'Lỗi lấy quan hệ thành viên' });
    }
};

const updateMemberRelations = async(req, res) => {
    try {
        const targetAccountId = Number(req.params.id);
        const mode = String(req.body.mode || '').toLowerCase();
        const gate = await assertCanManageAccount(req, targetAccountId);
        if (!gate.ok) return res.status(gate.status).json({ success: false, message: gate.message });
        const { context } = gate;

        let relationResult = null;
        if (mode === 'bloodline') {
            const parentFatherId = parseNullableId(req.body.parent_father_id);
            const parentMotherId = parseNullableId(req.body.parent_mother_id);
            relationResult = await applyBloodlineForPerson(context.person_id, context.clan_id, parentFatherId, parentMotherId, db, {
                ...req.body,
                user: req.user,
                permissionScope: 'all',
            });
            if (!relationResult.ok) return res.status(relationHttpStatus(relationResult)).json(relationPayload(relationResult));
        } else if (mode === 'marriage') {
            relationResult = await applyMarriageRelationsForPerson({ ...context, user: req.user, permissionScope: 'all' }, req.body);
            if (!relationResult.ok) return res.status(relationHttpStatus(relationResult)).json(relationPayload(relationResult));
        } else {
            return res.status(400).json({ success: false, message: 'mode phải là bloodline hoặc marriage' });
        }

        const bloodline = await getChildBloodline(context.person_id);
        const marriage = await getOwnedFamilyRelations(context.person_id);
        return res.json({
            success: true,
            message: 'Đã lưu quan hệ',
            ...successExtras(relationResult),
            bloodline: bloodline ? {
                family_id: bloodline.family_id,
                parent_father_id: bloodline.parent_father_id,
                parent_mother_id: bloodline.parent_mother_id,
            } : null,
            marriage: {
                family_id: marriage.family_id,
                spouse_id: marriage.spouse_id,
                children_ids: marriage.children_ids,
                families: marriage.families || marriage.marriages || [],
            },
        });
    } catch (error) {
        console.error('updateMemberRelations error:', error);
        res.status(500).json({ success: false, message: 'Lỗi lưu quan hệ' });
    }
};

const getAllMembers = async(req, res) => {
    try {
        await ensureArchivedMembersTable();
        let sql = `
            SELECT
                   a.id AS account_id,
                   COALESCE(a.email, p.email) AS email,
                   a.role_id,
                   COALESCE(a.status, 'no_account') AS status,
                   p.id AS person_id, p.display_name, p.first_name, p.middle_name, p.surname,
                   p.birth_date, p.death_date, p.is_living, p.clan_id, p.gender,
                   p.generation, p.branch, p.hometown, p.address, p.phone, p.email AS people_email,
                   p.avatar_url, p.bio, p.note
            FROM people p
            LEFT JOIN accounts a ON a.person_id = p.id AND a.role_id IN (2,3)
            LEFT JOIN archived_members am ON
                 (a.id IS NOT NULL AND am.account_id = a.id)
                 OR (CAST(JSON_UNQUOTE(JSON_EXTRACT(am.person_json, '$.id')) AS UNSIGNED) = p.id)
            WHERE am.id IS NULL
              AND NOT EXISTS (SELECT 1 FROM accounts pending WHERE pending.person_id = p.id AND pending.status = 'pending')
        `;

        const params = [];

        if (isManager(req.user)) {
            const clanId = await getManagerClanId(req.user.id);
            if (clanId === null) {
                return res.status(404).json({ success: false, message: 'Không xác định được clan của manager' });
            }
            sql += ' AND p.clan_id = ?';
            params.push(clanId);
        }

        sql += ' ORDER BY p.generation, p.surname, p.middle_name, p.first_name, p.id';

        const [results] = await db.query(sql, params);
        res.json(
            results.map((m) => ({
                ...m,
                birth_date: fmtSqlDate(m.birth_date),
                death_date: fmtSqlDate(m.death_date),
            }))
        );
    } catch (error) {
        console.error('getAllMembers error:', error);
        res.status(500).json({ success: false, message: 'Lỗi lấy danh sách thành viên' });
    }
};

const createTemporaryTreeEditKey = async(req, res) => {
    try {
        const memberAccountIds = normalizeTreeEditKeyMemberIds(req.body);
        if (!memberAccountIds.length) {
            return res.status(400).json({ success: false, message: 'member_account_ids khong hop le' });
        }

        const targetResult = await loadTreeEditKeyTargets(req, memberAccountIds);
        if (!targetResult.ok) {
            return res.status(targetResult.status).json({ success: false, message: targetResult.message });
        }

        const keys = [];
        for (const target of targetResult.targets) {
            const created = await createTemporaryTreeEditKeyRecord({
                memberAccountId: target.account_id,
                memberPersonId: target.person_id,
                clanId: target.clan_id,
                createdByAccountId: req.user.id,
            });

            keys.push({
                member_account_id: target.account_id,
                member_person_id: target.person_id,
                member_name: buildTreeEditMemberName(target),
                key: created.rawKey,
                expires_at: created.expiresAt,
                created_at: new Date(),
            });
        }

        const first = keys[0] || {};
        return res.json({
            success: true,
            keys,
            created_count: keys.length,
            member_account_id: first.member_account_id,
            member_person_id: first.member_person_id,
            member_name: first.member_name,
            key: first.key,
            expires_at: first.expires_at,
        });
    } catch (error) {
        console.error('createTemporaryTreeEditKey error:', error);
        return res.status(500).json({ success: false, message: 'Loi tao temporary edit key' });
    }
};

const getActiveTreeEditKeys = async(req, res) => {
    try {
        await ensureMemberTreeEditKeysTable();
        const clanId = await resolveManagedClanId(req);
        if (clanId == null) {
            return res.status(404).json({ success: false, message: 'Khong xac dinh duoc dong ho can quan ly' });
        }

        const [rows] = await db.query(
            `
            SELECT
                k.id,
                k.member_account_id,
                k.member_person_id,
                k.clan_id,
                k.raw_key,
                k.expires_at,
                k.created_at,
                k.created_by_account_id,
                p.display_name,
                p.first_name,
                p.middle_name,
                p.surname
            FROM member_tree_edit_keys k
            INNER JOIN people p ON p.id = k.member_person_id
            WHERE k.clan_id = ?
              AND k.expires_at > NOW()
            ORDER BY k.created_at DESC, k.id DESC
            `, [clanId]
        );

        return res.json({
            success: true,
            keys: rows.map((row) => ({
                id: row.id,
                member_account_id: row.member_account_id,
                member_person_id: row.member_person_id,
                member_name: buildTreeEditMemberName({...row, account_id: row.member_account_id }),
                key: row.raw_key || '',
                expires_at: row.expires_at,
                created_at: row.created_at,
                created_by_account_id: row.created_by_account_id,
            })),
        });
    } catch (error) {
        console.error('getActiveTreeEditKeys error:', error);
        return res.status(500).json({ success: false, message: 'Loi lay danh sach temporary edit key' });
    }
};

const getArchivedMembers = async(req, res) => {
    try {
        await ensureArchivedMembersTable();
        let sql = `
            SELECT id, account_id, archived_by_account_id, clan_id, archived_reason, archived_at,
                   JSON_EXTRACT(person_json, '$.id') AS person_id,
                   JSON_UNQUOTE(JSON_EXTRACT(person_json, '$.display_name')) AS display_name,
                   JSON_UNQUOTE(JSON_EXTRACT(account_json, '$.email')) AS email,
                   JSON_UNQUOTE(JSON_EXTRACT(person_json, '$.surname')) AS surname,
                   JSON_UNQUOTE(JSON_EXTRACT(person_json, '$.middle_name')) AS middle_name,
                   JSON_UNQUOTE(JSON_EXTRACT(person_json, '$.first_name')) AS first_name
            FROM archived_members
        `;
        const params = [];
        if (isManager(req.user)) {
            const clanId = await getManagerClanId(req.user.id);
            if (clanId === null) {
                return res.status(404).json({ success: false, message: 'Không xác định được clan của manager' });
            }
            sql += ' WHERE clan_id = ?';
            params.push(clanId);
        }
        sql += ' ORDER BY archived_at DESC, id DESC';
        const [rows] = await db.query(sql, params);
        const items = rows.map(({ person_id, display_name, ...row }) => ({
            ...row,
            account_json: row.email ? { email: row.email } : {},
            person_json: {
                id: person_id, display_name, surname: row.surname,
                middle_name: row.middle_name, first_name: row.first_name,
            },
        }));
        return res.json({ success: true, items });
    } catch (error) {
        console.error('getArchivedMembers error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi lấy kho lưu trữ thành viên' });
    }
};

const archiveMember = async(req, res) => {
    try {
        await ensureArchivedMembersTable();
        const targetAccountId = Number(req.params.id);
        if (!Number.isFinite(targetAccountId)) {
            return res.status(400).json({ success: false, message: 'account_id không hợp lệ' });
        }
        const reason = req.body?.reason ? String(req.body.reason).trim() : null;
        const gate = await withRelationTransaction(null, async conn => {
            const access = await assertCanManageAccount(req, targetAccountId, conn);
            if (!access.ok) return access;
            const { context } = access;
            const [personRows] = await conn.query(
                'SELECT id, display_name, surname, middle_name, first_name FROM people WHERE id = ? LIMIT 1',
                [context.person_id]
            );
            await conn.query(
                `INSERT INTO archived_members
                 (account_id, archived_by_account_id, clan_id, archived_reason, account_json, person_json)
                 VALUES (?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                    archived_by_account_id = VALUES(archived_by_account_id),
                    clan_id = VALUES(clan_id),
                    archived_reason = VALUES(archived_reason),
                    account_json = VALUES(account_json),
                    person_json = VALUES(person_json),
                    archived_at = CURRENT_TIMESTAMP`, [
                    targetAccountId,
                    req.user.id,
                    context.clan_id ?? null,
                    reason,
                    JSON.stringify({ email: context.account_email }),
                    personRows[0] ? JSON.stringify(personRows[0]) : null,
                ]
            );

            return access;
        });
        if (!gate.ok) return res.status(gate.status).json({ success: false, message: gate.message });

        invalidateAccountCache(targetAccountId);
        disconnectAccountSockets(req, targetAccountId);
        return res.json({ success: true, message: 'Đã chuyển thành viên vào kho lưu trữ.' });
    } catch (error) {
        console.error('archiveMember error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi lưu trữ thành viên' });
    }
};

// Kho cũ có thể chứa tài khoản đã đổi vai trò hoặc người được cấp tài khoản sau lúc lưu.
async function checkArchiveAccess(req, rows, connection) {
    if (isAdmin(req.user)) return;
    const clanId = await getManagerClanId(req.user.id, connection);
    if (clanId == null) throw new MemberUpdateError(404, { message: 'Không xác định được clan của manager' });
    if (rows.some(row => Number(row.clan_id) !== Number(clanId))) {
        throw new MemberUpdateError(403, { message: 'Chỉ được quản lý kho lưu trữ cùng dòng họ' });
    }
    const accountIds = rows.map(row => Number(row.account_id)).filter(id => id > 0);
    const personIds = rows.map(extractArchivedPersonId).filter(id => id > 0);
    const [targets] = await connection.query(
        `SELECT a.id AS account_id, a.role_id, p.clan_id FROM accounts a
         LEFT JOIN people p ON p.id = a.person_id
         WHERE a.id IN (?) OR a.person_id IN (?) FOR UPDATE`,
        [accountIds.length ? accountIds : [null], personIds.length ? personIds : [null]]
    );
    if (targets.some(target => !canManageTarget(req.user, target) || Number(target.clan_id) !== Number(clanId))) {
        throw new MemberUpdateError(403, { message: 'Manager chỉ được quản lý tài khoản thành viên cùng dòng họ.' });
    }
}

const deleteArchivedMemberPermanently = async(req, res) => {
    const connection = await db.getConnection();
    try {
        await ensureArchivedMembersTable();
        const archiveId = Number(req.params.id);
        if (!Number.isFinite(archiveId)) {
            return res.status(400).json({ success: false, message: 'archive_id không hợp lệ' });
        }

        await connection.beginTransaction();

        const [archivedRows] = await connection.query(
            'SELECT id, account_id, clan_id, person_json FROM archived_members WHERE id = ? LIMIT 1 FOR UPDATE', [archiveId]
        );
        if (!archivedRows.length) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: 'Không tìm thấy bản ghi lưu trữ' });
        }

        await checkArchiveAccess(req, archivedRows, connection);
        const result = await purgeArchivedMemberRows({ rows: archivedRows, connection });
        await connection.commit();

        return res.json({
            success: true,
            message: 'Đã xóa vĩnh viễn khỏi kho lưu trữ và database.',
            deleted: result,
        });
    } catch (error) {
        try { await connection.rollback(); } catch (_) {}
        if (error instanceof MemberUpdateError) return res.status(error.status).json(error.body);
        console.error('deleteArchivedMemberPermanently error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi xóa vĩnh viễn bản ghi lưu trữ' });
    } finally {
        connection.release();
    }
};


const deleteAllArchivedMembersPermanently = async(req, res) => {
    const connection = await db.getConnection();
    try {
        await ensureArchivedMembersTable();

        let sql = 'SELECT id, account_id, clan_id, person_json FROM archived_members';
        const params = [];

        if (isManager(req.user)) {
            const managerClanId = await getManagerClanId(req.user.id, connection);
            if (managerClanId == null) {
                return res.status(404).json({ success: false, message: 'Không xác định được clan của manager' });
            }
            sql += ' WHERE clan_id = ?';
            params.push(managerClanId);
        }

        await connection.beginTransaction();
        const [rows] = await connection.query(sql + ' FOR UPDATE', params);
        if (!rows.length) {
            await connection.commit();
            return res.json({ success: true, message: 'Kho lưu trữ đã trống.', deleted: { deletedArchives: 0, deletedAccountIds: [], deletedPersonIds: [] } });
        }

        await checkArchiveAccess(req, rows, connection);
        const result = await purgeArchivedMemberRows({ rows, connection });
        await connection.commit();

        return res.json({
            success: true,
            message: `Đã xóa vĩnh viễn ${result.deletedArchives} bản ghi khỏi kho lưu trữ và database.`,
            deleted: result,
        });
    } catch (error) {
        try { await connection.rollback(); } catch (_) {}
        if (error instanceof MemberUpdateError) return res.status(error.status).json(error.body);
        console.error('deleteAllArchivedMembersPermanently error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi xóa tất cả bản ghi lưu trữ' });
    } finally {
        connection.release();
    }
};

const restoreArchivedMember = async(req, res) => {
    try {
        await ensureArchivedMembersTable();
        const archiveId = Number(req.params.id);
        if (!Number.isFinite(archiveId)) {
            return res.status(400).json({ success: false, message: 'archive_id không hợp lệ' });
        }

        const accountId = await withRelationTransaction(null, async conn => {
            const [rows] = await conn.query(
                'SELECT account_id, clan_id, person_json FROM archived_members WHERE id = ? LIMIT 1 FOR UPDATE', [archiveId]
            );
            if (!rows.length) throw new MemberUpdateError(404, { message: 'Không tìm thấy bản ghi lưu trữ' });
            await checkArchiveAccess(req, rows, conn);
            await conn.query('DELETE FROM archived_members WHERE id = ?', [archiveId]);
            return Number(rows[0].account_id);
        });
        invalidateAccountCache();
        return res.json({
            success: true,
            message: 'Phục hồi thành viên thành công.',
            account_id: accountId,
        });
    } catch (error) {
        if (error instanceof MemberUpdateError) return res.status(error.status).json(error.body);
        console.error('restoreArchivedMember error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi phục hồi thành viên' });
    }
};

const createMember = async(req, res) => {
    try {
        const { email, password, surname, middle_name, first_name, gender, birth_date, hometown, generation, clan_id: bodyClanId, } = req.body;

        const emailTrim = String(email || '').trim().toLowerCase();
        const pwd = String(password || '');
        const shouldCreateAccount = Boolean(pwd);
        if (shouldCreateAccount && (!emailTrim || !pwd)) {
            return res.status(400).json({ success: false, message: 'Vui lòng nhập email và mật khẩu' });
        }
        if (shouldCreateAccount && rejectWeakPassword(res, pwd, { email: emailTrim })) return;
        const sn = surname != null ? String(surname).trim() : '';
        const mid = middle_name != null ? String(middle_name).trim() : '';
        const fn = first_name != null ? String(first_name).trim() : '';
        if (!sn && !fn) {
            return res.status(400).json({ success: false, message: 'Cần ít nhất họ hoặc tên' });
        }

        let clanId;
        if (isManager(req.user)) {
            clanId = await getManagerClanId(req.user.id);
            if (clanId == null) {
                return res.status(404).json({ success: false, message: 'Không xác định được clan của manager' });
            }
        } else {
            const cid = Number(bodyClanId);
            if (!Number.isFinite(cid)) {
                return res.status(400).json({ success: false, message: 'Admin cần gửi clan_id (mã dòng họ)' });
            }
            const [crows] = await db.query('SELECT id FROM clans WHERE id = ? LIMIT 1', [cid]);
            if (!crows.length) {
                return res.status(400).json({ success: false, message: 'clan_id không tồn tại' });
            }
            clanId = cid;
        }

        if (shouldCreateAccount) {
            const [emailRows] = await db.query('SELECT id FROM accounts WHERE email = ? LIMIT 1', [emailTrim]);
            if (emailRows.length) {
                return res.status(400).json({ success: false, message: 'Email da ton tai trong he thong' });
            }

            const accountLimitCheck = await ensureCanAddAccount(clanId);

            if (!accountLimitCheck.ok) {
                return res.status(accountLimitCheck.status).json({
                    success: false,
                    code: accountLimitCheck.code,
                    message: accountLimitCheck.message,
                    billing: accountLimitCheck.billing,
                });
            }
        }

        const genRaw = generation === undefined || generation === null || String(generation).trim() === '' ? 1 : Number(generation);
        const gen = Number.isFinite(genRaw) && genRaw > 0 ? genRaw : 1;

        let gVal = null;
        if (gender !== undefined && gender !== null && String(gender).trim() !== '') {
            const g = Number(gender);
            gVal = g === 1 || g === 2 ? g : null;
        }

        const bd = birth_date && String(birth_date).trim() !== '' ? String(birth_date).trim() : null;
        const ht = hometown != null ? String(hometown).trim() : '';

        const displayName = buildDisplayNameFromPartsMgr(sn, mid, fn) || emailTrim;

        const [personResult] = await db.query(
            `INSERT INTO people (clan_id, display_name, first_name, middle_name, surname, gender, birth_date, hometown, generation, email) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [clanId, displayName, fn, mid, sn, gVal, bd, ht, gen, emailTrim || null]
        );
        const personId = personResult.insertId;

        let accountId = null;

        if (shouldCreateAccount) {
            const hashedPassword = await bcrypt.hash(pwd, 10);
            const [accResult] = await db.query(
                `INSERT INTO accounts (email, password, person_id, role_id, status) VALUES (?, ?, ?, 3, 'active')`, [emailTrim, hashedPassword, personId]
            );
            accountId = accResult.insertId;
        }

        return res.status(201).json({
            success: true,
            message: 'Đã tạo thành viên mới (đã kích hoạt)',
            account_id: accountId,
            person_id: personId,
        });
    } catch (error) {
        console.error('createMember error:', error);
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ success: false, message: 'Email đã tồn tại trong hệ thống' });
        }
        return res.status(500).json({ success: false, message: 'Lỗi tạo thành viên' });
    }
};

const getMemberDetail = async(req, res) => {
    try {
        const targetAccountId = Number(req.params.id);
        if (!Number.isFinite(targetAccountId)) {
            return res.status(400).json({ success: false, message: 'account_id không hợp lệ' });
        }
        const gate = await assertCanManageAccount(req, targetAccountId);
        if (!gate.ok) return res.status(gate.status).json({ success: false, message: gate.message });

        const full = await getManagedMemberFullContext(targetAccountId);
        if (!full) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy thành viên' });
        }

        const marriage = await getOwnedFamilyRelations(full.person_id);
        const bloodline = await getChildBloodline(full.person_id);

        return res.json({
            success: true,
            member: {
                ...full,
                birth_date: fmtSqlDate(full.birth_date),
                death_date: fmtSqlDate(full.death_date),
                marriage,
                bloodline,
            },
        });
    } catch (error) {
        console.error('getMemberDetail error:', error);
        res.status(500).json({ success: false, message: 'Lỗi lấy chi tiết thành viên' });
    }
};

class MemberUpdateError extends Error {
    constructor(status, body) {
        super(body.message);
        this.status = status;
        this.body = { success: false, ...body };
    }
}

async function prepareAccountUpdate(conn, user, full, body) {
    const fields = {};
    const password = String(body.new_password || '');
    if (password.trim()) {
        const weak = weakPasswordBody(password, { email: body.email ?? full.email });
        if (weak) throw new MemberUpdateError(400, weak);
    }
    if (Object.hasOwn(body, 'email')) {
        fields.email = String(body.email || '').trim().toLowerCase();
        if (!fields.email) throw new MemberUpdateError(400, { message: 'Email không được để trống' });
        const [dup] = await conn.query('SELECT id FROM accounts WHERE email = ? AND id <> ?', [fields.email, full.account_id]);
        if (dup.length) throw new MemberUpdateError(400, { message: 'Email đã được tài khoản khác sử dụng' });
    }
    if (Object.hasOwn(body, 'status')) {
        const status = String(body.status || '').trim();
        if (!['pending', 'active', 'rejected'].includes(status)) {
            throw new MemberUpdateError(400, { message: 'Trạng thái tài khoản không hợp lệ' });
        }
        if (status === 'active' && full.status !== 'active') {
            const limit = await ensureCanAddAccount(full.clan_id);
            if (!limit.ok) {
                const { code, message, billing } = limit;
                throw new MemberUpdateError(limit.status, { code, message, billing });
            }
        }
        if (status !== full.status) fields.status = status;
    }
    if (can(user, 'account.assignRole') && Object.hasOwn(body, 'role_id')) {
        const roleId = Number(body.role_id);
        if (!isRoleId(roleId, MANAGER) && !isRoleId(roleId, MEMBER)) {
            throw new MemberUpdateError(400, { message: 'Vai trò chỉ hỗ trợ Manager hoặc Member' });
        }
        if (roleId !== Number(full.role_id)) fields.role_id = roleId;
    }
    return { fields, password: password.trim() ? password : null };
}

async function preparePersonUpdate(conn, user, full, body) {
    const has = key => Object.hasOwn(body, key);
    const person = { clan_id: full.clan_id, gender: full.gender, generation: full.generation,
        branch: full.branch, is_living: full.is_living };
    for (const key of ['surname', 'middle_name', 'first_name', 'hometown', 'address', 'phone',
        'people_email', 'zalo', 'facebook', 'avatar_url', 'bio', 'note']) {
        person[key] = has(key) ? String(body[key] ?? '').trim() : full[key] ?? '';
    }
    person.display_name = buildDisplayNameFromPartsMgr(person.surname, person.middle_name, person.first_name)
        || (full.display_name || '').trim();
    if (has('gender')) {
        if (body.gender === null || body.gender === '') person.gender = null;
        else person.gender = normalizeBinaryGender(body.gender) ?? full.gender;
    }
    if (has('generation')) {
        const n = Number(body.generation);
        person.generation = Number.isFinite(n) && n > 0 ? n : full.generation || 1;
    }
    if (has('branch')) {
        if (body.branch === null || body.branch === '') person.branch = null;
        else if (Number.isFinite(Number(body.branch))) person.branch = Number(body.branch);
    }
    if (has('is_living')) {
        const raw = body.is_living;
        person.is_living = raw === null || raw === '' || raw === 'unknown' || Number(raw) === -1
            ? null : raw === true || raw === 1 || raw === '1' ? 1 : 0;
    }
    const date = key => has(key) ? String(body[key] ?? '').trim() || null : full[key];
    person.birth_date = date('birth_date');
    person.death_date = person.is_living === 1 ? null : date('death_date');
    const dates = validatePersonLifeDates(person.birth_date, person.death_date);
    if (!dates.ok) throw new RelationError(dates);
    if (isAdmin(user) && has('clan_id') && Number.isFinite(Number(body.clan_id))) {
        person.clan_id = Number(body.clan_id);
        const [clans] = await conn.query('SELECT id FROM clans WHERE id = ? LIMIT 1', [person.clan_id]);
        if (!clans.length) throw new MemberUpdateError(400, { message: 'clan_id không tồn tại' });
    }
    return person;
}

async function saveMemberProfile(conn, full, person, body, user) {
    const id = full.person_id;
    const draft = await RelationDraft.load(conn, full.clan_id);
    const { display_name, gender, generation, birth_date, death_date, is_living } = person;
    draft.updatePerson(id, { display_name, gender, generation, birth_date, death_date, is_living });
    const has = key => Object.hasOwn(body, key);
    if (has('parent_father_id') || has('parent_mother_id')) {
        const parents = draft.parentLinksOf(id).find(link => ['biological', 'unknown'].includes(link.child_type));
        const family = parents ? draft.family(parents.family_id) : null;
        draft.setParents(id, {
            fatherId: has('parent_father_id') ? parseNullableId(body.parent_father_id) : family?.father_id || null,
            motherId: has('parent_mother_id') ? parseNullableId(body.parent_mother_id) : family?.mother_id || null,
        });
    }
    if (['family_id', 'spouse_id', 'children_ids', 'marriage_date', 'relationship_status', 'ended_at',
        'relation_note', 'union_type', 'wife_rank', 'husband_rank'].some(has)) {
        applyMarriageToDraft(draft, { person_id: id }, body);
    }
    await conn.query(
        `UPDATE people SET clan_id = ?, display_name = ?, first_name = ?, middle_name = ?, surname = ?,
         gender = ?, birth_date = ?, death_date = ?, is_living = ?, generation = ?, branch = ?,
         hometown = ?, address = ?, phone = ?, email = ?, zalo = ?, facebook = ?, avatar_url = ?, bio = ?, note = ?
         WHERE id = ?`,
        [person.clan_id, display_name, person.first_name, person.middle_name, person.surname, gender,
            birth_date, death_date, is_living, generation, person.branch, person.hometown, person.address,
            person.phone, person.people_email, person.zalo, person.facebook, person.avatar_url || null, person.bio, person.note, id]
    );
    await evaluateAndCommit(draft, readOverrideOptions(body, user, 'all'), 'update_member');
}

const updateMemberByManager = async(req, res) => {
    try {
        const targetAccountId = Number(req.params.id);
        if (!Number.isFinite(targetAccountId)) {
            return res.status(400).json({ success: false, message: 'account_id không hợp lệ' });
        }
        const revoke = await withRelationTransaction(null, async conn => {
            const gate = await assertCanManageAccount(req, targetAccountId, conn, getManagedMemberFullContext);
            if (!gate.ok) throw new MemberUpdateError(gate.status, { message: gate.message });
            const full = gate.context;
            const { fields, password } = await prepareAccountUpdate(conn, req.user, full, req.body);
            const person = await preparePersonUpdate(conn, req.user, full, req.body);
            await saveMemberProfile(conn, full, person, req.body, req.user);
            const assignments = Object.keys(fields).map(key => `${key} = ?`);
            if (assignments.length) {
                await conn.query(`UPDATE accounts SET ${assignments.join(', ')} WHERE id = ?`, [...Object.values(fields), targetAccountId]);
            }
            if (password) await updatePasswordHash(conn, targetAccountId, await bcrypt.hash(password, 10));
            return Boolean(fields.status || fields.role_id || password);
        });
        if (revoke) {
            invalidateAccountCache(targetAccountId);
            disconnectAccountSockets(req, targetAccountId);
        }

        const updated = await getManagedMemberFullContext(targetAccountId);
        const marriage = await getOwnedFamilyRelations(updated.person_id);
        const bloodline = await getChildBloodline(updated.person_id);

        return res.json({
            success: true,
            message: 'Đã cập nhật thành viên',
            member: {
                ...updated,
                birth_date: fmtSqlDate(updated.birth_date),
                death_date: fmtSqlDate(updated.death_date),
                marriage,
                bloodline,
            },
        });
    } catch (error) {
        if (error instanceof MemberUpdateError) return res.status(error.status).json(error.body);
        if (error instanceof RelationError) {
            return res.status(relationHttpStatus(error.relationResult)).json(relationPayload(error.relationResult));
        }
        console.error('updateMemberByManager error:', error);
        res.status(500).json({ success: false, message: 'Lỗi cập nhật thành viên' });
    }
};

module.exports = {
    getMemberRelations,
    updateMemberRelations,
    getAllMembers,
    createTemporaryTreeEditKey,
    getActiveTreeEditKeys,
    getArchivedMembers,
    archiveMember,
    deleteArchivedMemberPermanently,
    deleteAllArchivedMembersPermanently,
    restoreArchivedMember,
    createMember,
    getMemberDetail,
    updateMemberByManager,
};
