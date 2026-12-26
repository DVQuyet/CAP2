const { db } = require('./common.service');
const { MEMBER, isAdmin, isManager, isRoleId } = require('../../config/permissions');

const getTargetAccountContext = async(accountId, connection) => {
    const sql = `
    SELECT 
      a.id AS account_id, a.email AS account_email, a.role_id, a.status,
      a.person_id, p.gender, p.clan_id
    FROM accounts a
    LEFT JOIN people p ON a.person_id = p.id
    WHERE a.id = ?
    LIMIT 1 ${connection ? 'FOR UPDATE' : ''}
  `;
    const [rows] = await (connection || db).query(sql, [accountId]);
    return rows[0] || null;
};

const getManagedMemberFullContext = async(accountId, connection) => {
    const sql = `
    SELECT 
      a.id AS account_id, a.email, a.role_id, a.status, a.person_id,
      p.display_name, p.first_name, p.middle_name, p.surname,
      p.gender,
      p.birth_date,
      p.death_date,
      p.is_living,
      p.generation,
      p.branch,
      p.hometown,
      p.address,
      p.phone,
      p.email AS people_email,
      p.zalo,
      p.facebook,
      p.avatar_url,
      p.bio,
      p.note,
      p.clan_id
    FROM accounts a
    INNER JOIN people p ON a.person_id = p.id
    WHERE a.id = ?
    LIMIT 1 ${connection ? 'FOR UPDATE' : ''}
  `;
    const [rows] = await (connection || db).query(sql, [accountId]);
    return rows[0] || null;
};

const canManageTarget = (user, target) => isAdmin(user) || (isManager(user)
    && isRoleId(target.role_id, MEMBER) && Number(target.account_id) !== Number(user.id));

const assertCanManageAccount = async(req, targetAccountId, connection, load = getTargetAccountContext) => {
    const ctx = await load(targetAccountId, connection);
    if (!ctx) return { ok: false, status: 404, message: 'Không tìm thấy tài khoản' };
    if (!canManageTarget(req.user, ctx)) {
        return { ok: false, status: 403, message: 'Manager chỉ được quản lý tài khoản thành viên.' };
    }
    if (!ctx.person_id) {
        return { ok: false, status: 400, message: 'Tài khoản không có hồ sơ người (person) trong hệ thống' };
    }
    if (isManager(req.user)) {
        const managerClanId = await getManagerClanId(req.user.id, connection);
        if (managerClanId == null) {
            return { ok: false, status: 404, message: 'Không xác định được clan của manager' };
        }
        if (Number(ctx.clan_id) !== Number(managerClanId)) {
            return { ok: false, status: 403, message: 'Chỉ được chỉnh quan hệ thành viên cùng dòng họ' };
        }
    }
    return { ok: true, context: ctx };
};

const getManagerClanId = async(accountId, connection = db) => {
    const [accountRows] = await connection.query(
        `
        SELECT p.clan_id
        FROM accounts a
        LEFT JOIN people p ON a.person_id = p.id
        WHERE a.id = ?
        LIMIT 1 ${connection === db ? '' : 'FOR UPDATE'}
        `, [accountId]
    );

    if (accountRows?.[0]?.clan_id != null) {
        return accountRows[0].clan_id;
    }

    try {
        const [membershipRows] = await connection.query(
            `
            SELECT clan_id
            FROM account_clans
            WHERE account_id = ?
              AND status = 'active'
            ORDER BY id ASC
            LIMIT 1 ${connection === db ? '' : 'FOR UPDATE'}
            `, [accountId]
        );

        if (membershipRows?.[0]?.clan_id != null) {
            return membershipRows[0].clan_id;
        }
    } catch (error) {
        if (error?.code !== 'ER_NO_SUCH_TABLE') {
            throw error;
        }
    }

    return null;
};

// Dòng họ của quản lý xác định như getManagerClanId: hồ sơ chính, rồi liên kết đang hoạt động đầu tiên.
const getClanManagerAccounts = async(clanId) => {
    if (!clanId) return [];

    const [rows] = await db.query(
        `
            SELECT DISTINCT a.id AS account_id
            FROM accounts a
            LEFT JOIN people p ON p.id = a.person_id
            WHERE a.role_id = 2
                AND a.status = 'active'
                AND COALESCE(p.clan_id, (
                    SELECT ac.clan_id FROM account_clans ac
                    WHERE ac.account_id = a.id AND ac.status = 'active'
                    ORDER BY ac.id ASC LIMIT 1
                )) = ?
        `,
        [clanId]
    );

    return rows.map((row) => row.account_id).filter(Boolean);
};

