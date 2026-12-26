const db = require('../../config/db');
const { createNotification } = require('../../shared/utils/notifications');
const { sendMail, isSmtpConfigured } = require('../../shared/utils/email');
const { ensureGenealogySchema } = require('../genealogy/genealogySchema.service');
const { applyYearlyRecurrence, PERSON_EVENT_TYPES } = require('./calendarRecurrence');
const { anniversaryInLunarYear, shiftNote } = require('./lunarAnniversary');
const { pad2, toIsoDate, convertLunar2SolarDate, solarIsoToLunar, formatLunarDisplay } = require('./lunarConversion');
const { addDays, nextOccurrence, dueWindowStart } = require('./reminderOccurrence');
const { buildReminderEmail } = require('./reminderEmail');
const { findClanName } = require('./calendar.repository');
const { visibleEvents } = require('./visibleEvents');
const { can, isAdmin } = require('../../config/permissions');
const { getManagerClanId } = require('../manager/managerClan.service');
const { ensureArchivedMembersTable } = require('../manager/archive.service');
const { ARCHIVED_MEMBER_JOIN_SQL, ACTIVE_TREE_MEMBER_WHERE_SQL } = require('../manager/common.service');

let schemaReady = false;
let schedulerStarted = false;
let personLinkSupport = null;
let personLinkCheckedAt = 0;

const EVENT_TYPES = new Set(['family', 'study', 'holiday', 'personal', 'lunar', 'birthday', 'death_anniversary', 'manager_event']);
const EVENT_VISIBILITIES = new Set(['personal', 'global']);

const toDisplayDate = (dateValue) => {
  const iso = toIsoDate(dateValue);
  if (!iso) return '';
  const [year, month, day] = iso.split('-');
  return `${day}/${month}/${year}`;
};

const normalizeText = (value, max = 255) => String(value || '').trim().slice(0, max);

const normalizeEventType = (value) => {
  const type = String(value || 'personal').trim().toLowerCase();
  return EVENT_TYPES.has(type) ? type : 'personal';
};

const normalizeVisibility = (value) => {
  const visibility = String(value || 'personal').trim().toLowerCase();
  return EVENT_VISIBILITIES.has(visibility) ? visibility : 'personal';
};

const normalizeReminderDays = (value) => {
  const number = Number(value ?? 0);
  if (!Number.isFinite(number)) return 0;
  return Math.min(365, Math.max(0, Math.round(number)));
};
const emitCalendarUpdated = (req, event, action = 'calendar_updated') => {
  const io = req.app?.locals?.io;

  if (!io || !event) {
    console.warn('⚠️ Không thể emit calendar_updated: thiếu io hoặc event');
    return;
  }

  const payload = {
    action,
    event_id: event.id || event.event_id || null,
    clan_id: event.clan_id || null,
    visibility: event.visibility || 'personal',
    actor_account_id: req.user?.id || req.user?.account_id || null,
    updated_at: new Date().toISOString(),
  };

  if (payload.visibility === 'global' && payload.clan_id) {
    io.to(`clan_${payload.clan_id}`).emit('calendar_updated', payload);
    return;
  }

  const accountId = event.creator_account_id || req.user?.id || req.user?.account_id;

  if (accountId) {
    io.to(`account_${accountId}`).emit('calendar_updated', payload);
  }
};

let managerEventSchemaReady = false;

const ensureManagerEventsForCalendarSchema = async () => {
  if (managerEventSchemaReady) return;

  const [columns] = await db.query('SHOW COLUMNS FROM events');
  const names = new Set(columns.map((column) => column.Field));

  if (!names.has('start_date')) {
    await db.query('ALTER TABLE events ADD COLUMN start_date DATE NULL AFTER title');
  }

  if (!names.has('end_date')) {
    await db.query('ALTER TABLE events ADD COLUMN end_date DATE NULL AFTER start_date');
  }

  if (!names.has('status')) {
    await db.query("ALTER TABLE events ADD COLUMN status ENUM('upcoming','ongoing','ended') NOT NULL DEFAULT 'upcoming' AFTER end_date");
  }

  await db.query(`
    UPDATE events
    SET
      start_date = COALESCE(start_date, event_date),
      end_date = COALESCE(end_date, start_date, event_date)
    WHERE event_date IS NOT NULL
      AND (start_date IS NULL OR end_date IS NULL)
  `);

  try {
    await db.query('CREATE INDEX idx_events_clan_range ON events (clan_id, start_date, end_date)');
  } catch (error) {
    if (error?.code !== 'ER_DUP_KEYNAME') throw error;
  }

  managerEventSchemaReady = true;
};

const addDaysIso = (isoDate, days) => {
  const date = new Date(`${isoDate}T00:00:00`);
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
};

