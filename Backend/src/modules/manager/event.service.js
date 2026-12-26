const { tryDelivery } = require('./notification.service');
const {
    db,
    createNotification,
    sendMail,
    isSmtpConfigured,
    escapeHtml,
    formatTaskEmailDate,
} = require('./common.service');

const { eventStatusSql, eventStatusParams } = require('../../shared/utils/eventStatus');
const { format } = require('mysql2');
// eventTask ghép đoạn SQL bằng template literal. Bind mỗi lần ghép để không giữ ngày lúc khởi động.
const computeManagerEventStatusSql = {
    toString: () => format(eventStatusSql, eventStatusParams()),
};

const normalizeManagerEventDates = (body = {}) => {
    const startDate = body.start_date || body.startDate || body.event_start_date || body.event_date || body.eventDate || null;
    const endDate = body.end_date || body.endDate || body.event_end_date || startDate || null;
    return {
        startDate: startDate || null,
        endDate: endDate || startDate || null,
        eventDate: startDate || body.event_date || body.eventDate || null,
    };
};

const getClanActiveAccountsForEvent = async(clanId) => {
    if (!clanId) return [];
    const [rows] = await db.query(
        `
        SELECT
            a.id AS account_id,
            a.email,
            p.id AS person_id,
            COALESCE(NULLIF(p.display_name, ''), CONCAT_WS(' ', p.surname, p.middle_name, p.first_name), a.email) AS display_name
        FROM accounts a
        INNER JOIN people p ON p.id = a.person_id
        WHERE p.clan_id = ?
          AND a.status = 'active'
          AND a.role_id IN (1, 2, 3)
        ORDER BY a.role_id ASC, p.display_name ASC, a.id ASC
        `,
        [clanId]
    );
    return rows;
};

const formatManagerEventDateRange = (startDate, endDate) => {
    const startText = formatTaskEmailDate(startDate);
    const endText = formatTaskEmailDate(endDate);
    if (!startDate && !endDate) return 'Chưa có thời gian';
    if (!endDate || startDate === endDate) return startText;
    return `${startText} - ${endText}`;
};

const sendManagerEventEmail = async({ member, title, description, startDate, endDate }) => {
    if (!member?.email || !isSmtpConfigured()) {
        return { sent: false, skipped: true };
    }

    const recipientName = member.display_name || member.email;
    const dateText = formatManagerEventDateRange(startDate, endDate);
    const subject = `Sự kiện dòng họ mới: ${title}`;
    const text = [
        `Xin chào ${recipientName},`,
        '',
        `Dòng họ vừa tạo sự kiện mới: ${title}`,
        `Thời gian: ${dateText}`,
        description ? `Mô tả: ${description}` : null,
        '',
        'Vui lòng đăng nhập Gia Phả Việt để xem chi tiết trong mục Lịch Việt Nam hoặc Sự kiện.',
    ].filter(Boolean).join('\n');

    const html = `
        <p>Xin chào <strong>${escapeHtml(recipientName)}</strong>,</p>
        <p>Dòng họ vừa tạo một sự kiện mới trên Gia Phả Việt.</p>
        <ul>
            <li><strong>Sự kiện:</strong> ${escapeHtml(title)}</li>
            <li><strong>Thời gian:</strong> ${escapeHtml(dateText)}</li>
            ${description ? `<li><strong>Mô tả:</strong> ${escapeHtml(description)}</li>` : ''}
        </ul>
        <p>Vui lòng đăng nhập hệ thống để xem chi tiết trong mục Lịch Việt Nam hoặc Sự kiện.</p>
    `;

    await sendMail({ to: member.email, subject, text, html });
    return { sent: true, skipped: false };
};

const notifyClanAboutManagerEvent = async(req, { clanId, eventId, title, description, startDate, endDate }) => {
    const recipients = await getClanActiveAccountsForEvent(clanId);
    const linkUrl = '/user/calendar';
    const message = `Sự kiện "${title}" diễn ra ${formatManagerEventDateRange(startDate, endDate)}.`;

    let notificationCount = 0;
    const emailSummary = { sent: 0, skipped: 0, failed: 0 };

    for (const member of recipients) {
        const id = await tryDelivery('thông báo sự kiện', () => createNotification({
            receiverAccountId: member.account_id,
            receiverPersonId: member.person_id,
            type: 'manager_event_created',
            title: `Sự kiện mới: ${title}`,
            message,
            linkUrl,
        }));
        if (id != null) notificationCount++;

        try {
            const mailResult = await sendManagerEventEmail({ member, title, description, startDate, endDate });
            if (mailResult.sent) emailSummary.sent += 1;
            else if (mailResult.skipped) emailSummary.skipped += 1;
        } catch (error) {
            emailSummary.failed += 1;
            console.error('manager event email error:', { account_id: member.account_id, error: error.message });
        }
    }

    const io = req.app?.get?.('io') || req.app?.locals?.io;
    if (io) {
        for (const member of recipients) {
            await tryDelivery('sự kiện qua socket', () => io.to(`account_${member.account_id}`).emit('notification', {
                type: 'manager_event_created',
                title: `Sự kiện mới: ${title}`,
                message,
                event_id: eventId,
            }));
        }
    }

    return { notificationCount, email: emailSummary };
};


const enqueueClanAboutManagerEventNotification = (req, payload) => {
    const app = req?.app || null;
    const jobPayload = { ...payload };

    setImmediate(() => {
        notifyClanAboutManagerEvent({ app }, jobPayload)
            .catch((error) => {
                console.error('manager event notification job failed:', {
                    event_id: jobPayload.eventId,
                    error: error?.message || error,
                });
            });
    });

    return { queued: true };
};

module.exports = {
    computeManagerEventStatusSql,
    normalizeManagerEventDates,
    getClanActiveAccountsForEvent,
    formatManagerEventDateRange,
    sendManagerEventEmail,
    notifyClanAboutManagerEvent,
    enqueueClanAboutManagerEventNotification,
};
