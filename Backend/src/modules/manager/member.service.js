const { invalidateAccountCache } = require('../../middleware/authMiddleware');
const { updatePasswordHash } = require('../../shared/utils/passwordChange');
const { weakPasswordBody } = require('../../shared/validation/passwordPolicy');
const { MANAGER, MEMBER, can, isAdmin, isManager, isRoleId } = require('../../config/permissions');
const { ensureArchivedMembersTable } = require('./archive.service');
const {
    bcrypt,
    buildDisplayNameFromPartsMgr,
    buildTreeEditMemberName,
    createTemporaryTreeEditKeyRecord,
    ensureCanAddAccount,
    ensureCanAddPerson,
    ensureMemberTreeEditKeysTable,
    fmtSqlDate,
    normalizeTreeEditKeyMemberIds,
    parseNullableId,
} = require('./common.service');
const {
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
    withRelationTransaction,
} = require('../genealogy/relationCommand.service');
const {
    assertCanManageAccount,
    getManagedMemberFullContext,
    getManagerClanId,
    loadTreeEditKeyTargets,
    resolveManagedClanId,
} = require('./managerClan.service');
const { checkClanMove, checkMoveWithoutLinks } = require('../genealogy/clanMove.service');
const { moveAccountClan } = require('../genealogy/treePerson.repository');
const { lockClanCapacity } = require('./clanCapacity.service');
const { success, failure, created } = require('./managerOperation.service');
const members = require('./member.repository');

class MemberUpdateError extends Error {
    constructor(status, body) {
        super(body.message);
        this.status = status;
        this.body = { success: false, ...body };
    }
}

async function getAllMembers(user) {
    await ensureArchivedMembersTable();
    let clanId = null;
    if (isManager(user)) {
        clanId = await getManagerClanId(user.id);
        if (clanId === null) {
            return failure(404, 'Không xác định được clan của manager');
        }
    }
    const [results] = await members.listMembers(clanId);
    return success(
        results.map((m) => ({
            ...m,
            birth_date: fmtSqlDate(m.birth_date),
            death_date: fmtSqlDate(m.death_date),
        }))
    );
}

async function createTemporaryTreeEditKey(user, body) {
    const memberAccountIds = normalizeTreeEditKeyMemberIds(body);
    if (!memberAccountIds.length) {
        return failure(400, 'Danh sách tài khoản thành viên không hợp lệ');
    }

    const targetResult = await loadTreeEditKeyTargets({ user }, memberAccountIds);
    if (!targetResult.ok) {
        return failure(targetResult.status, targetResult.message);
    }

    // Lệnh tạo bảng (nếu cần) phải chạy trước transaction. Lỗi giữa chừng thì không ai mất khóa đang dùng.
    await ensureMemberTreeEditKeysTable();
    const keys = await withRelationTransaction(null, async connection => {
        const issued = [];
        for (const target of targetResult.targets) {
            const { rawKey, expiresAt } = await createTemporaryTreeEditKeyRecord({
                memberAccountId: target.account_id,
                memberPersonId: target.person_id,
                clanId: target.clan_id,
                createdByAccountId: user.id,
                connection,
            });
            issued.push({
                member_account_id: target.account_id,
                member_person_id: target.person_id,
                member_name: buildTreeEditMemberName(target),
                key: rawKey,
                expires_at: expiresAt,
                created_at: new Date(),
            });
        }
        return issued;
    });

    const first = keys[0] || {};
    return success({
        success: true,
        keys,
        created_count: keys.length,
        member_account_id: first.member_account_id,
        member_person_id: first.member_person_id,
        member_name: first.member_name,
        key: first.key,
        expires_at: first.expires_at,
    });
}