const buildManagerEventsForCalendar = async ({ clanId, from, to }) => {
  if (!clanId || !from || !to) return [];
  await ensureManagerEventsForCalendarSchema();

  const [rows] = await db.query(
    `
    SELECT
      e.id,
      e.clan_id,
      e.title,
      e.description,
      COALESCE(e.start_date, e.event_date) AS start_date,
      COALESCE(e.end_date, e.start_date, e.event_date) AS end_date,
      CASE
        WHEN COALESCE(e.end_date, e.start_date, e.event_date) < CURDATE() THEN 'ended'
        WHEN COALESCE(e.start_date, e.event_date) <= CURDATE()
          AND COALESCE(e.end_date, e.start_date, e.event_date) >= CURDATE() THEN 'ongoing'
        ELSE 'upcoming'
      END AS status
    FROM events e
    WHERE e.clan_id = ?
      AND COALESCE(e.start_date, e.event_date) IS NOT NULL
      AND COALESCE(e.end_date, e.start_date, e.event_date) >= ?
      AND COALESCE(e.start_date, e.event_date) <= ?
    ORDER BY COALESCE(e.start_date, e.event_date) ASC, e.id ASC
    `,
    [clanId, from, to]
  );

  const events = [];

  for (const row of rows) {
    let current = toIsoDate(row.start_date);
    const end = toIsoDate(row.end_date) || current;
    if (!current || !end) continue;

    while (current <= end) {
      if (current >= from && current <= to) {
        events.push({
          id: `manager-event-${row.id}-${current}`,
          manager_event_id: row.id,
          clan_id: row.clan_id,
          creator_account_id: null,
          creator_name: 'Dòng họ',
          title: row.title,
          date: current,
          event_date: current,
          start_date: toIsoDate(row.start_date),
          end_date: toIsoDate(row.end_date),
          time: '',
          event_time: '',
          type: 'manager_event',
          note: row.description || '',
          description: row.description || '',
          visibility: 'global',
          scope: 'global',
          is_global: true,
          source: 'manager_event',
          status: row.status || 'upcoming',
          can_edit: false,
          can_delete: false,
          reminder_days: null,
          reminder_sent_at: null,
          email_sent_at: null,
          created_at: null,
          updated_at: null,
        });
      }
      current = addDaysIso(current, 1);
      if (events.length > 2000) break;
    }
  }

  return events;
};

