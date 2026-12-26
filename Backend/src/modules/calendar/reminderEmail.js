const { escapeHtml } = require('../manager/common.service');

// Nội dung email nhắc lịch. Mọi chữ do người dùng nhập đều escape trong bản HTML.
function buildReminderEmail({ recipient, event, eventDate }) {
  const name = recipient.display_name || '';
  const when = `${eventDate}${event.event_time ? ` lúc ${event.event_time}` : ''}`;
  const text = [
    `Xin chào ${name},`,
    '',
    `Bạn có lịch quan trọng: ${event.title}`,
    `Ngày: ${when}`,
    event.note ? `Ghi chú: ${event.note}` : '',
    '',
    'Vui lòng đăng nhập Gia Phả Việt để xem chi tiết lịch.',
  ].filter(Boolean).join('\n');

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#4b2618">
      <h2 style="color:#8c281f;margin:0 0 12px">Nhắc lịch Gia Phả Việt</h2>
      <p>Xin chào <strong>${escapeHtml(name)}</strong>,</p>
      <p>Bạn có lịch quan trọng:</p>
      <div style="padding:14px 16px;border:1px solid #d8b36a;border-radius:12px;background:#fff8ea">
        <h3 style="margin:0 0 8px;color:#6b2a1d">${escapeHtml(event.title)}</h3>
        <p style="margin:0"><strong>Ngày:</strong> ${escapeHtml(when)}</p>
        ${event.note ? `<p style="margin:8px 0 0"><strong>Ghi chú:</strong> ${escapeHtml(event.note)}</p>` : ''}
      </div>
      <p style="margin-top:16px">Vui lòng đăng nhập Gia Phả Việt để xem chi tiết lịch.</p>
    </div>
  `;
  return { subject: `[Gia Phả Việt] Nhắc lịch: ${event.title}`, text, html };
}

module.exports = { buildReminderEmail };
