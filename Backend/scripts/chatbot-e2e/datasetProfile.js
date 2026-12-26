// Họ Trần thứ hai (clan 815) để đo câu về hồ sơ: quê quán (tỉnh cũ, tỉnh đã sáp nhập 2025), mệnh theo năm sinh âm lịch,
// hồ sơ còn thiếu. Người hỏi: Trần Văn Khang (id 9, đời 3), thành viên thường.
//   Trần Văn Tổ: thủy tổ, "Tổ" là tên. Trần Thị Mai sinh 05/03/1984 (Giáp Tý); Trần Văn Khang sinh 15/01/1985 (trước Tết Ất Sửu nên vẫn là Giáp Tý).
//   Lê Thị Kín (id 20) chỉ có trên cây qua quan hệ nhạy cảm (visibility = 'managers'): thành viên thường không được thấy,
//   dù bà cùng quê, cùng con giáp với người hỏi và thiếu ảnh.
module.exports = function buildProfileDataset({ person, family, child, clan, M, F }) {
    const clanId = 815;
    const p = (id, name, gender, generation, hometown, extra = {}) => ({ ...person(id, name, gender, generation, extra), clan_id: clanId, hometown, avatar_url: extra.avatar_url || null, avatar_media_id: null });
    const people = [
        p(1, 'Trần Văn Tổ', M, 1, 'Điện Bàn, Quảng Nam', { is_living: 0, birth_date: '1920-01-01', birth_date_precision: 'year', death_date: '1990-01-01', death_date_precision: 'year' }),
        p(2, 'Nguyễn Thị Sen', F, 1, 'Hội An, Quảng Nam', { is_living: 0, birth_date: '1925-06-10', death_date: '2000-03-04', avatar_url: '/a/2.jpg' }),
        p(3, 'Trần Văn Lực', M, 2, 'Hòa Vang, Đà Nẵng', { birth_date: '1950-08-15', avatar_url: '/a/3.jpg', address: 'Số 3 đường Kín' }),
        p(4, 'Phạm Thị Duyên', F, 2, 'Hoằng Hóa, Thanh Hóa', { birth_date: null }),
        p(5, 'Trần Thị Mai', F, 3, 'Điện Bàn, Quảng Nam', { birth_date: '1984-03-05' }),
        p(6, 'Trần Văn Đạt', M, 3, null, { birth_date: '1988-01-01', birth_date_precision: 'year' }),
        p(9, 'Trần Văn Khang', M, 3, 'Điện Bàn, Quảng Nam', { birth_date: '1985-01-15', avatar_url: '/a/9.jpg' }),
        p(10, 'Trần Văn Vô', M, 2, 'Điện Bàn, Quảng Nam', { is_living: 0, birth_date: null }),
        p(20, 'Lê Thị Kín', F, 2, 'Điện Bàn, Quảng Nam', { birth_date: '1960-05-05', address: 'Số 20 đường Kín' }),
    ];
    const f = (id, fatherId, motherId, extra) => ({ ...family(id, fatherId, motherId, extra), clan_id: clanId });
    return {
        clanId,
        me: 9,
        people,
        families: [f(1, 1, 2), f(2, 3, 4), f(3, 3, 20, { visibility: 'managers', union_type: 'concubine' })],
        children: [child(1, 3, 1), child(1, 10, 2), child(2, 5, 1), child(2, 9, 2), child(2, 6, 3)],
        clan: { ...clan, id: clanId, clan_name: 'Họ Trần làng Điện Bàn', history: null, hall_address: null },
    };
};