const ensureCalendarSchema = async () => {
  if (schemaReady) return;

  await db.query(`
    CREATE TABLE IF NOT EXISTS calendar_events (
      id INT PRIMARY KEY AUTO_INCREMENT,
      clan_id INT NULL,
      creator_account_id INT NOT NULL,
      title VARCHAR(255) NOT NULL,
      event_date DATE NOT NULL,
      event_time VARCHAR(10) NULL,
      type VARCHAR(30) NOT NULL DEFAULT 'personal',
      note TEXT NULL,
      visibility ENUM('personal','global') NOT NULL DEFAULT 'global',
      reminder_days INT NOT NULL DEFAULT 0,
      reminder_sent_at DATETIME NULL,
      email_sent_at DATETIME NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_calendar_events_clan_date (clan_id, event_date),
      KEY idx_calendar_events_visibility (clan_id, visibility, event_date),
      KEY idx_calendar_events_reminder (reminder_sent_at, event_date),
      KEY idx_calendar_events_creator (creator_account_id),
      CONSTRAINT fk_calendar_events_creator FOREIGN KEY (creator_account_id) REFERENCES accounts(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  const [columns] = await db.query(
    "SHOW COLUMNS FROM calendar_events LIKE 'visibility'"
  );

  if (!columns.length) {
    await db.query(
      "ALTER TABLE calendar_events ADD COLUMN visibility ENUM('personal','global') NOT NULL DEFAULT 'global' AFTER note"
    );
  }

  try {
    await db.query(
      'CREATE INDEX idx_calendar_events_visibility ON calendar_events (clan_id, visibility, event_date)'
    );
  } catch (error) {
    if (error?.code !== 'ER_DUP_KEYNAME') throw error;
  }

  // Sự kiện gắn với một người (giỗ, sinh nhật) và lặp hằng năm: thêm 2 cột nullable/mặc định 0, chỉ thêm khi chưa có.
  const [personColumns] = await db.query("SHOW COLUMNS FROM calendar_events LIKE 'person_id'");
  if (!personColumns.length) {
    await db.query('ALTER TABLE calendar_events ADD COLUMN person_id INT NULL AFTER note');
  }
  const [repeatColumns] = await db.query("SHOW COLUMNS FROM calendar_events LIKE 'repeat_yearly'");
  if (!repeatColumns.length) {
    await db.query('ALTER TABLE calendar_events ADD COLUMN repeat_yearly TINYINT(1) NOT NULL DEFAULT 0 AFTER person_id');
  }
  personLinkSupport = null;

  schemaReady = true;
};

// Cột person_id/repeat_yearly có thể chưa tồn tại (production chưa chạy migration, DISABLE_RUNTIME_DDL bỏ qua ALTER):
// kiểm tra bằng SHOW COLUMNS, nhớ kết quả "có" mãi, kết quả "chưa có" chỉ nhớ 60 giây để migration xong là dùng được.
const hasPersonLinkColumns = async () => {
  if (personLinkSupport === true) return true;
  if (personLinkSupport === false && Date.now() - personLinkCheckedAt < 60000) return false;
  try {
    const [rows] = await db.query("SHOW COLUMNS FROM calendar_events WHERE Field IN ('person_id', 'repeat_yearly')");
    personLinkSupport = Array.isArray(rows) && rows.length >= 2;
  } catch (error) {
    personLinkSupport = false;
  }
  personLinkCheckedAt = Date.now();
  return personLinkSupport;
};

const getUserContext = async (accountId) => {
  const [rows] = await db.query(
    `
    SELECT
      a.id AS account_id,
      a.email AS account_email,
      a.role_id,
      a.status,
      a.person_id,
      p.display_name,
      p.first_name,
      p.middle_name,
      p.surname,
      p.clan_id
    FROM accounts a
    LEFT JOIN people p ON p.id = a.person_id
    WHERE a.id = ?
    LIMIT 1
    `,
    [accountId]
  );

  return rows[0] || null;
};

const resolveClanId = async (req) => {
  const context = await getUserContext(req.user.id);
  if (isAdmin(req.user)) {
    const requested = Number(req.query?.clan_id || req.body?.clan_id);
    if (Number.isFinite(requested) && requested > 0) return requested;
    if (context?.clan_id) return context.clan_id;

    const [firstClan] = await db.query('SELECT id FROM clans ORDER BY id ASC LIMIT 1');
    return firstClan[0]?.id || null;
  }

  if (context?.clan_id) return context.clan_id;

  try {
    const [memberships] = await db.query(
      `
      SELECT clan_id
      FROM account_clans
      WHERE account_id = ? AND status = 'active'
      ORDER BY id ASC
      LIMIT 1
      `,
      [req.user.id]
    );
    if (memberships[0]?.clan_id) return memberships[0].clan_id;
  } catch (error) {
    if (error?.code !== 'ER_NO_SUCH_TABLE') throw error;
  }

  return null;
};

const isManagerOrAdmin = (req) => can(req.user, 'clan.manage');

const canManageCalendarEvent = (req, row) => {
  if (!row || !req?.user?.id) return false;
  if (isManagerOrAdmin(req)) return true;
  return Number(row.creator_account_id) === Number(req.user.id);
};

const mapEventRow = (row, req = null) => {
  const visibility = row.visibility || 'personal';
  const manageable = req ? canManageCalendarEvent(req, row) : false;

  return {
    id: row.id,
    clan_id: row.clan_id,
    creator_account_id: row.creator_account_id,
    creator_name: row.creator_name || 'Thành viên',
    title: row.title,
    date: toIsoDate(row.event_date),
    event_date: toIsoDate(row.event_date),
    time: row.event_time || '',
    event_time: row.event_time || '',
    type: row.type || 'personal',
    note: row.note || '',
    person_id: row.person_id ?? null,
    repeat_yearly: Boolean(Number(row.repeat_yearly || 0)),
    visibility,
    scope: visibility,
    is_global: visibility === 'global',
    can_edit: manageable,
    can_delete: manageable,
    reminder_days: Number(row.reminder_days || 0),
    reminder_sent_at: row.reminder_sent_at || null,
    email_sent_at: row.email_sent_at || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
};

const getPersonDisplayName = (person) => {
  const text = [person.surname, person.middle_name, person.first_name].filter(Boolean).join(' ').trim();
  return person.display_name || text || `Thành viên #${person.id}`;
};

// personIds: chỉ tính cho những người này (nhắc lịch lặp); bỏ trống là cả dòng họ.
const buildYearlyPersonEvents = async ({ clanId, from, to, personIds = [] }) => {
  if (!clanId || !from || !to) return [];

  const fromDate = new Date(`${from}T00:00:00`);
  const toDate = new Date(`${to}T00:00:00`);
  if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) return [];

  const fromYear = fromDate.getFullYear();
  const toYear = toDate.getFullYear();

  await ensureGenealogySchema();
  await ensureArchivedMembersTable();
  // Lọc người như cây gia phả: bỏ người đã lưu trữ và người có tài khoản chưa duyệt.
  // Ngày giỗ âm lịch (death_anniversary_lunar) được ưu tiên: gia phả xưa thường chỉ ghi ngày giỗ, không ghi ngày mất dương lịch.
  // Ngày chỉ biết năm/ước lượng (lưu dạng 01-01) không được dùng để sinh sinh nhật/ngày giỗ giả.
  const [people] = await db.query(
    `
    SELECT id, display_name, surname, middle_name, first_name, birth_date, death_date, is_living,
           birth_date_precision, death_date_precision, death_anniversary_lunar
    FROM people
    WHERE clan_id = ?
      AND id IN (
        SELECT p.id FROM people p
        LEFT JOIN accounts a ON a.person_id = p.id
        ${ARCHIVED_MEMBER_JOIN_SQL}
        WHERE p.clan_id = ? ${ACTIVE_TREE_MEMBER_WHERE_SQL}
      )${personIds.length ? ` AND id IN (${personIds.map(() => '?').join(',')})` : ''}
      AND (
        (is_living = 1 AND birth_date IS NOT NULL AND birth_date_precision = 'exact')
        OR ((is_living = 0 OR is_living IS NULL OR death_date IS NOT NULL)
            AND ((death_date IS NOT NULL AND death_date_precision = 'exact') OR death_anniversary_lunar IS NOT NULL))
      )
    ORDER BY display_name ASC, id ASC
    `,
    [clanId, clanId, ...personIds]
  );

  const events = [];
  const seen = new Set();

  const pushPersonEvent = ({ person, eventDate, yearKey, isLiving, name, note, lunarDate = "", originalLunarDate = "", anniversaryLunarDate = "" }) => {
    if (!eventDate || eventDate < from || eventDate > to) return;
    const key = `${isLiving ? 'birthday' : 'death'}-${person.id}-${eventDate}`;
    if (seen.has(key)) return;
    seen.add(key);

    events.push({
      id: `${isLiving ? 'birthday' : 'death'}-${person.id}-${yearKey}`,
      clan_id: clanId,
      creator_account_id: null,
      creator_name: 'Hệ thống',
      title: isLiving ? `Sinh nhật ${name}` : `Ngày giỗ ${name}`,
      date: eventDate,
      event_date: eventDate,
      time: '',
      event_time: '',
      type: isLiving ? 'birthday' : 'death_anniversary',
      note,
      visibility: 'global',
      scope: 'global',
      is_global: true,
      source: 'person_anniversary',
      person_id: person.id,
      lunar_date: lunarDate,
      original_lunar_date: originalLunarDate,
      anniversary_lunar_date: anniversaryLunarDate,
      can_edit: false,
      can_delete: false,
      reminder_days: null,
      reminder_sent_at: null,
      email_sent_at: null,
      created_at: null,
      updated_at: null,
    });
  };

  for (const person of people) {
    const isLiving = Number(person.is_living) === 1;
    const name = getPersonDisplayName(person);

    if (isLiving) {
      // Sinh nhật luôn lặp theo ngày dương đã nhập trong hồ sơ.
      const birthDate = toIsoDate(person.birth_date);
      if (!birthDate) continue;
      const [, month, day] = birthDate.split('-');

      for (let year = fromYear; year <= toYear; year += 1) {
        let eventDate = `${year}-${month}-${day}`;
        const parsed = new Date(`${eventDate}T00:00:00`);

        // Nếu sinh 29/02, năm không nhuận sẽ hiển thị 28/02.
        if (Number.isNaN(parsed.getTime()) || parsed.getMonth() + 1 !== Number(month)) {
          if (month === '02' && day === '29') eventDate = `${year}-02-28`;
          else continue;
        }

        const birthdayLunar = solarIsoToLunar(eventDate);
        pushPersonEvent({
          person,
          eventDate,
          yearKey: year,
          isLiving: true,
          name,
          lunarDate: formatLunarDisplay(birthdayLunar),
          note: `Tự động từ ngày sinh dương lịch của ${name}. Ngày sinh âm lịch năm này: ${formatLunarDisplay(birthdayLunar)}.`,
        });
      }

      continue;
    }

    // Ngày giỗ lặp theo ngày âm: lấy ngày âm gốc (ghi sẵn hoặc đổi từ ngày mất), mỗi năm âm đổi lại sang dương.
    // Tháng thiếu và tháng nhuận xử lý ở lunarAnniversary.js.
    const deathDate = toIsoDate(person.death_date);
    const recordedAnniversary = String(person.death_anniversary_lunar || '').match(/^(\d{1,2})-(\d{1,2})$/);
    const deathLunar = recordedAnniversary
      ? { day: Number(recordedAnniversary[2]), month: Number(recordedAnniversary[1]), leap: 0 }
      : person.death_date_precision === 'exact' ? solarIsoToLunar(deathDate) : null;
    if (!deathLunar) continue;

    for (let lunarYear = fromYear - 1; lunarYear <= toYear + 1; lunarYear += 1) {
      const anniversary = anniversaryInLunarYear(deathLunar, lunarYear, { toSolar: convertLunar2SolarDate, toLunar: solarIsoToLunar });
      if (!anniversary) continue;
      const eventDate = anniversary.iso;
      const shifted = [deathLunar.leap ? 'Mất vào tháng nhuận nên giỗ tính theo tháng thường.' : '', shiftNote(anniversary)].filter(Boolean).join(' ');
      const anniversaryLunar = solarIsoToLunar(eventDate);
      const originalDeathLunarText = recordedAnniversary
        ? `${pad2(deathLunar.day)}/${pad2(deathLunar.month)} âm lịch`
        : formatLunarDisplay(deathLunar);
      const anniversaryLunarText = formatLunarDisplay(anniversaryLunar);
      pushPersonEvent({
        person,
        eventDate,
        yearKey: lunarYear,
        isLiving: false,
        name,
        lunarDate: anniversaryLunarText,
        originalLunarDate: originalDeathLunarText,
        anniversaryLunarDate: anniversaryLunarText,
        note: recordedAnniversary
          ? `Tự động từ ngày giỗ âm lịch đã ghi của ${name} (${originalDeathLunarText}). Ngày giỗ năm này: ${anniversaryLunarText}.${shifted ? ` ${shifted}` : ''}`
          : `Tự động từ ngày mất của ${name}. Ngày mất dương lịch: ${toDisplayDate(deathDate)}. Ngày mất âm lịch gốc: ${originalDeathLunarText}. Ngày giỗ âm lịch năm này: ${anniversaryLunarText}.${shifted ? ` ${shifted}` : ''}`,
      });
    }
  }

  return events;
};

