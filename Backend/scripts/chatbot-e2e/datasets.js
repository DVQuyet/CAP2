// Dữ liệu mẫu của bộ đo trợ lý (chatbot-e2e-check.js): dòng họ Đinh, danh sách mọi dòng họ, kỷ niệm, sự kiện và lịch.
// Phải nạp sau khi chatbot-e2e-check.js cố định "hôm nay" vì ngày sự kiện tính từ hôm nay.
const CLAN_ID = 13;
const ACCOUNT_ID = 9;
const ME = 101;
const M = 1;
const F = 2;

const person = (id, displayName, gender, generation, extra = {}) => {
    const parts = displayName.split(' ');
    return {
        id,
        clan_id: CLAN_ID,
        display_name: displayName,
        surname: parts[0],
        middle_name: parts.slice(1, -1).join(' '),
        first_name: parts[parts.length - 1],
        gender,
        generation,
        branch: null,
        is_living: 1,
        birth_date: null,
        death_date: null,
        birth_date_precision: 'exact',
        death_date_precision: 'exact',
        death_anniversary_lunar: null,
        hometown: 'Yên Lạc, Hà Tĩnh',
        address: null,
        bio: null,
        note: null,
        phone: null,
        email: null,
        display_order: id,
        tree_x: 0,
        tree_y: 0,
        ...extra,
    };
};

const people = [
    person(1, 'Đinh Công Thành', M, 1, { is_living: 0, birth_date: '1880-01-01', birth_date_precision: 'year', death_date: '1950-01-01', death_date_precision: 'year', death_anniversary_lunar: '03-10', bio: 'Cụ tổ, người lập làng Yên Lạc.' }),
    person(2, 'Nguyễn Thị Lựu', F, 1, { is_living: 0, death_anniversary_lunar: '07-15' }),
    person(3, 'Đinh Văn Hòa', M, 2, { is_living: 0, birth_date: '1930-04-02', death_date: '1999-11-20' }),
    person(4, 'Đinh Thị Mai', F, 2, { birth_date: '1935-05-12' }),
    person(5, 'Đinh Văn Bình', M, 2, { birth_date: '1940-10-25', phone: '0912345678' }),
    person(6, 'Trần Thị Lan', F, 2, { is_living: 0 }),
    person(7, 'Lê Thị Cúc', F, 2, { is_living: 0 }),
    person(8, 'Phạm Văn Đức', M, 2, { birth_date: '1933-02-02' }),
    person(9, 'Hoàng Thị Nga', F, 2, { birth_date: '1945-06-06' }),
    person(10, 'Đinh Văn Hùng', M, 3, { birth_date: '1960-10-20' }),
    person(11, 'Đinh Thị Hạnh', F, 3, { birth_date: '1962-01-15' }),
    person(12, 'Đinh Văn Hùng', M, 3, { birth_date: '1965-08-08' }),
    person(13, 'Phạm Minh Tuấn', M, 3, { birth_date: '1963-03-03' }),
    person(14, 'Đinh Văn Lâm', M, 3, { birth_date: '1970-07-07' }),
    person(15, 'Vũ Thị Thu', F, 3, { birth_date: '1968-09-09' }),
    person(17, 'Đinh Văn Phúc', M, 3, { birth_date: '1975-12-12' }),
    person(20, 'Ngô Thị Hoa', F, 3, { birth_date: '1972-02-14' }),
    person(101, 'Đinh Văn Quyết', M, 4, { birth_date: '1995-03-08' }),
    person(18, 'Đinh Thị Linh', F, 4, { birth_date: '1998-04-04' }),
    person(21, 'Đinh Văn Nam', M, 4, { birth_date: '2000-05-05' }),
    person(23, 'Bùi Thị Mai', F, 4, { birth_date: '2001-06-01' }),
    person(22, 'Đinh Văn An', M, 5, { birth_date: '2024-01-01' }),
];

