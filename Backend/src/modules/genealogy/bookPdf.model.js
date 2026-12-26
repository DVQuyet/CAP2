// Sổ gia phả (PDF): phần dựng nội dung thuần, không đụng DB/pdfkit để kiểm thử.
// Cùng quy tắc trình bày với Frontend/src/features/genealogy-book/bookModel.js (gom đời, ghép vợ/chồng, cha mẹ, con).
// Dữ liệu đầu vào phải là dữ liệu ĐÃ lọc theo quyền xem của người gọi (xem bookPdf.controller.js).
const { vietnamToday } = require('../../shared/utils/vietnamDate');
const MAX_GENERATION = 999;
const collator = new Intl.Collator('vi');

const LABELS = {
    vi: {
        title: 'SỔ GIA PHẢ', defaultClan: 'Dòng họ', generatedOn: 'Ngày xuất: {date}', toc: 'Mục lục', page: 'Trang {n}',
        generation: 'Đời {n}', born: 'Sinh', died: 'Mất', unknown: 'chưa rõ', living: 'còn sống', deceasedNoDate: 'đã mất',
        anniversary: 'Giỗ (âm lịch)', spouses: 'Vợ/chồng', parents: 'Cha mẹ', children: 'Con',
        male: 'Nam', female: 'Nữ', other: 'Không rõ',
        peopleCount: 'Số người', generationCount: 'Số đời', livingCount: 'Còn sống', deceasedCount: 'Đã mất',
        empty: 'Không có người nào khớp bộ lọc.',
    },
    en: {
        title: 'FAMILY GENEALOGY BOOK', defaultClan: 'Family', generatedOn: 'Exported on: {date}', toc: 'Contents', page: 'Page {n}',
        generation: 'Generation {n}', born: 'Born', died: 'Died', unknown: 'unknown', living: 'living', deceasedNoDate: 'deceased',
        anniversary: 'Death anniversary (lunar)', spouses: 'Spouse(s)', parents: 'Parents', children: 'Children',
        male: 'Male', female: 'Female', other: 'Unknown',
        peopleCount: 'People', generationCount: 'Generations', livingCount: 'Living', deceasedCount: 'Deceased',
        empty: 'No one matches the filters.',
    },
};

const pickLabels = (lang) => LABELS[lang === 'en' ? 'en' : 'vi'];
const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (_, key) => String(vars[key] ?? ''));
const toNum = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
};
const pad = (n) => String(n).padStart(2, '0');