const getClanRecipients = async (clanId) => {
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

const getCreatorRecipient = async (accountId) => {
  const [rows] = await db.query(
    `
    SELECT
      a.id AS account_id,
      a.email,
      p.id AS person_id,
      COALESCE(NULLIF(p.display_name, ''), CONCAT_WS(' ', p.surname, p.middle_name, p.first_name), a.email) AS display_name
    FROM accounts a
    LEFT JOIN people p ON p.id = a.person_id
    WHERE a.id = ? AND a.status = 'active'
    LIMIT 1
    `,
    [accountId]
  );

  return rows;
};

const getEventRecipients = async (event) => {
  if ((event.visibility || 'personal') === 'global') {
    return getClanRecipients(event.clan_id);
  }

  return getCreatorRecipient(event.creator_account_id);
};

const sendReminderEmail = async ({ recipient, event }) => {
  if (!recipient?.email || !isSmtpConfigured()) return { sent: false, skipped: true };

  const { subject, text, html } = buildReminderEmail({ recipient, event, eventDate: toDisplayDate(event.event_date || event.date) });
  await sendMail({ to: recipient.email, subject, text, html });
  return { sent: true, skipped: false };
};

const notifyEventRecipients = async (eventRow) => {
  await ensureCalendarSchema();
  const event = mapEventRow(eventRow);
  const recipients = await getEventRecipients(event);
  const eventDate = toDisplayDate(event.event_date);
  const linkUrl = '/user/calendar';
  let notificationCount = 0;
  let emailSent = 0;
  let emailSkipped = 0;
  let emailFailed = 0;

  for (const recipient of recipients) {
    try {
      await createNotification({
        receiverAccountId: recipient.account_id,
        receiverPersonId: recipient.person_id,
        type: 'calendar_reminder',
        title: `Nhắc lịch: ${event.title}`,
        message: `${event.title} vào ngày ${eventDate}${event.time ? ` lúc ${event.time}` : ''}.`,
        linkUrl,
      });
      notificationCount += 1;
    } catch (error) {
      console.error('calendar notification error:', error);
    }

    try {
      const emailResult = await sendReminderEmail({ recipient, event });
      if (emailResult.sent) emailSent += 1;
      else emailSkipped += 1;
    } catch (error) {
      emailFailed += 1;
      console.error('calendar email error:', { account_id: recipient.account_id, error: error.message });
    }
  }

  return { notificationCount, emailSent, emailSkipped, emailFailed };
};

// Giành quyền gửi bằng một UPDATE có điều kiện: nhiều instance cùng chạy scheduler thì chỉ một instance gửi, tránh trùng.
// windowStart (sự kiện lặp): lần nhắc trước ngày này thuộc về năm trước nên vẫn được giành. Trả null nếu không giành được.
const claimAndNotify = async (event, windowStart = null) => {
  const [claim] = await db.query(
    `UPDATE calendar_events SET reminder_sent_at = NOW() WHERE id = ? AND ${windowStart ? '(reminder_sent_at IS NULL OR reminder_sent_at < ?)' : 'reminder_sent_at IS NULL'}`,
    windowStart ? [event.id, windowStart] : [event.id]
  );
  if (!claim.affectedRows) return null;

  let result;
  try {
    result = await notifyEventRecipients(event);
  } catch (error) {
    // Gửi thất bại hoàn toàn: trả lại để lần quét sau thử lại.
    await db.query('UPDATE calendar_events SET reminder_sent_at = NULL WHERE id = ?', [event.id]);
    throw error;
  }

  if (result.emailSent > 0) {
    await db.query('UPDATE calendar_events SET email_sent_at = NOW() WHERE id = ?', [event.id]);
  }
  return { event_id: event.id, ...result };
};

// Ngày giỗ/sinh nhật tự tính của những người gắn với sự kiện lặp, khóa `người|loại`: nhắc đúng ngày đang hiện trên lịch.
const loadAutoDates = async (events, today) => {
  const peopleByClan = new Map();
  for (const event of events) {
    if (!event.person_id || !event.clan_id || !PERSON_EVENT_TYPES.has(event.type)) continue;
    peopleByClan.set(event.clan_id, (peopleByClan.get(event.clan_id) || new Set()).add(event.person_id));
  }
  const dates = new Map();
  for (const [clanId, personIds] of peopleByClan) {
    const autoEvents = await buildYearlyPersonEvents({ clanId, from: addDays(today, -1), to: addDays(today, 400), personIds: [...personIds] });
    for (const auto of autoEvents) {
      const key = `${auto.person_id}|${auto.type}`;
      dates.set(key, [...(dates.get(key) || []), auto.event_date]);
    }
  }
  return dates;
};

// Sự kiện lặp hằng năm có ngày gốc đã qua: nhắc theo lần lặp kế tiếp. eventId: chỉ xét một sự kiện (vừa tạo).
const processRecurringReminders = async ({ clanId = null, eventId = null, limit = 50 }) => {
  if (limit <= 0 || !(await hasPersonLinkColumns())) return [];
  const [events] = await db.query(
    `SELECT *, DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today_iso, DATE_FORMAT(reminder_sent_at, '%Y-%m-%d') AS sent_on
    FROM calendar_events
    WHERE repeat_yearly = 1
      AND event_date < DATE_SUB(CURDATE(), INTERVAL 1 DAY)${clanId == null ? '' : ' AND clan_id = ?'}${eventId == null ? '' : ' AND id = ?'}
    ORDER BY id ASC`,
    [clanId, eventId].filter((value) => value != null)
  );
  if (!events.length) return [];

  const today = events[0].today_iso;
  const autoDates = await loadAutoDates(events, today);
  const summary = [];
  for (const event of events) {
    if (summary.length >= limit) break;
    const occurrence = nextOccurrence(event, today, autoDates.get(`${event.person_id}|${event.type}`));
    const windowStart = dueWindowStart({ occurrence, reminderDays: event.reminder_days, today, sentOn: event.sent_on });
    if (!windowStart) continue;
    const result = await claimAndNotify({ ...event, event_date: occurrence }, windowStart);
    if (result) summary.push(result);
  }
  return summary;
};

// clanId = null: quét toàn hệ thống (scheduler, admin). Có clanId: chỉ nhắc lịch của dòng họ đó.
const processDueReminders = async (clanId = null) => {
  await ensureCalendarSchema();
  const [events] = await db.query(
    `SELECT * FROM calendar_events
    WHERE reminder_sent_at IS NULL
      AND DATE_SUB(event_date, INTERVAL reminder_days DAY) <= CURDATE()
      AND event_date >= DATE_SUB(CURDATE(), INTERVAL 1 DAY)${clanId == null ? '' : ' AND clan_id = ?'}
    ORDER BY event_date ASC, id ASC
    LIMIT 50`,
    clanId == null ? [] : [clanId]
  );

  const summary = [];
  for (const event of events) {
    const result = await claimAndNotify(event);
    if (result) summary.push(result);
  }
  return [...summary, ...(await processRecurringReminders({ clanId, limit: 50 - summary.length }))];
};

exports.listEvents = async (req, res) => {
  try {
    await ensureCalendarSchema();
    await ensureManagerEventsForCalendarSchema();

    const clanId = await resolveClanId(req);
    if (!clanId) {
      return res.status(404).json({ success: false, message: 'Không xác định được dòng họ để xem lịch.' });
    }

    const from = toIsoDate(req.query.from || req.query.date_from) || `${new Date().getFullYear()}-01-01`;
    const to = toIsoDate(req.query.to || req.query.date_to) || `${new Date().getFullYear()}-12-31`;

    // Sự kiện lặp hằng năm có ngày gốc trước `from` vẫn phải được lấy để sinh bản cho năm đang xem.
    const withRecurrence = await hasPersonLinkColumns();
    const [rows] = await db.query(
      `
      SELECT
        e.*,
        COALESCE(NULLIF(p.display_name, ''), CONCAT_WS(' ', p.surname, p.middle_name, p.first_name)) AS creator_name
      FROM calendar_events e
      LEFT JOIN accounts a ON a.id = e.creator_account_id
      LEFT JOIN people p ON p.id = a.person_id
      WHERE e.clan_id = ?
        AND ${withRecurrence ? '(e.event_date BETWEEN ? AND ? OR (e.repeat_yearly = 1 AND e.event_date < ?))' : 'e.event_date BETWEEN ? AND ?'}
        AND (COALESCE(e.visibility, 'global') = 'global' OR e.creator_account_id = ?)
      ORDER BY e.event_date ASC, e.event_time ASC, e.id ASC
      `,
      withRecurrence ? [clanId, from, to, from, req.user.id] : [clanId, from, to, req.user.id]
    );

    const dbEvents = rows.map((row) => mapEventRow(row, req));
    const autoPersonEvents = await buildYearlyPersonEvents({ clanId, from, to });
    // Lặp hằng năm cho sự kiện gắn người, đồng thời không trùng ngày giỗ/sinh nhật tự tính (theo người + loại + năm).
    const { userEvents, autoEvents: personEvents } = applyYearlyRecurrence({ userEvents: dbEvents, autoEvents: autoPersonEvents, from, to });
    const managerEvents = await buildManagerEventsForCalendar({ clanId, from, to });
    const events = (await visibleEvents(clanId, req.user, [...userEvents, ...personEvents, ...managerEvents])).sort((a, b) => {
      const dateCompare = String(a.event_date || a.date).localeCompare(String(b.event_date || b.date));
      if (dateCompare !== 0) return dateCompare;
      return String(a.title || '').localeCompare(String(b.title || ''), 'vi');
    });

    return res.json({ success: true, events, clan_id: clanId, clan_name: await findClanName(clanId) });
  } catch (error) {
    console.error('calendar listEvents error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi lấy lịch.' });
  }
};