async function getActiveTreeEditKeys(user, params, query) {
    await ensureMemberTreeEditKeysTable();
    const clanId = await resolveManagedClanId({ user, params, query });
    if (clanId == null) {
        return failure(404, 'Không xác định được dòng họ cần quản lý');
    }
    const [rows] = await members.listActiveTreeEditKeys(clanId);
    return success({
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
}

function assertAllowed({ ok, status, code, message, billing }) {
    if (!ok) throw new MemberUpdateError(status, { code, message, billing });
}

// Dòng họ sẽ thuộc về sau khi lưu; chỉ admin chuyển được người sang họ khác.
function nextClanId(user, full, body) {
    const sent = isAdmin(user) && Object.hasOwn(body, 'clan_id') && Number.isFinite(Number(body.clan_id));
    return sent ? Number(body.clan_id) : full.clan_id;
}

async function createMember(user, body) {
    const { email, password, surname, middle_name, first_name, gender, birth_date, hometown, generation, clan_id: bodyClanId, } = body;

    const emailTrim = String(email || '').trim().toLowerCase();
    const pwd = String(password || '');
    const shouldCreateAccount = Boolean(pwd);
    if (shouldCreateAccount && (!emailTrim || !pwd)) {
        return failure(400, 'Vui lòng nhập email và mật khẩu');
    }
    const weak = shouldCreateAccount && weakPasswordBody(pwd, { email: emailTrim });
    if (weak) return { status: 400, body: weak };
    const sn = surname != null ? String(surname).trim() : '';
    const mid = middle_name != null ? String(middle_name).trim() : '';
    const fn = first_name != null ? String(first_name).trim() : '';
    if (!sn && !fn) {
        return failure(400, 'Cần ít nhất họ hoặc tên');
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

    const dates = validatePersonLifeDates(bd, null);
    if (!dates.ok) return { status: 400, body: { success: false, code: dates.code, message: dates.message } };
    const hash = shouldCreateAccount ? await bcrypt.hash(pwd, 10) : null;
    return withRelationTransaction(null, async conn => {
        const clanId = isManager(user) ? await getManagerClanId(user.id, conn) : Number(bodyClanId);
        if (clanId == null) throw new MemberUpdateError(404, { message: 'Không xác định được dòng họ của người quản lý' });
        if (!Number.isFinite(Number(clanId))) throw new MemberUpdateError(400, { message: 'Vui lòng chọn dòng họ' });
        assertAllowed(await lockClanCapacity(conn, clanId, shouldCreateAccount ? [ensureCanAddPerson, ensureCanAddAccount] : [ensureCanAddPerson]));
        if (shouldCreateAccount) {
            const [existing] = await members.findByEmail(conn, emailTrim);
            if (existing.length) throw new MemberUpdateError(400, { message: 'Email đã tồn tại trong hệ thống' });
        }
        const [person] = await members.insertPerson(conn, { clanId, displayName, fn, mid, sn, gVal, bd, ht, gen, emailTrim });
        const [account] = hash ? await members.insertAccount(conn, emailTrim, hash, person.insertId) : [];
        return created({
            success: true,
            message: 'Đã tạo thành viên mới (đã kích hoạt)',
            account_id: account?.insertId ?? null,
            person_id: person.insertId,
        });
    });
}

async function getMemberDetail(user, id) {
    const targetAccountId = Number(id);
    if (!Number.isFinite(targetAccountId)) return failure(400, 'Mã tài khoản không hợp lệ');
    const gate = await assertCanManageAccount({ user }, targetAccountId, undefined, getManagedMemberFullContext);
    if (!gate.ok) return failure(gate.status, gate.message);
    const full = gate.context;
    const marriage = await getOwnedFamilyRelations(full.person_id);
    const bloodline = await getChildBloodline(full.person_id);

    return success({
        success: true,
        member: {
            ...full,
            birth_date: fmtSqlDate(full.birth_date),
            death_date: fmtSqlDate(full.death_date),
            marriage,
            bloodline,
        },
    });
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
        // Email của chính mình chỉ đổi ở trang hồ sơ, nơi có hỏi mật khẩu hiện tại.
        if (Number(full.account_id) === Number(user.id) && fields.email !== String(full.email || '').trim().toLowerCase()) {
            throw new MemberUpdateError(400, { code: 'EMAIL_CHANGE_NEEDS_PASSWORD', message: 'Email của chính bạn chỉ đổi được ở trang hồ sơ (cần mật khẩu hiện tại).' });
        }
        const [dup] = await members.findDuplicateEmail(conn, fields.email, full.account_id);
        if (dup.length) throw new MemberUpdateError(400, { message: 'Email đã được tài khoản khác sử dụng' });
    }
    if (Object.hasOwn(body, 'status')) {
        const status = String(body.status || '').trim();
        if (!['pending', 'active', 'rejected'].includes(status)) {
            throw new MemberUpdateError(400, { message: 'Trạng thái tài khoản không hợp lệ' });
        }
        // Vừa kích hoạt vừa chuyển họ thì tính vào họ đích, kiểm ở preparePersonUpdate.
        const staying = Number(nextClanId(user, full, body)) === Number(full.clan_id);
        if (status === 'active' && full.status !== 'active' && staying) {
            assertAllowed(await lockClanCapacity(conn, full.clan_id, [ensureCanAddAccount]));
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

async function preparePersonUpdate(conn, user, full, body, status) {
    const has = key => Object.hasOwn(body, key);
    const person = { clan_id: nextClanId(user, full, body), gender: full.gender, generation: full.generation,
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
    assertAllowed(await checkClanMove(conn, full.person_id, full.clan_id, person.clan_id, { accountActive: status === 'active' }));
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
    assertAllowed(checkMoveWithoutLinks(draft, full.clan_id, person.clan_id));
    await members.updatePerson(conn, id, person);
    await moveAccountClan(conn, id, full.clan_id, person.clan_id);
    await evaluateAndCommit(draft, readOverrideOptions(body, user, 'all'), 'update_member');
}

async function updateMemberByManager(user, id, body, disconnect) {
    const targetAccountId = Number(id);
    if (!Number.isFinite(targetAccountId)) {
        return failure(400, 'account_id không hợp lệ');
    }
    const revoke = await withRelationTransaction(null, async conn => {
        const gate = await assertCanManageAccount({ user }, targetAccountId, conn, getManagedMemberFullContext);
        if (!gate.ok) throw new MemberUpdateError(gate.status, { message: gate.message });
        const full = gate.context;
        const { fields, password } = await prepareAccountUpdate(conn, user, full, body);
        const person = await preparePersonUpdate(conn, user, full, body, fields.status ?? full.status);
        await saveMemberProfile(conn, full, person, body, user);
        await members.updateAccount(conn, targetAccountId, fields);
        if (password) await updatePasswordHash(conn, targetAccountId, await bcrypt.hash(password, 10));
        return Boolean(fields.status || fields.role_id || password);
    });
    if (revoke) {
        invalidateAccountCache(targetAccountId);
        disconnect(targetAccountId);
    }

    const updated = await getManagedMemberFullContext(targetAccountId);
    const marriage = await getOwnedFamilyRelations(updated.person_id);
    const bloodline = await getChildBloodline(updated.person_id);

    return success({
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
}

module.exports = {
    MemberUpdateError,
    getAllMembers,
    createTemporaryTreeEditKey,
    getActiveTreeEditKeys,
    createMember,
    getMemberDetail,
    updateMemberByManager,
};
