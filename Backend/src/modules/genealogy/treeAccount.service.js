const { bcrypt } = require('../manager/common.service');
const { weakPasswordBody } = require('../../shared/validation/passwordPolicy');
const { ADMIN, MANAGER, MEMBER, ROLE_IDS, isAdmin, isManager, isRoleId } = require('../../config/permissions');
const repo = require('./treePerson.repository');

const { TreeInputError, reject } = require('./treeInput');

// Giới hạn gói do người gọi kiểm trong transaction, sau khi khóa dòng họ.
async function newAccount(email, password, creatingPerson, connection) {
    if (!email) reject(400, creatingPerson
        ? 'Người còn sống cần có email để tạo tài khoản'
        : 'Can nhap email de tao tai khoan thanh vien.');
    const weak = weakPasswordBody(password, { email });
    if (weak) throw new TreeInputError(400, weak);
    if (await repo.emailTaken(email, connection)) reject(400, creatingPerson
        ? 'Email này đã tồn tại trong hệ thống'
        : 'Email nay da ton tai trong he thong.');
    return { email, password, roleId: ROLE_IDS[MEMBER] };
}

// connection: transaction đang giữ khóa hồ sơ người này.
async function planAccountUpdate(connection, personId, person, body, user, scope) {
    if (!Object.hasOwn(body, 'role_id') || body.role_id === null || body.role_id === '') return null;
    if (scope !== 'all') reject(403, 'Khong duoc doi vai tro trong che do temporary edit.');
    if (!isAdmin(user) && !isManager(user)) reject(403, 'Ban khong co quyen doi vai tro thanh vien.');
    const rid = Number(body.role_id);
    if (!isRoleId(rid, MANAGER) && !isRoleId(rid, MEMBER)) {
        reject(400, 'Vai tro chi ho tro 2 - toc truong hoac 3 - thanh vien.');
    }
    const target = await repo.accountForPerson(personId, connection);
    if (!target) {
        if (!isRoleId(rid, MEMBER)) {
            reject(400, 'Thanh vien chua co tai khoan chi co the bo sung o vai tro thanh vien.');
        }
        if (person.is_living !== 1) reject(400, 'Chi tao tai khoan cho thanh vien con song.');
        const email = String(body.account_email || '').trim().toLowerCase();
        return newAccount(email, String(body.account_password || ''), false, connection);
    }
    // Như màn hình tài khoản: vai trò Admin không đổi ở đây, kể cả bởi admin.
    if (isRoleId(target.role_id, ADMIN)) reject(403, 'Khong doi duoc vai tro cua tai khoan Admin.');
    if (isManager(user)) {
        if (Number(target.id) === Number(user.id) && rid !== Number(target.role_id)) {
            reject(400, 'Manager khong the tu doi vai tro cua chinh minh.');
        }
        if (isRoleId(rid, MEMBER) && !isRoleId(target.role_id, MEMBER)) {
            reject(403, 'Manager khong duoc ha vai tro cua toc truong khac.');
        }
    }
    return rid === Number(target.role_id) ? null : { accountId: target.id, roleId: rid };
}

async function saveAccount(connection, personId, clanId, account, upsertMembership) {
    if (!account) return null;
    if (account.accountId) return repo.updateRole(connection, account.accountId, account.roleId);
    const hash = await bcrypt.hash(account.password, 10);
    return repo.insertAccount(connection, personId, clanId, account, hash, upsertMembership);
}

module.exports = { newAccount, planAccountUpdate, saveAccount };
