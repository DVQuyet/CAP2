const {
    buildDisplayNameFromPartsMgr, ensureCanAddAccount, ensureCanAddPerson, extractMediaIdFromUrl,
    normalizeMediaId, parseNullableId, parseTreeInt,
} = require('../manager/common.service');
const { lockClanCapacity } = require('../manager/clanCapacity.service');
const { findClan } = require('../manager/member.repository');
const { canManageTarget } = require('../manager/managerClan.service');
const { ADMIN, isAdmin, isRoleId } = require('../../config/permissions');
const { ensureFamilyRelationshipColumns } = require('./familyRelation.service');
const { validatePersonLifeDates } = require('./familyValidation.service');
const {
    RelationDraft, RelationError, evaluateAndCommit, readOverrideOptions,
    withRelationTransaction, normalizeSourceType,
} = require('./relationCommand.service');
const { applyCreateRelation, applyLinkBodyToDraft, MARRIAGE_BODY_KEYS } = require('./treeRelations.service');
const { normalizePrecision, normalizeChildType } = require('./core');
const { reject, checkLimit } = require('./treeInput');
const { planAccountUpdate, newAccount, saveAccount } = require('./treeAccount.service');
const { checkClanMove, checkMoveWithoutLinks } = require('./clanMove.service');
const repo = require('./treePerson.repository');

const nullableText = (value) => {
    if (value === undefined || value === null) return null;
    const text = String(value).trim();
    return text || null;
};

// is_living: 1 còn sống, 0 đã mất, null không rõ ('unknown' / -1 / '').
const parseLivingValue = (value, fallback = 1) => {
    if (value === undefined) return fallback;
    if (value === null || value === '' || value === 'unknown' || Number(value) === -1) return null;
    return value === true || Number(value) === 1 || value === '1' ? 1 : 0;
};

const LUNAR_ANNIVERSARY_PATTERN = /^(0?[1-9]|1[0-2])-(0?[1-9]|[12]\d|30)$/;
const parseLunarAnniversary = (value) => {
    const text = nullableText(value);
    if (!text) return null;
    const match = text.match(LUNAR_ANNIVERSARY_PATTERN);
    if (!match) return null;
    return `${String(Number(match[1])).padStart(2, '0')}-${String(Number(match[2])).padStart(2, '0')}`;
};

const parseCalendar = (value) => (String(value || '').toLowerCase() === 'lunar' ? 'lunar' : 'solar');

function validateDates(birth, death) {
    const validation = validatePersonLifeDates(birth, death);
    if (!validation.ok) throw new RelationError(validation);
}

function newProfile(clanId, body) {
    const trim = key => body[key] == null ? null : String(body[key]).trim();
    const surname = trim('surname') ?? '';
    const middle = trim('middle_name') ?? '';
    const first = trim('first_name') ?? '';
    const built = buildDisplayNameFromPartsMgr(surname, middle, first);
    const display = String(body.display_name || built).trim();
    if (!display && !surname && !first) reject(400, 'Cần nhập họ tên thành viên');
    const living = parseLivingValue(body.is_living ?? undefined, 1);
    const birth = body.birth_date ? trim('birth_date') : null;
    const death = living === 1 || !body.death_date ? null : trim('death_date');
    validateDates(birth, death);
    const generation = Number(body.generation);
    const branch = body.branch == null || body.branch === '' ? null : Number(body.branch);
    const gender = Number(body.gender);
    return {
        clan_id: clanId, display_name: display || built, first_name: first, middle_name: middle, surname,
        gender: gender === 1 || gender === 2 ? gender : null,
        generation: Number.isFinite(generation) && generation > 0 ? generation : 1,
        branch: Number.isFinite(branch) ? branch : null,
        birth_date: birth, death_date: death, is_living: living,
        phone: trim('phone'), email: trim('email'), address: trim('address'), hometown: trim('hometown'),
        avatar_url: trim('avatar_url') || null,
        avatar_media_id: normalizeMediaId(body.avatar_media_id) || extractMediaIdFromUrl(body.avatar_url),
        bio: trim('bio'), note: trim('note'),
        tree_x: parseTreeInt(body.tree_x, 0), tree_y: parseTreeInt(body.tree_y, 0),
        display_order: parseTreeInt(body.display_order, 0),
        birth_date_precision: normalizePrecision(body.birth_date_precision),
        birth_calendar: parseCalendar(body.birth_calendar),
        death_date_precision: normalizePrecision(body.death_date_precision),
        death_calendar: parseCalendar(body.death_calendar),
        death_anniversary_lunar: parseLunarAnniversary(body.death_anniversary_lunar),
        source_type: normalizeSourceType(body.source_type),
        source_note: nullableText(body.source_note),
    };
}

