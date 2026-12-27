const cleanName = value => String(value ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();

// Chỉ bù phần thiếu khi các cột đã nhập khớp nguyên từ, đúng vị trí trong tên hiển thị.
function splitVietnameseName(person) {
    const surname = cleanName(person.surname);
    const middle = cleanName(person.middle_name);
    const first = cleanName(person.first_name);
    const display = cleanName(person.display_name);
    const given = [middle, first].filter(Boolean).join(' ');
    const structured = { surname, given };
    if (!display || (surname && middle && first)) return structured;
    if (!surname && display === given) return structured;
    if (surname && !display.startsWith(surname + ' ')) return structured;

    const space = display.indexOf(' ');
    const familyName = surname || (space < 0 ? '' : display.slice(0, space));
    const rest = display.slice(familyName.length).trim();
    if (first && rest !== first && !rest.endsWith(' ' + first)) return structured;
    if (middle && first && rest !== given) return structured;
    if (middle && !first && rest !== middle && !rest.startsWith(middle + ' ')) return structured;
    return { surname: familyName, given: rest };
}

module.exports = { splitVietnameseName };
