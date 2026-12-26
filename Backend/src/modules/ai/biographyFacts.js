// Dựng "dữ kiện" để AI soạn tiểu sử / lời tưởng niệm từ chính dữ liệu trên cây gia phả.
// Nguyên tắc: chỉ lấy thứ công khai trong dòng họ; KHÔNG lấy số điện thoại, email, địa chỉ, zalo, facebook, ghi chú nội bộ;
// quan hệ đặt chế độ "chỉ quản lý xem" (families.visibility = 'managers') bị ẩn với người xem không phải admin/manager.
const repository = require('./ai.repository');
const { canSeeSensitiveRelations } = require('../genealogy/treeVisibility');
const { parseLunarMonthDay } = require('../calendar/lunarAnniversary');

const MAX_BIO_CHARS = 600;

const pad2 = (value) => String(value).padStart(2, '0');

// Ngày dạng dd/mm/yyyy (hoặc mm/yyyy, yyyy) tùy độ chính xác đã ghi trong hồ sơ: không in ngày tháng mà hồ sơ chỉ biết năm.
function formatDateByPrecision(iso, precision) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!match) return null;
    const [, year, month, day] = match;
    const level = String(precision || 'exact');
    if (level === 'unknown') return null;
    if (level === 'year' || level === 'approximate') return year;
    if (level === 'month') return `${month}/${year}`;
    return `${day}/${month}/${year}`;
}

const yearOf = (iso) => (/^(\d{4})/.exec(String(iso || '')) || [])[1] || null;

function cleanText(value, max) {
    const text = String(value || '').replace(/\s+/g, ' ').trim();
    return text ? text.slice(0, max) : null;
}

// viewer: người xem (cần role_id để quyết định có thấy quan hệ nhạy cảm không).
async function buildBiographyFacts(personId, viewer) {
    const person = await repository.findBiographyPerson(personId);
    if (!person) return null;

    const { parentRows, unionRows } = await repository.loadFamilies(personId, person.clan_id);

    const seeAll = canSeeSensitiveRelations(viewer);
    const visibleUnions = unionRows.filter((family) => seeAll || String(family.visibility || 'public') !== 'managers');
    const visibleUnionIds = visibleUnions.map((family) => Number(family.id));

    const childRows = visibleUnionIds.length ? await repository.loadChildren(visibleUnionIds) : [];

    const names = await repository.loadNames([
        ...parentRows.flatMap((row) => [row.father_id, row.mother_id]),
        ...visibleUnions.flatMap((row) => [row.father_id, row.mother_id]),
        ...childRows.map((row) => row.person_id),
    ]);

    const parents = [];
    for (const row of parentRows) {
        if (!seeAll && String(row.visibility || 'public') === 'managers') continue;
        if (row.father_id && names.get(Number(row.father_id))) parents.push({ relation: 'father', name: names.get(Number(row.father_id)) });
        if (row.mother_id && names.get(Number(row.mother_id))) parents.push({ relation: 'mother', name: names.get(Number(row.mother_id)) });
    }

    const spouses = [];
    for (const family of visibleUnions) {
        const otherId = Number(family.father_id) === Number(personId) ? family.mother_id : family.father_id;
        const name = otherId ? names.get(Number(otherId)) : null;
        if (name && !spouses.some((item) => item.name === name)) spouses.push({ name });
    }

    const children = childRows
        .map((row) => ({ name: names.get(Number(row.person_id)), birth_year: yearOf(row.birth_iso) }))
        .filter((child) => child.name);

    const { memoryRows, eventRows } = await repository.loadMemoriesAndEvents(personId, person.clan_id);

    const lunar = parseLunarMonthDay(person.death_anniversary_lunar);
    const anniversary = lunar ? `${lunar.day}/${lunar.month}` : null;

    return {
        person: {
            name: String(person.display_name || '').trim(),
            gender: Number(person.gender) === 2 ? 'female' : Number(person.gender) === 1 ? 'male' : 'unknown',
            generation: Number(person.generation) || null,
            branch: person.branch ? String(person.branch) : null,
            clan: cleanText(person.clan_name, 120),
            is_living: Number(person.is_living) !== 0 && !person.death_iso,
            birth: formatDateByPrecision(person.birth_iso, person.birth_date_precision),
            death: formatDateByPrecision(person.death_iso, person.death_date_precision),
            death_anniversary_lunar: anniversary,
            hometown: cleanText(person.hometown, 150),
            existing_bio: cleanText(person.bio, MAX_BIO_CHARS),
        },
        parents,
        spouses,
        children,
        memories: memoryRows.map((row) => ({ title: cleanText(row.title, 120), snippet: cleanText(row.content, 200) })).filter((row) => row.title || row.snippet),
        events: eventRows.map((row) => ({ title: cleanText(row.title, 120), date: row.date_text })).filter((row) => row.title),
    };
}

module.exports = { buildBiographyFacts, formatDateByPrecision };