async function create(clanId, body, user, scope, mediaUrl) {
    const person = newProfile(clanId, body);
    const password = String(body.account_password || '');
    const email = String(body.account_email || '').trim().toLowerCase()
        || (password ? String(person.email || '').trim().toLowerCase() : '');
    const account = person.is_living === 1 && (email || password)
        ? await newAccount(email, password, true) : null;
    person.email = email || person.email;
    if (!person.avatar_url && person.avatar_media_id) person.avatar_url = await mediaUrl(person.avatar_media_id);
    const fatherId = parseNullableId(body.parent_father_id ?? body.father_person_id);
    const motherId = parseNullableId(body.parent_mother_id ?? body.mother_person_id);
    const createRelation = body.relation && typeof body.relation === 'object' ? body.relation : null;
    await ensureFamilyRelationshipColumns();
    return withRelationTransaction(null, async connection => {
        checkLimit(await lockClanCapacity(connection, clanId,
            account ? [ensureCanAddPerson, ensureCanAddAccount] : [ensureCanAddPerson]));
        const personId = await repo.insert(connection, person);
        const accountId = await saveAccount(connection, personId, clanId, account, false);
        let relationResult = null;
        if (fatherId || motherId || createRelation) {
            const draft = await RelationDraft.load(connection, clanId);
            if (fatherId || motherId) {
                draft.setParents(personId, {
                    fatherId,
                    motherId,
                    childType: normalizeChildType(body.parent_child_type),
                    sortOrder: body.sort_order ?? body.child_order,
                });
            }
            if (createRelation) applyCreateRelation(draft, personId, createRelation);
            relationResult = await evaluateAndCommit(
                draft,
                readOverrideOptions(body, user, scope),
                'create_person'
            );
        }
        return { personId, accountId, shouldCreateAccount: Boolean(account), livingStatus: person.is_living, relationResult };
    });
}

function profileChanges(body, current) {
    const has = key => Object.hasOwn(body, key);
    const strOrKeep = (key, currentValue) => {
        if (!has(key)) return currentValue ?? '';
        if (body[key] === null) return '';
        return String(body[key]).trim();
    };
    const dateOrKeep = (key, currentValue) => {
        if (!has(key)) return currentValue;
        if (body[key] === null || body[key] === '') return null;
        const value = String(body[key]).trim();
        return value || null;
    };

    const nextSurname = strOrKeep('surname', current.surname);
    const nextMiddle = strOrKeep('middle_name', current.middle_name);
    const nextFirst = strOrKeep('first_name', current.first_name);
    let nextDisplay = has('display_name') ? String(body.display_name || '').trim() : (current.display_name || '').trim();
    nextDisplay = nextDisplay || buildDisplayNameFromPartsMgr(nextSurname, nextMiddle, nextFirst);
    if (!nextDisplay && !nextSurname && !nextFirst) reject(400, 'Can nhap ho ten thanh vien');
    let nextGender = current.gender;
    if (has('gender')) {
        if (body.gender === null || body.gender === '') nextGender = null;
        else {
            const g = Number(body.gender);
            nextGender = g === 1 || g === 2 ? g : current.gender;
        }
    }

    let nextGeneration = current.generation;
    if (has('generation')) {
        const g = Number(body.generation);
        nextGeneration = Number.isFinite(g) && g > 0 ? g : current.generation || 1;
    }

    let nextBranch = current.branch;
    if (has('branch')) {
        if (body.branch === null || body.branch === '') nextBranch = null;
        else {
            const b = Number(body.branch);
            nextBranch = Number.isFinite(b) ? b : current.branch;
        }
    }

    let nextLiving = current.is_living;
    if (has('is_living')) {
        nextLiving = parseLivingValue(body.is_living, current.is_living);
    }
    return {
        clan_id: current.clan_id, surname: nextSurname, first_name: nextFirst,
        middle_name: nextMiddle, display_name: nextDisplay,
        gender: nextGender, generation: nextGeneration, branch: nextBranch, is_living: nextLiving,
        birth_date: dateOrKeep('birth_date', current.birth_date),
        death_date: nextLiving === 1 ? null : dateOrKeep('death_date', current.death_date),
        ...Object.fromEntries(['hometown', 'address', 'phone', 'email', 'zalo', 'facebook', 'bio', 'note']
            .map(key => [key, strOrKeep(key, current[key])])),
        avatar_url: strOrKeep('avatar_url', current.avatar_url) || null,
    };
}

