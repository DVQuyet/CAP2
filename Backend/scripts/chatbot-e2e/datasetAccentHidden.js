// Biến thể họ Trần (datasetAccent.js) để đo câu "Tôi có họ hàng với X không" (L15):
//   - Hồ Văn Lạ (id 40): có trong gia phả nhưng không nối với ai -> trả lời "không thấy quan hệ".
//   - Mai Văn Kín (id 41): chồng của cô Trần Thị Út qua quan hệ nhạy cảm (families.visibility = 'managers').
//     Thành viên thường (người hỏi Trần Văn Minh) không được thấy quan hệ này, nên cũng phải nhận câu "không thấy".
// Chỉ thêm người ở bản sao này; dữ liệu họ Trần gốc giữ nguyên.
module.exports = function buildAccentHidden(accent, clanId) {
    const template = accent.people.find((row) => row.id === accent.me);
    const extra = (id, displayName, gender) => {
        const parts = displayName.split(' ');
        return {
            ...template, id, display_name: displayName, gender, surname: parts[0], middle_name: parts.slice(1, -1).join(' '),
            first_name: parts[parts.length - 1], birth_date: '1969-09-09', generation: 3,
        };
    };
    const familyTemplate = accent.families[0];
    return {
        ...accent,
        clanId,
        people: [...accent.people, extra(40, 'Hồ Văn Lạ', 1), extra(41, 'Mai Văn Kín', 1)].map((row) => ({ ...row, clan_id: clanId })),
        families: [
            ...accent.families,
            { ...familyTemplate, id: 7, father_id: 41, mother_id: 10, visibility: 'managers' },
        ].map((row) => ({ ...row, clan_id: clanId })),
        clan: { ...accent.clan, id: clanId },
    };
};