const assertClanExists = async(clanId) => {
    const cid = Number(clanId);
    if (!Number.isFinite(cid)) return false;
    const [rows] = await db.query('SELECT id FROM clans WHERE id = ? LIMIT 1', [cid]);
    return rows.length > 0;
};

const resolveManagedClanId = async(req, source = {}) => {
    if (isManager(req.user)) {
        return await getManagerClanId(req.user.id);
    }

    const rawClanId = source.clan_id ?? req.params?.clanId ?? req.query?.clan_id;
    const requestedClanId = Number(rawClanId);

    if (Number.isFinite(requestedClanId)) {
        return (await assertClanExists(requestedClanId)) ? requestedClanId : null;
    }

    const [rows] = await db.query('SELECT id FROM clans ORDER BY id ASC LIMIT 1');
    return rows[0]?.id ?? null;
};

const MISSING_CLAN = { success: false, message: 'Vui lòng chọn dòng họ (thiếu clan_id)' };

// Khi ghi, admin phải nêu rõ dòng họ: mặc định "họ có id nhỏ nhất" của resolveManagedClanId chỉ hợp để xem.
const lacksTargetClan = (req, source = {}) => !isManager(req.user)
    && !(Number(source.clan_id ?? req.params?.clanId ?? req.query?.clan_id) > 0);

const assertCanManagePersonId = async(req, personId) => {
    const pid = Number(personId);
    if (!Number.isFinite(pid) || pid <= 0) {
        return { ok: false, status: 400, message: 'Mã hồ sơ không hợp lệ' };
    }

    const [rows] = await db.query('SELECT id, clan_id, gender FROM people WHERE id = ? LIMIT 1', [pid]);
    if (!rows.length) {
        return { ok: false, status: 404, message: 'Không tìm thấy người trong gia phả' };
    }

    if (isManager(req.user)) {
        const managerClanId = await getManagerClanId(req.user.id);
        if (managerClanId == null) {
            return { ok: false, status: 404, message: 'Không xác định được dòng họ của người quản lý' };
        }
        if (Number(rows[0].clan_id) !== Number(managerClanId)) {
            return { ok: false, status: 403, message: 'Chỉ được thao tác với người trong cùng dòng họ' };
        }
    }

    return { ok: true, person: rows[0] };
};

const loadTreeEditKeyTargets = async(req, memberAccountIds) => {
    const placeholders = memberAccountIds.map(() => '?').join(',');
    const [rows] = await db.query(
        `
        SELECT
            a.id AS account_id,
            a.role_id,
            a.status,
            p.id AS person_id,
            p.clan_id,
            p.display_name,
            p.first_name,
            p.middle_name,
            p.surname
        FROM accounts a
        INNER JOIN people p ON a.person_id = p.id
        WHERE a.id IN (${placeholders})
        `,
        memberAccountIds
    );

    const byAccountId = new Map(rows.map((row) => [Number(row.account_id), row]));
    const targets = memberAccountIds.map((id) => byAccountId.get(Number(id))).filter(Boolean);

    if (targets.length !== memberAccountIds.length) {
        return { ok: false, status: 404, message: 'Không tìm thấy một hoặc nhiều thành viên được cấp khóa' };
    }
    if (targets.some((target) => !isRoleId(target.role_id, MEMBER))) {
        return { ok: false, status: 400, message: 'Chỉ có thể cấp khóa chỉnh sửa tạm thời cho thành viên' };
    }
    if (targets.some((target) => String(target.status) !== 'active')) {
        return { ok: false, status: 400, message: 'Một hoặc nhiều tài khoản thành viên chưa được kích hoạt' };
    }
    if (targets.some((target) => !Number(target.person_id) || !Number(target.clan_id))) {
        return { ok: false, status: 400, message: 'Một hoặc nhiều thành viên chưa liên kết đầy đủ với hồ sơ dòng họ' };
    }

    if (isManager(req.user)) {
        const managerClanId = await getManagerClanId(req.user.id);
        if (managerClanId == null) {
            return { ok: false, status: 404, message: 'Không xác định được dòng họ của người quản lý' };
        }
        if (targets.some((target) => Number(managerClanId) !== Number(target.clan_id))) {
            return { ok: false, status: 403, message: 'Chỉ được cấp khóa cho thành viên trong cùng dòng họ' };
        }
    }

    return { ok: true, targets };
};

module.exports = {
    canManageTarget,
    getTargetAccountContext,
    getManagedMemberFullContext,
    assertCanManageAccount,
    getManagerClanId,
    getClanManagerAccounts,
    assertClanExists,
    resolveManagedClanId,
    MISSING_CLAN,
    lacksTargetClan,
    assertCanManagePersonId,
    loadTreeEditKeyTargets,
};
