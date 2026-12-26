const { anniversaryInLunarYear, shiftNote } = require('./lunarAnniversary');
const { pad2, toIsoDate, convertLunar2SolarDate, solarIsoToLunar, formatLunarDisplay } = require('./lunarConversion');
const { toDisplayDate } = require('./calendarEvent.mapper');
const { ensureGenealogySchema } = require('../genealogy/genealogySchema.service');
const { ensureArchivedMembersTable } = require('../manager/archive.service');
const repository = require('./calendar.repository');

// Sinh nhật (theo ngày dương) và ngày giỗ (theo ngày âm) tự tính từ hồ sơ gia phả cho từng năm trong khoảng xem.

const getPersonDisplayName = (person) => {
  const text = [person.surname, person.middle_name, person.first_name].filter(Boolean).join(' ').trim();
  return person.display_name || text || `Thành viên #${person.id}`;
};

const toCalendarEvent = ({ clanId, person, eventDate, yearKey, isLiving, name, note, lunarDate = '', originalLunarDate = '', anniversaryLunarDate = '' }) => ({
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

// Sinh nhật luôn lặp theo ngày dương đã nhập trong hồ sơ.
const birthdaysOf = (person, { fromYear, toYear }) => {
  const birthDate = toIsoDate(person.birth_date);
  if (!birthDate) return [];
  const name = getPersonDisplayName(person);
  const [, month, day] = birthDate.split('-');
  const found = [];

  for (let year = fromYear; year <= toYear; year += 1) {
    let eventDate = `${year}-${month}-${day}`;
    const parsed = new Date(eventDate);

    // Nếu sinh 29/02, năm không nhuận sẽ hiển thị 28/02.
    if (Number.isNaN(parsed.getTime()) || parsed.getUTCMonth() + 1 !== Number(month)) {
      if (month === '02' && day === '29') eventDate = `${year}-02-28`;
      else continue;
    }

    if (eventDate < birthDate) continue;

    const lunarText = formatLunarDisplay(solarIsoToLunar(eventDate));
    found.push({
      person,
      eventDate,
      yearKey: year,
      isLiving: true,
      name,
      lunarDate: lunarText,
      note: `Tự động từ ngày sinh dương lịch của ${name}. Ngày sinh âm lịch năm này: ${lunarText}.`,
    });
  }
  return found;
};

// Giỗ đầu là một năm âm sau ngày mất: không có ngày giỗ trước hoặc đúng ngày mất. Chỉ biết năm mất (lưu 01-01) thì bỏ các năm trước đó.
const isBeforeFirstAnniversary = (person, deathDate, iso) => {
  if (!deathDate) return false;
  return person.death_date_precision === 'exact' ? iso <= deathDate : iso < deathDate;
};

// Ngày giỗ lặp theo ngày âm: lấy ngày âm gốc (ghi sẵn hoặc đổi từ ngày mất), mỗi năm âm đổi lại sang dương.
// Tháng thiếu và tháng nhuận xử lý ở lunarAnniversary.js.
const deathAnniversariesOf = (person, { fromYear, toYear }) => {
  const deathDate = toIsoDate(person.death_date);
  const recordedAnniversary = String(person.death_anniversary_lunar || '').match(/^(\d{1,2})-(\d{1,2})$/);
  const deathLunar = recordedAnniversary
    ? { day: Number(recordedAnniversary[2]), month: Number(recordedAnniversary[1]), leap: 0 }
    : person.death_date_precision === 'exact' ? solarIsoToLunar(deathDate) : null;
  if (!deathLunar) return [];

  const name = getPersonDisplayName(person);
  const originalText = recordedAnniversary
    ? `${pad2(deathLunar.day)}/${pad2(deathLunar.month)} âm lịch`
    : formatLunarDisplay(deathLunar);
  const found = [];
  for (let lunarYear = fromYear - 1; lunarYear <= toYear + 1; lunarYear += 1) {
    const anniversary = anniversaryInLunarYear(deathLunar, lunarYear, { toSolar: convertLunar2SolarDate, toLunar: solarIsoToLunar });
    if (!anniversary || isBeforeFirstAnniversary(person, deathDate, anniversary.iso)) continue;
    const shifted = [deathLunar.leap ? 'Mất vào tháng nhuận nên giỗ tính theo tháng thường.' : '', shiftNote(anniversary)].filter(Boolean).join(' ');
    const yearText = formatLunarDisplay(solarIsoToLunar(anniversary.iso));
    const source = recordedAnniversary
      ? `Tự động từ ngày giỗ âm lịch đã ghi của ${name} (${originalText}). Ngày giỗ năm này: ${yearText}.`
      : `Tự động từ ngày mất của ${name}. Ngày mất dương lịch: ${toDisplayDate(deathDate)}. Ngày mất âm lịch gốc: ${originalText}. Ngày giỗ âm lịch năm này: ${yearText}.`;
    found.push({
      person,
      eventDate: anniversary.iso,
      yearKey: lunarYear,
      isLiving: false,
      name,
      lunarDate: yearText,
      originalLunarDate: originalText,
      anniversaryLunarDate: yearText,
      note: shifted ? `${source} ${shifted}` : source,
    });
  }
  return found;
};

// personIds: chỉ tính cho những người này (nhắc lịch lặp); bỏ trống là cả dòng họ.
const buildYearlyPersonEvents = async ({ clanId, from, to, personIds = [] }) => {
  if (!clanId || !from || !to) return [];

  const fromDate = new Date(from);
  const toDate = new Date(to);
  if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) return [];
  const years = { fromYear: fromDate.getUTCFullYear(), toYear: toDate.getUTCFullYear() };

  await ensureGenealogySchema();
  await ensureArchivedMembersTable();
  const people = await repository.listAnniversaryPeople(clanId, personIds);

  const events = [];
  const seen = new Set();
  for (const person of people) {
    const occurrences = Number(person.is_living) === 1 ? birthdaysOf(person, years) : deathAnniversariesOf(person, years);
    for (const occurrence of occurrences) {
      const { eventDate, isLiving } = occurrence;
      if (!eventDate || eventDate < from || eventDate > to) continue;
      const key = `${isLiving ? 'birthday' : 'death'}-${person.id}-${eventDate}`;
      if (seen.has(key)) continue;
      seen.add(key);
      events.push(toCalendarEvent({ clanId, ...occurrence }));
    }
  }
  return events;
};

module.exports = { buildYearlyPersonEvents };