const family = (id, fatherId, motherId, extra = {}) => ({
    id,
    clan_id: CLAN_ID,
    father_id: fatherId,
    mother_id: motherId,
    marriage_date: null,
    relationship_status: 'active',
    union_type: 'marriage',
    wife_rank: null,
    husband_rank: null,
    visibility: 'public',
    ended_at: null,
    ...extra,
});
const families = [
    family(1, 1, 2),
    family(2, 3, 6, { wife_rank: 1 }),
    family(3, 3, 7, { union_type: 'concubine', wife_rank: 2 }),
    family(4, 8, 4),
    family(5, 5, 9),
    family(6, 10, 15),
    family(7, 14, 20),
    family(8, 21, 23),
];
let nextChildId = 1;
const child = (familyId, personId, sortOrder, childType = 'biological') => ({
    id: nextChildId++,
    family_id: familyId,
    person_id: personId,
    sort_order: sortOrder,
    child_type: childType,
    is_primary_lineage: 1,
});
const children = [
    child(1, 3, 1), child(1, 4, 2), child(1, 5, 3),
    child(2, 10, 1), child(2, 11, 2),
    child(3, 12, 3),
    child(4, 13, 1),
    child(5, 14, 1), child(5, 17, 2, 'adopted'),
    child(6, 101, 1), child(6, 18, 2),
    child(7, 21, 1),
    child(8, 22, 1),
];
const clan = {
    id: CLAN_ID,
    clan_name: 'Họ Đinh làng Yên Lạc',
    history: 'Họ Đinh làng Yên Lạc do cụ Đinh Công Thành lập nghiệp từ cuối thế kỷ 19, gốc từ Nghệ An chuyển ra Hà Tĩnh.',
    hall_address: 'Nhà thờ họ ở thôn Yên Lạc, xã Thạch Lạc, Hà Tĩnh',
    genealogy_policy: null,
};
// Các dòng họ mẫu khác nằm ở scripts/chatbot-e2e/: họ Lê (thứ bậc sinh), họ Trần (từ và tên chỉ khác nhau ở dấu).
const datasetHelpers = { person, family, child, clan, M, F };
const DATASETS = {
    dinh: { clanId: CLAN_ID, me: ME, people, families, children, clan },
    le: require('./datasetLe')(datasetHelpers),
    accent: require('./datasetAccent')(datasetHelpers),
}; Object.assign(DATASETS, require('./regionVariants')(DATASETS, datasetHelpers));

const memories = [
    { title: 'Tết đoàn viên 2020', content: 'Cả họ về nhà thờ dâng hương, ông Bình kể chuyện cụ tổ.', created_at: '2020-01-26' },
    { title: 'Trùng tu nhà thờ họ', content: 'Năm 2018 con cháu góp công trùng tu nhà thờ.', created_at: '2018-08-01' },
];
const isoDay = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const today = new Date();
const daysFromToday = (n) => isoDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() + n));
const events = [
    { id: 1, clan_id: CLAN_ID, title: 'Họp họ cuối năm', event_date: daysFromToday(60), start_date: daysFromToday(60), end_date: daysFromToday(60), description: 'Tổng kết năm' },
    { id: 2, clan_id: CLAN_ID, title: 'Giỗ tổ', event_date: daysFromToday(20), start_date: daysFromToday(20), end_date: daysFromToday(22), description: '' },
];
const calendarEvents = [
    { id: 1, clan_id: CLAN_ID, creator_account_id: ACCOUNT_ID, title: 'Đi tảo mộ', event_date: daysFromToday(5), event_time: '08:00', visibility: 'personal' },
    { id: 2, clan_id: CLAN_ID, creator_account_id: 77, title: 'Lễ mừng thọ ông Bình', event_date: daysFromToday(10), event_time: '', visibility: 'global' },
    { id: 3, clan_id: CLAN_ID, creator_account_id: 77, title: 'Việc riêng của người khác', event_date: daysFromToday(3), event_time: '', visibility: 'personal' },
];

// Lịch dùng cho câu sửa/xóa qua chat (không lẫn vào calendarEvents để không đổi câu trả lời các nhóm khác).
// Ngày cố định quanh "hôm nay" 15/10/2026 (thứ năm): 18/10/2026 là chủ nhật.
const editableEvents = [
    ...calendarEvents,
    { id: 11, clan_id: CLAN_ID, creator_account_id: ACCOUNT_ID, title: 'Họp họ chi', event_date: '2026-10-18', event_time: '08:00', visibility: 'personal', type: 'family', person_id: null, repeat_yearly: 0 },
    { id: 12, clan_id: CLAN_ID, creator_account_id: ACCOUNT_ID, title: 'Giỗ Đinh Văn Hòa', event_date: '2026-11-21', event_time: '', visibility: 'personal', type: 'death_anniversary', person_id: 3, repeat_yearly: 1 },
    { id: 13, clan_id: CLAN_ID, creator_account_id: 77, title: 'Sinh nhật Đinh Văn Bình', event_date: '2026-10-25', event_time: '', visibility: 'global', type: 'birthday', person_id: 5, repeat_yearly: 1 },
];

module.exports = { ACCOUNT_ID, M, F, DATASETS, memories, events, calendarEvents, editableEvents };