const PERSON_NOT_IN_CLAN = 'Người được gắn với lịch không thuộc dòng họ này.';

// Gắn người + lặp hằng năm: chỉ ghi khi DB đã có cột; người phải thuộc đúng dòng họ.
// Trường không gửi lên thì giữ giá trị của `existing` (khi sửa) hoặc để trống (khi tạo).
const readPersonLink = async (body, clanId, supported, existing = {}) => {
  let personId = existing.person_id ?? null;
  let repeatYearly = Number(existing.repeat_yearly || 0) ? 1 : 0;
  if (!supported) return { personId, repeatYearly };

  const personInput = body.person_id !== undefined ? body.person_id : body.personId;
  if (personInput !== undefined) {
    const requested = Number(personInput);
    personId = Number.isInteger(requested) && requested > 0 ? requested : null;
    if (personId && personId !== Number(existing.person_id)) {
      const [rows] = await db.query('SELECT id FROM people WHERE id = ? AND clan_id = ? LIMIT 1', [personId, clanId]);
      if (!rows.length) return { invalidPerson: true };
    }
  }
  const repeatInput = body.repeat_yearly ?? body.repeatYearly;
  if (repeatInput !== undefined) repeatYearly = [true, 1, '1', 'true'].includes(repeatInput) ? 1 : 0;
  return { personId, repeatYearly };
};

