// Đọc GEDCOM 5.5.1 UTF-8. Xref chỉ có hiệu lực trong tệp đang đọc.
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_PEOPLE = 5000;
const months = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');

class GedcomError extends Error {
    constructor(code, message, line = null, status = 400) {
        super(message);
        this.problem = { code, message, line };
        this.status = status;
    }
}

function decode(buffer) {
    if (buffer.length > MAX_BYTES) throw new GedcomError('FILE_LIMIT', 'Tệp vượt giới hạn 5 MiB.', null, 413);
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    } catch {
        const { isUtf8 } = require('node:buffer');
        let start = 0;
        let line = 1;
        for (let i = 0; i <= buffer.length; i++) {
            if (i < buffer.length && buffer[i] !== 10 && buffer[i] !== 13) continue;
            if (!isUtf8(buffer.subarray(start, i))) break;
            if (buffer[i] === 13 && buffer[i + 1] === 10) i++;
            start = i + 1;
            line++;
        }
        throw new GedcomError('ENCODING', 'Tệp phải dùng UTF-8 hợp lệ.', line);
    }
}

// Mỗi lần chỉ dựng cây con của một bản ghi; ghi nhớ vị trí trước khi nối CONT/CONC.
function* records(text) {
    const stack = [];
    let seenHead = false;
    let ended = false;
    let line = 0;
    for (const match of text.matchAll(/([^\r\n]*)(?:\r\n|\r|\n|$)/g)) {
        const raw = match[1];
        if (!match[0]) break;
        line++;
        if (!raw.trim()) continue;
        const m = /^(\d{1,2}) (?:(@[^@\s]+@) )?([A-Z0-9_]+)(?: (.*))?$/u.exec(raw);
        if (ended) throw new GedcomError('SYNTAX', 'Không được thêm dữ liệu sau dòng 0 TRLR.', line);
        if (!m) throw new GedcomError('SYNTAX', 'Dòng GEDCOM không hợp lệ.', line);
        const [, depth, ref, tag, value = ''] = m;
        const level = Number(depth);
        if (!seenHead && (level || tag !== 'HEAD')) {
            throw new GedcomError('STRUCTURE', 'Tệp phải bắt đầu bằng dòng 0 HEAD.', line);
        }
        if (seenHead && tag === 'HEAD') throw new GedcomError('STRUCTURE', '0 HEAD chỉ được xuất hiện một lần.', line);
        if (['HEAD', 'TRLR'].includes(tag) && (level || ref || value.trim())) {
            throw new GedcomError('STRUCTURE', `Dòng này phải có dạng 0 ${tag}.`, line);
        }
        if (level > stack.length) {
            throw new GedcomError('STRUCTURE', `Không thể nhảy đến cấp ${level}. Dòng này chỉ được lên tối đa cấp ${stack.length}.`, line);
        }
        if (level && (ref || tag === 'INDI' || tag === 'FAM')) {
            throw new GedcomError('STRUCTURE', `Đặt bản ghi ${tag} và mã tham chiếu ở cấp 0.`, line);
        }
        const root = stack[0];
        if (level === 1 && tag === 'DATE' && ['INDI', 'FAM'].includes(root.tag)) {
            const events = root.tag === 'INDI' ? '1 BIRT hoặc 1 DEAT' : '1 MARR';
            throw new GedcomError('STRUCTURE', `Đặt 2 DATE dưới ${events} trong ${root.ref}.`, line);
        }
        if (tag === 'CHIL' && (!level || (root.tag === 'FAM' && level !== 1) || root.tag === 'INDI')) {
            const family = root.tag === 'FAM' ? ' ' + root.ref : '';
            throw new GedcomError('STRUCTURE', `Đặt 1 CHIL trực tiếp dưới bản ghi FAM${family}.`, line);
        }
        if (!level && stack.length) yield stack[0];
        seenHead = true;
        ended = tag === 'TRLR';
        stack.length = level;
        const node = { tag, ref, value, line, children: [] };
        const parent = stack[level - 1];
        if (tag === 'CONT' || tag === 'CONC') {
            if (!parent) throw new GedcomError('CONTINUATION', 'Thiếu trường để nối văn bản.', line);
            parent.value += (tag === 'CONT' ? '\n' : '') + value;
        } else if (parent) parent.children.push(node);
        stack.push(node);
    }
    if (!seenHead) throw new GedcomError('STRUCTURE', 'Tệp trống. Cần bắt đầu bằng dòng 0 HEAD.', 1);
    if (!ended) throw new GedcomError('TRAILER', 'Tệp thiếu dòng kết thúc 0 TRLR.', line);
    yield stack[0];
}