const toIsoDate = (value) => {
    if (!value) return '';
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? '' : `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
    }
    return String(value).slice(0, 10);
};

// Ngày theo độ chính xác: year -> năm; approximate -> ~năm; month -> MM/YYYY; unknown/không có -> ''.
const formatPartialDate = (value, precision = 'exact') => {
    const iso = toIsoDate(value);
    if (!iso || precision === 'unknown') return '';
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    if (precision === 'year') return m[1];
    if (precision === 'approximate') return `~${m[1]}`;
    if (precision === 'month') return `${m[2]}/${m[1]}`;
    return `${m[3]}/${m[2]}/${m[1]}`;
};

// "MM-DD" (giỗ âm lịch) -> "DD/MM".
const formatAnniversary = (value) => {
    const m = String(value || '').match(/^(\d{1,2})-(\d{1,2})$/);
    return m ? `${pad(Number(m[2]))}/${pad(Number(m[1]))}` : '';
};

const personName = (p) => p.display_name || [p.surname, p.middle_name, p.first_name].filter(Boolean).join(' ').trim() || '';
const genderKey = (g) => {
    if (g === 'male' || Number(g) === 1) return 'male';
    if (g === 'female' || Number(g) === 2) return 'female';
    return 'other';
};
// Cùng quy tắc với Frontend/src/shared/utils/livingStatus.js: có ngày mất là đã mất, kể cả khi is_living còn ghi 1;
// không có ngày mất thì theo is_living; is_living bỏ trống là chưa rõ.
const livingStatus = (p) => {
    if (p.death_date) return 'deceased';
    if (p.is_living === null || p.is_living === undefined || p.is_living === '') return 'unknown';
    return Number(p.is_living) === 0 ? 'deceased' : 'living';
};

const addTo = (map, key, value) => {
    if (!map.has(key)) map.set(key, new Set());
    map.get(key).add(value);
};

const buildRelations = (families, children) => {
    const spouses = new Map();
    const parentsOf = new Map();
    const childrenOf = new Map();
    const familyById = new Map();
    families.forEach((f) => {
        const father = toNum(f.father_id);
        const mother = toNum(f.mother_id);
        familyById.set(toNum(f.id), { father, mother });
        if (father && mother) { addTo(spouses, father, mother); addTo(spouses, mother, father); }
    });
    children.forEach((row) => {
        const fam = familyById.get(toNum(row.family_id));
        const child = toNum(row.person_id);
        if (!fam || !child) return;
        [fam.father, fam.mother].forEach((parent) => {
            if (!parent) return;
            addTo(parentsOf, child, parent);
            addTo(childrenOf, parent, child);
        });
    });
    return { spouses, parentsOf, childrenOf };
};

// Gốc + hậu duệ + vợ/chồng của họ.
const branchIds = (rootId, relations) => {
    const out = new Set();
    const stack = [toNum(rootId)];
    while (stack.length) {
        const id = stack.pop();
        if (!id || out.has(id)) continue;
        out.add(id);
        (relations.childrenOf.get(id) || []).forEach((c) => stack.push(c));
    }
    [...out].forEach((id) => (relations.spouses.get(id) || []).forEach((s) => out.add(s)));
    return out;
};

const parseInt1 = (raw, name, max) => {
    if (raw === undefined || raw === null || raw === '') return { value: null };
    const text = String(raw);
    if (!/^\d{1,12}$/.test(text) || Number(text) < 1 || Number(text) > max) return { error: `${name} không hợp lệ` };
    return { value: Number(text) };
};

// Bộ lọc từ query string; trả { filters } hoặc { error }.
const parseBookFilters = (query = {}) => {
    const from = parseInt1(query.generation_from, 'generation_from', MAX_GENERATION);
    const to = parseInt1(query.generation_to, 'generation_to', MAX_GENERATION);
    const root = parseInt1(query.root_id, 'root_id', Number.MAX_SAFE_INTEGER);
    const bad = from.error || to.error || root.error;
    if (bad) return { error: bad };
    if (from.value && to.value && from.value > to.value) return { error: 'generation_from phải nhỏ hơn hoặc bằng generation_to' };
    const living = String(query.living_only ?? '').toLowerCase();
    return {
        filters: {
            generationFrom: from.value,
            generationTo: to.value,
            rootId: root.value,
            livingOnly: living === '1' || living === 'true',
            lang: query.lang === 'en' ? 'en' : 'vi',
        },
    };
};

const buildBookModel = ({ clanName, people = [], families = [], children = [] } = {}, filters = {}, now = new Date()) => {
    const labels = pickLabels(filters.lang);
    const list = people.filter((p) => p && p.id != null);
    const relations = buildRelations(families, children);
    const nameById = new Map(list.map((p) => [Number(p.id), personName(p)]));
    const names = (set) => [...(set || [])].map((id) => nameById.get(id)).filter(Boolean);
    const allowed = filters.rootId ? branchIds(filters.rootId, relations) : null;

    const entries = list
        .filter((p) => !allowed || allowed.has(Number(p.id)))
        .map((p) => {
            const id = Number(p.id);
            const status = livingStatus(p);
            return {
                id,
                name: personName(p) || `#${id}`,
                gender: genderKey(p.gender),
                generation: toNum(p.generation) || 1,
                status,
                birth: formatPartialDate(p.birth_date, p.birth_date_precision || 'exact'),
                death: status === 'living' ? '' : formatPartialDate(p.death_date, p.death_date_precision || 'exact'),
                anniversary: formatAnniversary(p.death_anniversary_lunar),
                spouses: names(relations.spouses.get(id)),
                parents: names(relations.parentsOf.get(id)),
                children: names(relations.childrenOf.get(id)),
            };
        })
        .filter((e) => (!filters.generationFrom || e.generation >= filters.generationFrom)
            && (!filters.generationTo || e.generation <= filters.generationTo)
            && (!filters.livingOnly || e.status === 'living'));

    const groups = new Map();
    entries.forEach((e) => {
        if (!groups.has(e.generation)) groups.set(e.generation, []);
        groups.get(e.generation).push(e);
    });
    const generations = [...groups.keys()].sort((a, b) => a - b).map((generation) => ({
        generation,
        people: groups.get(generation).sort((a, b) => collator.compare(a.name, b.name) || a.id - b.id),
    }));

    return {
        labels,
        clanName: clanName || labels.defaultClan,
        generatedOn: vietnamToday(now).split('-').reverse().join('/'),
        generations,
        stats: {
            people: entries.length,
            generations: generations.length,
            living: entries.filter((e) => e.status === 'living').length,
            deceased: entries.filter((e) => e.status === 'deceased').length,
        },
    };
};

// Các dòng chữ của một người: [{ text, bold? }]. Dòng đầu là tên.
const personLines = (person, labels) => {
    const died = person.status === 'living'
        ? labels.living
        : person.death || (person.status === 'deceased' ? labels.deceasedNoDate : labels.unknown);
    const lines = [
        { text: `${person.name}  (${labels[person.gender]})`, bold: true },
        { text: `${labels.born}: ${person.birth || labels.unknown}     ${labels.died}: ${died}` },
    ];
    if (person.anniversary) lines.push({ text: `${labels.anniversary}: ${person.anniversary}` });
    if (person.spouses.length) lines.push({ text: `${labels.spouses}: ${person.spouses.join(', ')}` });
    if (person.parents.length) lines.push({ text: `${labels.parents}: ${person.parents.join(', ')}` });
    if (person.children.length) lines.push({ text: `${labels.children}: ${person.children.join(', ')}` });
    return lines;
};

// Mọi chữ sẽ in ra (để kiểm font có đủ glyph).
const collectBookText = (model) => {
    const parts = [model.clanName, ...Object.values(model.labels).filter((v) => typeof v === 'string')];
    model.generations.forEach((g) => g.people.forEach((p) => personLines(p, model.labels).forEach((l) => parts.push(l.text))));
    return parts.join('');
};

module.exports = {
    LABELS, pickLabels, fill, formatPartialDate, formatAnniversary, parseBookFilters, buildBookModel, personLines, collectBookText, branchIds,
};
