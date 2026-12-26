// Số liệu gộp của "Thống kê dòng họ". Hàm thuần: nhận danh sách người ĐÃ lọc theo quyền người xem, chỉ trả con số
// (và tên tỉnh trong phần quê quán), không trả tên người hay thông tin liên hệ.
const { LIVING_AGE_LIMIT_YEARS, lifeStatus, personBirth, personDeath } = require('./core/dates');
const { solarIsoToLunar } = require('../calendar/lunarConversion');

const AGE_GROUP_YEARS = 10;
const OLDEST_GROUP = 9; // nhóm cuối là "90 tuổi trở lên"
const NO_PLACE = /\d/; // phần cuối có chữ số (số nhà, quận 5, số điện thoại...) không phải tên tỉnh

const genderKey = (person) => ({ 1: 'male', 2: 'female' }[Number(person.gender)] || 'unknown_gender');
const newGenderCount = () => ({ male: 0, female: 0, unknown_gender: 0 });
const countBy = (items, test) => items.reduce((sum, item) => sum + (test(item) ? 1 : 0), 0);

// Tuổi tính theo mức chính xác của ngày: đủ ngày thì trừ một khi chưa tới sinh nhật, còn lại lấy hiệu hai năm.
const yearsBetween = (from, to) => {
    const years = to.year - from.year;
    if (from.precision !== 'exact' || to.precision !== 'exact') return years;
    return to.month < from.month || (to.month === from.month && to.day < from.day) ? years - 1 : years;
};

const summarize = (people) => ({
    total: people.length,
    generations: new Set(people.map(({ person }) => person.generation).filter((value) => Number(value) > 0).map(Number)).size,
    living: countBy(people, ({ status }) => status === 'living'),
    deceased: countBy(people, ({ status }) => status === 'deceased'),
    unknown_status: countBy(people, ({ status }) => status === 'unknown'),
    male: countBy(people, ({ gender }) => gender === 'male'),
    female: countBy(people, ({ gender }) => gender === 'female'),
    unknown_gender: countBy(people, ({ gender }) => gender === 'unknown_gender'),
    branches: new Set(people.map(({ person }) => String(person.branch || '').trim()).filter(Boolean)).size,
});

// Mỗi đời một dòng, tăng dần; người chưa ghi số đời gom ở dòng cuối (generation = null).
const byGeneration = (people) => {
    const rows = new Map();
    for (const { person, status, gender } of people) {
        const generation = Number(person.generation) > 0 ? Number(person.generation) : null;
        if (!rows.has(generation)) rows.set(generation, { generation, total: 0, ...newGenderCount(), living: 0 });
        const row = rows.get(generation);
        row.total += 1;
        row[gender] += 1;
        if (status === 'living') row.living += 1;
    }
    return [...rows.values()].sort((a, b) => (a.generation ?? Infinity) - (b.generation ?? Infinity));
};

const agePyramid = (people, today) => {
    const groups = Array.from({ length: OLDEST_GROUP + 1 }, (_, index) => ({
        from: index * AGE_GROUP_YEARS,
        to: index === OLDEST_GROUP ? null : (index + 1) * AGE_GROUP_YEARS - 1,
        ...newGenderCount(),
    }));
    const living = people.filter(({ status }) => status === 'living');
    let unknownAge = 0;
    for (const { gender, birth } of living) {
        const age = birth ? yearsBetween(birth, today) : -1;
        if (age < 0) unknownAge += 1;
        else groups[Math.min(OLDEST_GROUP, Math.floor(age / AGE_GROUP_YEARS))][gender] += 1;
    }
    return { groups, living: living.length, unknown_age: unknownAge };
};