exports.createEvent = async (req, res) => {
  try {
    await ensureCalendarSchema();

    const clanId = await resolveClanId(req);
    if (!clanId) {
      return res.status(404).json({ success: false, message: 'Không xác định được dòng họ để tạo lịch.' });
    }

    const title = normalizeText(req.body.title);
    const eventDate = toIsoDate(req.body.date || req.body.event_date);
    const eventTime = normalizeText(req.body.time || req.body.event_time, 10) || null;
    const type = normalizeEventType(req.body.type);
    const note = normalizeText(req.body.note, 2000) || null;
    let visibility = normalizeVisibility(req.body.visibility || req.body.scope);
    if (!isManagerOrAdmin(req)) visibility = 'personal';
    const reminderDays = normalizeReminderDays(req.body.reminder_days ?? req.body.reminderDays);

    if (!title) {
      return res.status(400).json({ success: false, message: 'Tên lịch không được để trống.' });
    }

    if (!eventDate) {
      return res.status(400).json({ success: false, message: 'Ngày lịch không hợp lệ.' });
    }

    const supportsPersonLink = await hasPersonLinkColumns();
    const { personId, repeatYearly, invalidPerson } = await readPersonLink(req.body, clanId, supportsPersonLink);
    if (invalidPerson) return res.status(400).json({ success: false, message: PERSON_NOT_IN_CLAN });

    const [result] = await db.query(
      supportsPersonLink
        ? `
      INSERT INTO calendar_events
        (clan_id, creator_account_id, title, event_date, event_time, type, note, visibility, reminder_days, person_id, repeat_yearly)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `
        : `
      INSERT INTO calendar_events
        (clan_id, creator_account_id, title, event_date, event_time, type, note, visibility, reminder_days)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      supportsPersonLink
        ? [clanId, req.user.id, title, eventDate, eventTime, type, note, visibility, reminderDays, personId, repeatYearly]
        : [clanId, req.user.id, title, eventDate, eventTime, type, note, visibility, reminderDays]
    );

    const [rows] = await db.query('SELECT * FROM calendar_events WHERE id = ? LIMIT 1', [result.insertId]);
    const created = rows[0];

    const reminderDate = new Date(eventDate);
    reminderDate.setDate(reminderDate.getDate() - reminderDays);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (repeatYearly && new Date(`${eventDate}T00:00:00`) < today) {
      // Ngày gốc đã qua: chỉ nhắc nếu lần lặp kế tiếp đã tới hạn. Lỗi thì lần quét nền sau nhắc lại.
      const sent = await processRecurringReminders({ eventId: created.id }).catch((error) => {
        console.error('calendar recurring reminder error:', error);
        return [];
      });
      if (sent.length) created.reminder_sent_at = new Date();
    } else if (reminderDate <= today) {
      const notifyResult = await notifyEventRecipients(created);
      await db.query(
        'UPDATE calendar_events SET reminder_sent_at = NOW(), email_sent_at = CASE WHEN ? > 0 THEN NOW() ELSE email_sent_at END WHERE id = ?',
        [notifyResult.emailSent, created.id]
      );
      created.reminder_sent_at = new Date();
    }

    emitCalendarUpdated(req, created, 'calendar_event_created');

return res.status(201).json({
  success: true,
  message: 'Đã tạo lịch quan trọng.',
  event: mapEventRow(created, req),
});
  } catch (error) {
    console.error('calendar createEvent error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi tạo lịch.' });
  }
};

exports.updateEvent = async (req, res) => {
  try {
    await ensureCalendarSchema();

    const eventId = Number(req.params.id);
    if (!Number.isFinite(eventId)) {
      return res.status(400).json({ success: false, message: 'ID lịch không hợp lệ.' });
    }

    const clanId = await resolveClanId(req);
    const [existingRows] = await db.query('SELECT * FROM calendar_events WHERE id = ? AND clan_id = ? LIMIT 1', [eventId, clanId]);
    const existing = existingRows[0];

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy lịch.' });
    }

    if (!isManagerOrAdmin(req) && Number(existing.creator_account_id) !== Number(req.user.id)) {
      return res.status(403).json({ success: false, message: 'Bạn chỉ được sửa lịch do mình tạo.' });
    }

    const title = normalizeText(req.body.title || existing.title);
    const eventDate = toIsoDate(req.body.date || req.body.event_date || existing.event_date);
    const eventTime = normalizeText(req.body.time ?? req.body.event_time ?? existing.event_time, 10) || null;
    const type = normalizeEventType(req.body.type || existing.type);
    const note = normalizeText(req.body.note ?? existing.note, 2000) || null;
    let visibility = normalizeVisibility(req.body.visibility || req.body.scope || existing.visibility);
    if (!isManagerOrAdmin(req)) visibility = 'personal';
    const reminderDays = normalizeReminderDays(req.body.reminder_days ?? req.body.reminderDays ?? existing.reminder_days);
    const shouldResetReminder = eventDate !== toIsoDate(existing.event_date) || reminderDays !== Number(existing.reminder_days || 0);

    const supportsPersonLink = await hasPersonLinkColumns();
    const { personId, repeatYearly, invalidPerson } = await readPersonLink(req.body, clanId, supportsPersonLink, existing);
    if (invalidPerson) return res.status(400).json({ success: false, message: PERSON_NOT_IN_CLAN });

    await db.query(
      `
      UPDATE calendar_events
      SET title = ?, event_date = ?, event_time = ?, type = ?, note = ?, visibility = ?, reminder_days = ?,
          reminder_sent_at = CASE WHEN ? THEN NULL ELSE reminder_sent_at END,
          email_sent_at = CASE WHEN ? THEN NULL ELSE email_sent_at END${supportsPersonLink ? ', person_id = ?, repeat_yearly = ?' : ''}
      WHERE id = ?
      `,
      [title, eventDate, eventTime, type, note, visibility, reminderDays, shouldResetReminder, shouldResetReminder,
        ...(supportsPersonLink ? [personId, repeatYearly] : []), eventId]
    );

    const [rows] = await db.query('SELECT * FROM calendar_events WHERE id = ? LIMIT 1', [eventId]);
    const updated = rows[0];

    emitCalendarUpdated(req, updated, 'calendar_event_updated');

    return res.json({
      success: true,
      message: 'Đã cập nhật lịch.',
      event: mapEventRow(updated, req),
    });
  } catch (error) {
    console.error('calendar updateEvent error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi cập nhật lịch.' });
  }
};

exports.deleteEvent = async (req, res) => {
  try {
    await ensureCalendarSchema();

    const eventId = Number(req.params.id);
    if (!Number.isFinite(eventId)) {
      return res.status(400).json({ success: false, message: 'ID lịch không hợp lệ.' });
    }

    const clanId = await resolveClanId(req);
    const [existingRows] = await db.query('SELECT * FROM calendar_events WHERE id = ? AND clan_id = ? LIMIT 1', [eventId, clanId]);
    const existing = existingRows[0];

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy lịch.' });
    }

    if (!isManagerOrAdmin(req) && Number(existing.creator_account_id) !== Number(req.user.id)) {
      return res.status(403).json({ success: false, message: 'Bạn chỉ được xóa lịch do mình tạo.' });
    }

    await db.query('DELETE FROM calendar_events WHERE id = ?', [eventId]);

    emitCalendarUpdated(req, existing, 'calendar_event_deleted');

    return res.json({ success: true, message: 'Đã xóa lịch.' });
  } catch (error) {
    console.error('calendar deleteEvent error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi xóa lịch.' });
  }
};

exports.runDueReminders = async (req, res) => {
  try {
    // Manager chỉ xử lý dòng họ của mình; chỉ admin mới chạy toàn hệ thống.
    const clanId = isAdmin(req.user) ? null : await getManagerClanId(req.user.id);
    if (!isAdmin(req.user) && clanId == null) return res.status(404).json({ success: false, message: 'Không xác định được dòng họ của manager.' });
    const summary = await processDueReminders(clanId);
    return res.json({ success: true, processed: summary.length, summary, smtp_configured: isSmtpConfigured() });
  } catch (error) {
    console.error('calendar runDueReminders error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi chạy nhắc lịch.' });
  }
};

exports.startCalendarReminderScheduler = (app) => {
  if (schedulerStarted) return;
  schedulerStarted = true;
  const run = async () => {
    try {
      await processDueReminders();
    } catch (error) {
      console.error('calendar reminder scheduler error:', error.message);
    }
  };

  setTimeout(run, 10000);
  setInterval(run, 5 * 60 * 1000);
};

exports.ensureCalendarSchema = ensureCalendarSchema;
exports.hasPersonLinkColumns = hasPersonLinkColumns;
exports.resolveClanId = resolveClanId;
exports.processDueReminders = processDueReminders;

exports.buildYearlyPersonEvents = buildYearlyPersonEvents;
exports.convertLunar2SolarDate = convertLunar2SolarDate;
exports.solarIsoToLunar = solarIsoToLunar;

// Dùng bởi scripts/migrate.js để chạy trước các bước chỉnh schema.
module.exports.ensureManagerEventsForCalendarSchema = ensureManagerEventsForCalendarSchema;