async function finishProfile(person, body, current, mediaUrl) {
    const has = key => Object.hasOwn(body, key);
    const nextAvatarUrl = person.avatar_url;
    let nextAvatarMediaId = current.avatar_media_id || null;
    if (has('avatar_media_id')) {
        nextAvatarMediaId = normalizeMediaId(body.avatar_media_id);
    } else if (has('avatar_url')) {
        nextAvatarMediaId = extractMediaIdFromUrl(nextAvatarUrl);
    }
    person.avatar_media_id = nextAvatarMediaId;
    if (!nextAvatarUrl && nextAvatarMediaId) person.avatar_url = await mediaUrl(nextAvatarMediaId);
    for (const key of ['tree_x', 'tree_y', 'display_order']) {
        person[key] = has(key) ? parseTreeInt(body[key], current[key] || 0) : current[key] || 0;
    }
    validateDates(person.birth_date, person.death_date);
    const keepOr = (key) => (has(key) ? body[key] : current[key] ?? null);
    const nextHistoricalFields = {
        birth_date_precision: normalizePrecision(keepOr('birth_date_precision')),
        birth_calendar: parseCalendar(keepOr('birth_calendar')),
        death_date_precision: normalizePrecision(keepOr('death_date_precision')),
        death_calendar: parseCalendar(keepOr('death_calendar')),
        death_anniversary_lunar: has('death_anniversary_lunar')
            ? parseLunarAnniversary(body.death_anniversary_lunar)
            : current.death_anniversary_lunar || null,
        source_type: has('source_type') ? normalizeSourceType(body.source_type) : current.source_type || null,
        source_note: has('source_note') ? nullableText(body.source_note) : current.source_note || null,
    };
    Object.assign(person, nextHistoricalFields);
}

function checkRelations(body, scope) {
    const has = key => Object.hasOwn(body, key);
    const hasBloodline = has('parent_father_id') || has('parent_mother_id') || has('father_person_id') || has('mother_person_id');
    const hasChildOrderField = has('child_order');
    if (scope === 'limited' && hasBloodline) {
        reject(403, 'Temporary edit key khong cho phep sua quan he cha me.');
    }
    const hasMarriage = MARRIAGE_BODY_KEYS.some(has);
    if (scope === 'limited' && (hasMarriage || hasChildOrderField)) {
        reject(403, 'Temporary edit key khong cho phep sua quan he hon nhan va con cai.');
    }
    return hasChildOrderField && !hasBloodline && !hasMarriage;
}

function applyProfile(draft, personId, person, body, reorder) {
    const { display_name, gender, generation, birth_date, birth_date_precision,
        death_date, death_date_precision, is_living, source_type } = person;
    draft.updatePerson(personId, {
        display_name, gender, generation, birth_date, birth_date_precision,
        death_date, death_date_precision, is_living, source_type,
    });
    applyLinkBodyToDraft(draft, { id: personId }, body);
    if (!reorder) return;
    const links = draft.parentLinksOf(personId);
    const link = links.find((item) => Number(item.is_primary_lineage) === 1) || links[0];
    if (link) {
        draft.addChildLink(link.family_id, personId, {
            childType: link.child_type,
            sortOrder: Math.max(0, parseTreeInt(body.child_order, 0)),
            isPrimary: Number(link.is_primary_lineage) === 1,
        });
    }
}

// Khóa dòng họ trước rồi mới khóa hồ sơ, cùng thứ tự với các thao tác sửa quan hệ, và đọc hồ sơ sau khi có khóa:
// đọc sớm hơn thì hai người sửa hai trường khác nhau cùng lúc, người sau ghi đè giá trị cũ lên phần người trước vừa sửa.
async function lockForEdit(conn, personId, sentClanId) {
    const before = await repo.clanOf(conn, personId);
    if (!before) reject(404, 'Không tìm thấy thành viên cần sửa');
    const clanIds = [before.clan_id, sentClanId].filter(Boolean).map(Number);
    for (const clanId of [...new Set(clanIds)].sort((a, b) => a - b)) await findClan(conn, clanId);
    const current = await repo.forEdit(conn, personId);
    if (Number(current?.clan_id ?? 0) !== Number(before.clan_id ?? 0)) {
        reject(409, 'Thành viên này vừa được chuyển dòng họ. Vui lòng tải lại cây rồi sửa lại.');
    }
    return current;
}