// Chỉ tính người đã mất biết chắc cả năm sinh lẫn năm mất; năm ước lượng hoặc tuổi vô lý thì bỏ.
const lifespan = (people) => {
    const deceased = people.filter(({ status }) => status === 'deceased');
    const ages = deceased
        .filter(({ birth, death }) => birth && death && !birth.uncertain && !death.uncertain)
        .map(({ birth, death }) => yearsBetween(birth, death))
        .filter((age) => age >= 0 && age <= LIVING_AGE_LIMIT_YEARS);
    const average = ages.length ? Math.round((ages.reduce((sum, age) => sum + age, 0) / ages.length) * 10) / 10 : null;
    return { average, counted: ages.length, deceased: deceased.length };
};

// "xã A, huyện B, Quảng Nam, Việt Nam" -> "Quảng Nam". Không nhận ra tỉnh ở đây: danh mục tỉnh nằm ở giao diện.
const hometownPlace = (value) => {
    const parts = String(value || '').normalize('NFC').split(',').map((part) => part.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (parts.length > 1 && parts[parts.length - 1].toLowerCase() === 'việt nam') parts.pop();
    return parts.length ? parts[parts.length - 1] : '';
};

const hometowns = (people) => {
    const places = new Map();
    let missing = 0;
    let unrecognized = 0;
    for (const { person } of people) {
        const name = hometownPlace(person.hometown);
        if (!name) { missing += 1; continue; }
        if (NO_PLACE.test(name)) { unrecognized += 1; continue; }
        const key = name.toLowerCase();
        if (!places.has(key)) places.set(key, { name, count: 0 });
        places.get(key).count += 1;
    }
    const sorted = [...places.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'vi'));
    return { places: sorted, unrecognized, missing };
};

const completeness = (people) => {
    const deceased = people.filter(({ status }) => status === 'deceased');
    const hasPhoto = ({ person }) => Boolean(person.avatar_media_id || String(person.avatar_url || '').trim());
    return {
        birth_date: { have: countBy(people, ({ birth }) => birth), total: people.length },
        photo: { have: countBy(people, hasPhoto), total: people.length },
        hometown: { have: countBy(people, ({ person }) => hometownPlace(person.hometown)), total: people.length },
        death_date: { have: countBy(deceased, ({ person, death }) => death || person.death_anniversary_lunar), total: deceased.length },
    };
};

// Tháng giỗ theo âm lịch: ưu tiên ngày giỗ đã ghi, không có thì đổi từ ngày mất dương lịch đủ ngày tháng (như trang Lịch).
const lunarDeathMonth = ({ person, death }) => {
    const recorded = Number(String(person.death_anniversary_lunar || '').split('-')[0]);
    if (recorded >= 1 && recorded <= 12) return recorded;
    if (death?.precision !== 'exact') return null;
    const pad = (value, size) => String(value).padStart(size, '0');
    return solarIsoToLunar(`${pad(death.year, 4)}-${pad(death.month, 2)}-${pad(death.day, 2)}`)?.month || null;
};

const months = (people) => {
    const birth = Array(12).fill(0);
    const death = Array(12).fill(0);
    for (const entry of people) {
        if (entry.status === 'living') {
            const known = ['exact', 'month'].includes(entry.birth?.precision);
            if (known) birth[entry.birth.month - 1] += 1;
            continue;
        }
        const month = lunarDeathMonth(entry);
        if (month) death[month - 1] += 1;
    }
    return { birth_solar: birth, death_lunar: death };
};

// today: 'YYYY-MM-DD' theo giờ Việt Nam.
const buildClanStats = (rows, today) => {
    const [year, month, day] = today.split('-').map(Number);
    const now = new Date(Date.UTC(year, month - 1, day));
    const people = rows.map((person) => ({
        person, status: lifeStatus(person, now), gender: genderKey(person), birth: personBirth(person), death: personDeath(person),
    }));
    return {
        summary: summarize(people),
        generations: byGeneration(people),
        age_pyramid: agePyramid(people, { year, month, day, precision: 'exact' }),
        lifespan: lifespan(people),
        hometowns: hometowns(people),
        completeness: completeness(people),
        months: months(people),
    };
};

module.exports = { buildClanStats, hometownPlace };