const first = (node, tag) => node?.children.find((item) => item.tag === tag);
const valueOf = (node) => (node?.value || '').replace(/@@/g, '@').normalize('NFC').trim();

function dateFields(event, prefix, warn) {
    const [node, duplicate] = event?.children.filter(item => item.tag === 'DATE') || [];
    if (duplicate) {
        throw new GedcomError('STRUCTURE',
            `${event.tag} chỉ được có một DATE. Kiểm tra ngày ở dòng ${node.line} và bỏ dòng thừa.`, duplicate.line);
    }
    const raw = valueOf(node);
    let date = null;
    let precision = 'unknown';
    const m = /^(?:(ABT) )?(?:(?:(\d{1,2}) )?([A-Z]{3}) )?([1-9]\d{3})$/.exec(raw.toUpperCase().replace(/[ \t]+/g, ' '));
    if (m) {
        const [, approx, rawDay, rawMonth, year] = m;
        const month = rawMonth ? months.indexOf(rawMonth) + 1 : 1;
        const day = rawDay ? Number(rawDay) : 1;
        if (month && day && day <= new Date(Date.UTC(+year, month, 0)).getUTCDate()) {
            date = [year, approx ? '01' : String(month).padStart(2, '0'), approx ? '01' : String(day).padStart(2, '0')].join('-');
            precision = approx ? 'approximate' : rawDay ? 'exact' : rawMonth ? 'month' : 'year';
        }
    }
    if (node && (!date || precision === 'approximate')) {
        const field = { birth: 'ngày sinh', death: 'ngày mất', marriage: 'ngày kết hôn' }[prefix];
        if (date) warn(node.line, 'APPROXIMATE_DATE', `Chỉ lưu năm ước tính cho ${field}: ${raw}`);
        else warn(node.line, 'UNREPRESENTABLE_DATE', `Không thể lưu ${field}: ${raw || '(trống)'}`);
    }
    return { [prefix + '_date']: date, [prefix + '_date_precision']: precision };
}

function readName(record, warn) {
    const names = record.children.filter((n) => n.tag === 'NAME');
    const primary = names.find((n) => valueOf(n) || valueOf(first(n, 'SURN')) || valueOf(first(n, 'GIVN')));
    const raw = valueOf(primary);
    const parts = /^([^/]*)\/([^/]*)\/$/.exec(raw);
    const surname = valueOf(first(primary, 'SURN')) || parts?.[2].trim() || null;
    const given = valueOf(first(primary, 'GIVN')) || parts?.[1].trim() || '';
    const display = [surname, given].filter(Boolean).join(' ') || raw;
    const words = given.split(/\s+/);
    const firstName = words.pop() || null;
    const middle = words.join(' ') || null;
    const line = primary?.line || record.line;
    if (!display) warn(line, 'MISSING_NAME', 'Thiếu tên ở bản ghi ' + record.ref);
    else if (!surname && !given) warn(line, 'FREE_NAME', 'Giữ thứ tự tên tự do ở ' + record.ref);
    if (display.length > 255 || [surname, firstName, middle].some((v) => v?.length > 100)) {
        warn(line, 'LONG_NAME', 'Tên vượt giới hạn ở ' + record.ref);
    }
    for (const other of names.filter((n) => n !== primary)) warn(other.line, 'ALTERNATE_NAME', 'Có tên bổ sung ở ' + record.ref);
    return { display_name: display, surname, middle_name: middle, first_name: firstName };
}

function readPerson(record, warn) {
    const birth = first(record, 'BIRT');
    const death = first(record, 'DEAT');
    const deceased = death && (valueOf(death) === 'Y' || valueOf(death) !== 'N' && death.children.length);
    const sex = valueOf(first(record, 'SEX'));
    return {
        importRef: record.ref, line: record.line, ...readName(record, warn),
        gender: sex === 'M' ? 1 : sex === 'F' ? 2 : null, is_living: deceased ? 0 : null,
        ...dateFields(birth, 'birth', warn), ...dateFields(death, 'death', warn),
        birth_place: valueOf(first(birth, 'PLAC')) || null, death_place: valueOf(first(death, 'PLAC')) || null,
        bio: valueOf(first(record, 'NOTE')) || null,
    };
}