async function update(personId, body, user, scope, mediaUrl) {
    const sentClanId = isAdmin(user) && Object.hasOwn(body, 'clan_id') && Number.isFinite(Number(body.clan_id))
        ? Number(body.clan_id) : null;
    const reorder = checkRelations(body, scope);
    // Tìm địa chỉ ảnh trước khi giữ khóa.
    const sentMediaId = normalizeMediaId(body.avatar_media_id);
    const sentMediaUrl = sentMediaId ? await mediaUrl(sentMediaId) : null;
    const urlOf = id => (Number(id) === Number(sentMediaId) ? sentMediaUrl : mediaUrl(id));
    const saved = await withRelationTransaction(null, async conn => {
        const current = await lockForEdit(conn, personId, sentClanId);
        const person = profileChanges(body, current);
        if (sentClanId !== null) person.clan_id = sentClanId;
        const account = await planAccountUpdate(conn, personId, person, body, user, scope);
        await finishProfile(person, body, current, urlOf);
        const creatingAccount = Boolean(account && !account.accountId);
        if (Number(person.clan_id ?? -1) !== Number(current.clan_id ?? -1)) {
            checkLimit(await checkClanMove(conn, personId, current.clan_id, person.clan_id,
                creatingAccount ? { accountActive: true } : {}));
        } else if (creatingAccount) {
            checkLimit(await lockClanCapacity(conn, person.clan_id, [ensureCanAddAccount]));
        }
        const draft = await RelationDraft.load(conn, current.clan_id);
        applyProfile(draft, personId, person, body, reorder);
        checkLimit(checkMoveWithoutLinks(draft, current.clan_id, person.clan_id));
        await repo.update(conn, personId, person);
        await repo.moveAccountClan(conn, personId, current.clan_id, person.clan_id);
        const relationResult = await evaluateAndCommit(draft, readOverrideOptions(body, user, scope), 'update_person');
        await saveAccount(conn, personId, person.clan_id, account, true);
        if (account?.email && !String(body.email || current.email || '').trim()) {
            await repo.updateEmail(conn, personId, account.email);
        }
        return {
            relationResult,
            clanIds: [...new Set([current.clan_id, person.clan_id].filter(Boolean).map(Number))],
            roleChangedAccountId: account?.accountId || null,
        };
    });
    return { updated: await repo.updatedPerson(personId), ...saved };
}

// Lưu trữ một người là khóa luôn tài khoản của họ, nên cùng giới hạn với màn hình quản lý thành viên.
function assertCanArchiveAccount(account, user) {
    if (!account) return;
    if (Number(account.id) === Number(user.id)) reject(400, 'Không thể xóa hồ sơ của chính mình khỏi cây.');
    if (isRoleId(account.role_id, ADMIN)) reject(403, 'Không xóa người đang giữ tài khoản Admin khỏi cây.');
    if (!canManageTarget(user, { account_id: account.id, role_id: account.role_id })) {
        reject(403, 'Quản lý chỉ được xóa thành viên thường, không xóa quản lý khác khỏi cây.');
    }
}

async function archive(personId, user) {
    const { ensureArchivedMembersTable } = require('../manager/archive.service');
    await ensureArchivedMembersTable();
    // Khóa hồ sơ và tài khoản: bản lưu trữ phải là bản mới nhất, và vai trò không đổi giữa lúc kiểm và lúc khóa tài khoản.
    return withRelationTransaction(null, async conn => {
        const person = await repo.archivePerson(conn, personId);
        if (!person) reject(404, 'Không tìm thấy thành viên cần xóa');
        const account = await repo.accountForPerson(personId, conn);
        assertCanArchiveAccount(account, user);
        await repo.saveArchive(conn, person, personId, account, user.id);
        return { clanId: person.clan_id || null, accountId: account?.id || null };
    });
}

module.exports = { create, update, archive };
