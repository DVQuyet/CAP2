const { can } = require('../../config/permissions');
const { ensureEventCostRecipientColumns } = require('./fund.repository');
const { getUserClanId, resolveReadableClanId } = require('./fund.service');
const repository = require('./fundTransactions.repository');
const { belongsToClan } = repository;

const toPositiveAmount = (value) => {
    const amount = Number(value);
    return Number.isFinite(amount) && amount > 0 ? amount : null;
};

const APPROVAL_STATUSES = ['approved', 'rejected', 'pending'];

async function getTransactions(user, query) {
    const scope = await resolveReadableClanId(user, query);
    if (!scope.clanId) return { status: scope.status, message: scope.message };
    const clanId = scope.clanId;

    const currentUserPersonId = await repository.findAccountPersonId(user.id);
    const isManager = can(user, 'clan.manage');
    const { show_all } = query;

    const [income] = await repository.listIncome(clanId, isManager, currentUserPersonId);

    await ensureEventCostRecipientColumns();

    const [expenses] = await repository.listExpenses(clanId, isManager);

    const transactions = [...income, ...expenses].sort((a, b) => new Date(b.date) - new Date(a.date));

    return { success: true, transactions };
}

async function addIncome(user, body) {
    const {
        amount,
        date,
        note,
        method,
        person_id,
        event_id,
        campaign_id
    } = body;

    const validAmount = toPositiveAmount(amount);
    if (!validAmount) {
        return { status: 400, message: 'Số tiền phải lớn hơn 0.' };
    }

    const clanId = await getUserClanId(user.id);

    if (!clanId) {
        return { status: 403, message: 'Unauthorized' };
    }

    // Member chỉ được ghi khoản nộp của chính mình và luôn ở trạng thái chờ duyệt.
    const isPrivileged = can(user, 'clan.manage');
    let finalPersonId = isPrivileged ? person_id : null;
    if (!finalPersonId && user) {
        finalPersonId = await repository.findAccountPersonId(user.id);
    }

    const refsValid =
        (await belongsToClan('people', finalPersonId, clanId)) &&
        (await belongsToClan('fund_campaigns', campaign_id, clanId)) &&
        (await belongsToClan('events', event_id, clanId));
    if (!refsValid) {
        return { status: 400, message: 'Người nộp, đợt quỹ hoặc sự kiện không thuộc dòng họ của bạn.' };
    }

    const finalStatus = isPrivileged ? 'approved' : 'pending';

    const [result] = await repository.insertIncome({
        clanId, event_id, campaign_id, finalPersonId, validAmount, date, method, note, finalStatus
    });

    return {
        success: true,
        message: 'Đã thêm khoản thu',
        id: result.insertId
    };
}

async function addExpense(user, body) {
    const {
        amount,
        note,
        event_id,
        campaign_id,
        category,
        recipient_person_id,
        recipient_note,
        paid_to_manager,
        date
    } = body;

    const validAmount = toPositiveAmount(amount);
    if (!validAmount) {
        return { status: 400, message: 'Số tiền phải lớn hơn 0.' };
    }

    // Member chỉ được đề xuất khoản chi (chờ duyệt); manager/admin mới được ghi thẳng
    // hoặc tự chọn trạng thái.
    const isManagerOrAdmin = can(user, 'clan.manage');
    const requestedStatus = ['pending', 'approved', 'rejected'].includes(body.status) ? body.status : 'approved';
    const finalStatus = isManagerOrAdmin ? requestedStatus : 'pending';

    const clanId = await getUserClanId(user.id);

    if (!clanId) {
        return { status: 403, message: 'Unauthorized' };
    }

    const refsValid =
        (await belongsToClan('people', recipient_person_id, clanId)) &&
        (await belongsToClan('fund_campaigns', campaign_id, clanId)) &&
        (await belongsToClan('events', event_id, clanId));
    if (!refsValid) {
        return { status: 400, message: 'Người nhận, đợt quỹ hoặc sự kiện không thuộc dòng họ của bạn.' };
    }

    await ensureEventCostRecipientColumns();

    const [result] = await repository.insertExpense({
        clanId, event_id, campaign_id, recipient_person_id, note, validAmount, recipient_note,
        paid_to_manager, date, category, finalStatus, method: body.method
    });

    return {
        success: true,
        message: 'Đã thêm khoản chi',
        id: result.insertId
    };
}

// --- PAYMENT REPORTING (MEMBER) ---

async function notifyPaymentReport(clan_id, display_name, getIo) {
    const [managers] = await repository.listManagers(clan_id);

    const io = getIo();

    for (const m of managers) {
        const title = 'Báo cáo nộp quỹ';
        const message = `${display_name} vừa nộp quỹ.`;

        const [notificationResult] = await repository.insertPaymentNotification(m.id, title, message);

        if (io) {
            io.to(`account_${m.id}`).emit('new_notification', {
                id: notificationResult.insertId,
                type: 'payment_report',
                title,
                message,
                link_url: '/manager/fund',
                is_read: 0,
                created_at: new Date().toISOString(),
            });

        }
    }
}

async function reportPayment(user, body, getIo) {
    const {
        campaign_id,
        amount,
        note,
        method,
        evidence_media_id
    } = body;

    const personId = await repository.findAccountPersonId(user.id);

    if (!personId) {
        return { status: 400, message: 'User not linked to person' };
    }

    const [personRows] = await repository.findPerson(personId);

    if (!personRows.length) {
        return { status: 400, message: 'User not linked to person' };
    }
    const { clan_id, display_name } = personRows[0];

    if (!toPositiveAmount(amount)) {
        return { status: 400, message: 'Số tiền phải lớn hơn 0.' };
    }
    if (!(await belongsToClan('fund_campaigns', campaign_id, clan_id))) {
        return { status: 400, message: 'Đợt quỹ không thuộc dòng họ của bạn.' };
    }

    await repository.insertPaymentReport({
        clan_id, campaign_id, personId, amount, method, note, evidence_media_id
    });

    // Khoản nộp đã ghi xong: lỗi thông báo mà báo thất bại thì người nộp gửi lại thành hai khoản.
    await notifyPaymentReport(clan_id, display_name, getIo).catch((error) => {
        console.error('reportPayment notify error:', error);
    });

    return {
        success: true,
        message: 'Đã gửi báo cáo thanh toán.'
    };
}

async function approvePayment(user, body) {
    const {
        transaction_id,
        status,
        manager_note
    } = body;

    const clanId = await getUserClanId(user.id);

    if (!clanId) {
        return { status: 403, message: 'Unauthorized' };
    }

    if (!APPROVAL_STATUSES.includes(status)) {
        return { status: 400, message: 'Trạng thái không hợp lệ.' };
    }

    const [updateResult] = await repository.updatePaymentStatus(status, manager_note, transaction_id, clanId);

    if (!updateResult.affectedRows) {
        return { status: 404, message: 'Không tìm thấy khoản đóng góp đang chờ duyệt.' };
    }

    return {
        success: true
    };
}

module.exports = { getTransactions, addIncome, addExpense, reportPayment, approvePayment };