function parseGedcom(buffer) {
    const people = [], families = [], warnings = [], links = [];
    const refs = new Map();
    const memberships = [];
    const familyMembers = new Set();
    const unsupported = new Set();
    const warn = (line, code, message) => warnings.push({ line, code, message });
    for (const record of records(decode(buffer))) {
        const { tag, ref, line } = record;
        if (ref && refs.has(ref)) throw new GedcomError('DUPLICATE_REF', 'Trùng mã bản ghi ' + ref, line);
        if (ref) refs.set(ref, tag);
        if (tag === 'HEAD') {
            for (const char of record.children.filter((n) => n.tag === 'CHAR')) {
                if (valueOf(char).toUpperCase() !== 'UTF-8') throw new GedcomError('ENCODING', 'Chỉ hỗ trợ UTF-8.', char.line);
            }
            const version = first(first(record, 'GEDC'), 'VERS');
            if (version && valueOf(version) !== '5.5.1') throw new GedcomError('VERSION', 'Chỉ hỗ trợ GEDCOM 5.5.1.', version.line);
        }
        if ((tag === 'INDI' || tag === 'FAM') && !ref) throw new GedcomError('MISSING_REF', 'Thiếu mã bản ghi.', line);
        if (['INDI', 'FAM'].includes(tag)) {
            const known = tag === 'INDI' ? ['NAME', 'SEX', 'BIRT', 'DEAT', 'NOTE', 'FAMS', 'FAMC'] : ['HUSB', 'WIFE', 'CHIL', 'MARR'];
            for (const item of record.children) {
                if (known.includes(item.tag) || unsupported.has(item.tag)) continue;
                unsupported.add(item.tag);
                warn(item.line, 'UNSUPPORTED_TAG', 'Bỏ qua nhãn ' + item.tag);
            }
        }
        if (tag === 'INDI') {
            for (const item of record.children.filter((n) => ['FAMC', 'FAMS'].includes(n.tag))) {
                memberships.push({ key: JSON.stringify([item.value.trim(), ref, item.tag]), line: item.line, ref });
            }
            if (people.length >= MAX_PEOPLE) throw new GedcomError('PEOPLE_LIMIT', 'Tệp vượt giới hạn 5.000 người.', line, 413);
            people.push(readPerson(record, warn));
        }
        if (tag === 'FAM') {
            const family = { importRef: ref, line, husbandRef: null, wifeRef: null, children: [],
                ...dateFields(first(record, 'MARR'), 'marriage', warn) };
            for (const item of record.children.filter((n) => ['HUSB', 'WIFE', 'CHIL'].includes(n.tag))) {
                const target = item.value.trim();
                const membership = JSON.stringify([ref, target, item.tag === 'CHIL' ? 'FAMC' : 'FAMS']);
                if (item.tag === 'CHIL' && familyMembers.has(membership)) {
                    warn(item.line, 'REPEATED_CHILD', `Bỏ qua CHIL lặp của ${target} trong gia đình ${ref}.`);
                    continue;
                }
                links.push({ target, line: item.line, familyRef: ref, role: item.tag });
                if (item.tag === 'CHIL' && !target) continue;
                const key = item.tag === 'HUSB' ? 'husbandRef' : 'wifeRef';
                if (item.tag === 'CHIL') family.children.push(target);
                else if (family[key]) {
                    warn(item.line, 'REPEATED_PARENT', 'Vai trò phụ huynh lặp trong ' + ref);
                    continue;
                } else family[key] = target;
                familyMembers.add(membership);
            }
            if (family.husbandRef === null && family.wifeRef === null) {
                warn(line, 'NO_PARENTS', `Gia đình ${ref} thiếu cả hai phụ huynh.`);
            }
            families.push(family);
        }
    }
    for (const { target, line, familyRef, role } of links) {
        if (refs.get(target) === 'INDI') continue;
        const reason = !target ? 'mã người trống' : refs.has(target)
            ? `${target} không phải bản ghi người` : `không tìm thấy người ${target}`;
        warn(line, 'INVALID_PERSON_REF', `Bỏ qua liên kết ${role} của ${familyRef} vì ${reason}.`);
    }
    // Có thể khai báo INDI sau FAM. Chỉ kết luận sau khi đọc đủ các mã trong tệp.
    for (const { husbandRef, wifeRef, importRef, line } of families) {
        if (husbandRef === null && wifeRef === null) continue;
        if (refs.get(husbandRef) !== 'INDI' && refs.get(wifeRef) !== 'INDI') {
            warn(line, 'NO_PARENTS', `Sẽ bỏ qua gia đình ${importRef} và liên kết con vì không có mã phụ huynh hợp lệ.`);
        }
    }
    for (const item of memberships) {
        if (!familyMembers.has(item.key)) warn(item.line, 'FAMILY_MISMATCH', 'Liên kết không khớp gia đình của ' + item.ref);
    }
    return { people, families, warnings };
}

module.exports = { parseGedcom, GedcomError, MAX_BYTES };
