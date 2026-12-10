// Biến thể của dòng họ "accent" (họ Trần) có đủ dâu rể cho câu đo L15 ("anh rể tôi", "em rể của mẹ tôi").
// Người có sẵn giữ nguyên id và thứ tự; chỉ thêm người mới (id từ 40), nên câu đo cũ trên "accent" không đổi.
// Người hỏi vẫn là Trần Văn Minh (30). Sau khi thêm:
//   anh chị ruột: Trần Thị Hằng 1986 (chị, chồng Ngô Văn Bảo = anh rể), Trần Văn Long 1988 (anh, vợ Lê Thị Ngọc = chị dâu);
//   em gái Trần Thị Quý 1994, chồng Hồ Văn Tín = em rể;
//   cha Trần Văn Hùng: em trai Trần Văn Nam (vợ Đỗ Thị Hóa = em dâu của bố), em gái Trần Thị Út (chồng Đặng Văn Toàn = em rể của bố);
//   mẹ Phạm Thị Hòa: em trai Phạm Văn Cường (vợ Lý Thị Mơ = em dâu của mẹ), em gái Phạm Thị Thủy (chồng Mai Văn Lực = em rể của mẹ).
module.exports = function buildInLawsDataset(base, clanId, { person, family, child, M, F }) {
    const p = (id, displayName, gender, generation, extra = {}) => ({
        ...person(id, displayName, gender, generation, extra),
        clan_id: clanId,
        hometown: 'Đức Thọ, Hà Tĩnh',
    });
    const f = (id, fatherId, motherId) => ({ ...family(id, fatherId, motherId), clan_id: clanId });
    const people = [
        ...base.people.map((row) => ({ ...row, clan_id: clanId })),
        p(40, 'Trần Thị Hằng', F, 4, { birth_date: '1986-05-05' }),
        p(41, 'Ngô Văn Bảo', M, 4, { birth_date: '1984-03-03' }),
        p(42, 'Trần Văn Long', M, 4, { birth_date: '1988-08-08' }),
        p(43, 'Lê Thị Ngọc', F, 4, { birth_date: '1989-09-09' }),
        p(44, 'Hồ Văn Tín', M, 4, { birth_date: '1993-03-13' }),
        p(45, 'Đặng Văn Toàn', M, 3, { birth_date: '1968-06-18' }),
        p(46, 'Mai Văn Lực', M, 3, { birth_date: '1965-05-15' }),
    ];
    const families = [
        ...base.families.map((row) => ({ ...row, clan_id: clanId })),
        f(7, 41, 40), f(8, 42, 43), f(9, 44, 31), f(10, 45, 10), f(11, 46, 15),
    ];
    // Thứ tự con của Hùng + Hòa (gia đình 3): Hằng, Long, Minh, Quý.
    const children = [...base.children, child(3, 40, 0), child(3, 42, 0)];
    return {
        ...base,
        clanId,
        people,
        families,
        children,
        clan: { ...base.clan, id: clanId },
    };
};
