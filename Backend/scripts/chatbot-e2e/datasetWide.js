// Dòng họ rộng 7 đời (họ Phan, clan 17) để đo quan hệ xa: cụ, chắt, chút, anh em họ đời thứ ba, vợ kế, con riêng, con nuôi,
// thông gia, bên ngoại, hai chi. Người hỏi: Phan Văn Khải (id 50, đời 4, sinh 1950), thành viên thường.
//   Cụ nội Phan Văn Tiên -> ông nội Phan Văn Lộc (Chi 1; vợ hai Mai Thị Xuân) và Phan Văn Thọ (Chi 2).
//   Cha Phan Văn Vinh: anh Quang, em gái Lành, em cùng cha khác mẹ Dần. Mẹ Bạch Thị Liên: em trai Sang, em gái Cẩm.
//   Khải: vợ trước Huỳnh Thị Ái (con Thắng, Ngà), vợ sau Châu Thị Phượng (con Bách; con riêng Mạc Thị Vy). Em nuôi Phước.
//   Lâm Thị Khuê (id 60) chỉ nối qua quan hệ 'managers' của Quang: thành viên thường không được thấy.
const M = 1;
const F = 2;

// [id, họ tên, giới tính, đời, năm/ngày sinh, thông tin thêm]; dead(ngày mất, giỗ âm lịch 'MM-DD').
const dead = (date, lunar = null) => ({ is_living: 0, death_date: date, death_date_precision: date?.endsWith('-01-01') ? 'year' : 'exact', death_anniversary_lunar: lunar });
const CHI_1 = { branch: 'Chi 1' };
const CHI_2 = { branch: 'Chi 2' };
const PEOPLE = [
    [1, 'Phan Văn Tiên', M, 1, '1860-01-01', dead('1935-01-01', '09-12')],
    [2, 'Đặng Thị Nhàn', F, 1, '1866-01-01', dead('1940-01-01')],
    [3, 'Phan Văn Lộc', M, 2, '1888-01-01', { ...dead('1960-04-04', '03-08'), ...CHI_1 }],
    [4, 'Hồ Thị Tuyết', F, 2, '1892-01-01', dead('1958-01-01')],
    [5, 'Phan Văn Thọ', M, 2, '1892-01-01', { ...dead('1965-01-01'), ...CHI_2 }],
    [6, 'Cao Thị Nhị', F, 2, '1896-01-01', dead('1970-01-01')],
    [7, 'Phan Thị Diệu', F, 2, '1895-01-01', dead('1970-01-01')],
    [8, 'Phan Văn Quang', M, 3, '1915-01-01', { ...dead('1985-06-06'), ...CHI_1 }],
    [9, 'Phan Văn Vinh', M, 3, '1920-02-02', { ...dead('1990-06-09', '05-17'), ...CHI_1 }],
    [10, 'Phan Thị Lành', F, 3, '1926-03-03', { ...dead('2005-05-05'), ...CHI_1 }],
    [11, 'Mai Thị Xuân', F, 2, '1905-01-01', dead('1980-01-01')],
    [12, 'Phan Văn Dần', M, 3, '1932-07-07', { ...CHI_1, phone: '0900000012', email: 'dan@example.test', address: 'Số 12 đường Kín' }],
    [13, 'Phan Văn Kính', M, 3, '1922-01-01', { ...dead('1995-01-01'), ...CHI_2 }],
    [14, 'Lưu Thị Thảo', F, 3, '1918-01-01', dead('2003-03-03')],
    [15, 'Bạch Thị Liên', F, 3, '1925-08-08', dead('2010-10-10')],
    [16, 'Tạ Văn Khoa', M, 3, '1924-01-01', dead('1999-01-01')],
    [17, 'Đoàn Thị Hiền', F, 3, '1928-01-01', dead('2012-01-01')],
    [18, 'Bạch Văn Giang', M, 2, '1895-01-01', dead('1970-01-01')],
    [19, 'Thái Thị Ngân', F, 2, '1900-01-01', dead('1975-12-22', '11-20')],
    [20, 'Bạch Văn Sang', M, 3, '1930-04-14'],
    [21, 'Bạch Thị Cẩm', F, 3, '1934-05-15'],
    [22, 'Quách Thị Trâm', F, 3, '1932-06-16'],
    [23, 'Lương Văn Đoàn', M, 3, '1931-01-01', dead('2015-01-01')],
    [24, 'Phan Văn Nghĩa', M, 4, '1940-01-20', CHI_1],
    [25, 'Phan Thị Nhung', F, 4, '1944-02-21', CHI_1],
    [26, 'Phan Văn Trí', M, 4, '1946-03-22', CHI_1],
    [27, 'Phan Thị Yến', F, 4, '1955-04-23', CHI_1],
    [28, 'Phan Văn Phước', M, 4, '1958-05-24', CHI_1],
    [29, 'Phan Văn Tường', M, 4, '1952-06-25', { ...CHI_2, email: 'tuong@example.test' }],
    [30, 'Phan Thị Loan', F, 4, '1962-07-26', CHI_1],
    [31, 'Tạ Văn Quân', M, 4, '1948-08-27'],
    [32, 'Bạch Văn Hải', M, 4, '1958-09-28'],
    [33, 'Trịnh Thị Thắm', F, 3, '1936-01-15'],
    [34, 'Huỳnh Thị Ái', F, 4, '1952-02-16', dead('1988-08-18')],
    [35, 'Châu Thị Phượng', F, 4, '1960-10-28'],
    [36, 'Mạc Văn Toản', M, 4, '1955-01-01', dead('1987-01-01')],
    [37, 'Mạc Thị Vy', F, 5, '1983-03-17'],
    [38, 'Kiều Thị Dung', F, 4, '1948-04-18'],
    [39, 'Nhâm Văn Thịnh', M, 4, '1953-05-19'],
    [40, 'Tống Thị Hà', F, 4, '1954-06-20'],
    [41, 'Phan Văn Thắng', M, 5, '1974-07-21', CHI_1],
    [42, 'Phan Thị Ngà', F, 5, '1977-08-22', CHI_1],
    [43, 'Phan Văn Bách', M, 5, '1992-09-23', CHI_1],
    [44, 'Phan Văn Dương', M, 5, '1970-01-24', CHI_1],
    [45, 'Phan Thị Hiên', F, 5, '1973-02-25', CHI_1],
    [46, 'Phan Văn Lập', M, 5, '1978-03-26', CHI_2],
    [47, 'Phan Văn Hào', M, 5, '1965-04-27', CHI_1],
    [48, 'Giang Thị Mỹ', F, 5, '1976-05-28'],
    [49, 'Giang Văn Triều', M, 4, '1947-06-29'],
    [50, 'Phan Văn Khải', M, 4, '1950-12-12', CHI_1],
    [51, 'La Thị Bưởi', F, 4, '1950-07-30'],
    [52, 'Ninh Văn Cảnh', M, 5, '1975-08-11'],
    [53, 'Phan Văn Phát', M, 6, '1998-09-12', CHI_1],
    [54, 'Phan Thị Trúc', F, 6, '2001-01-13', CHI_1],
    [55, 'Ninh Văn Đạt', M, 6, '2000-02-14'],
    [56, 'Phan Văn Tùng', M, 6, '1994-03-15', CHI_1],
    [57, 'Phan Văn Vũ', M, 6, '2003-04-16', CHI_2],
    [58, 'Tiết Thị Quyên', F, 6, '1999-05-17'],
    [59, 'Phan Văn Nhật', M, 7, '2022-11-05', CHI_1],
    [60, 'Lâm Thị Khuê', F, 3, '1930-01-01'],
];
// [id gia đình, cha, mẹ, con (id hoặc [id, loại con]), thông tin thêm]
const FAMILIES = [
    [1, 1, 2, [3, 5, 7]],
    [2, 3, 4, [8, 9, 10], { wife_rank: 1 }],
    [3, 3, 11, [12], { wife_rank: 2 }],
    [4, 5, 6, [13]],
    [5, 8, 14, [24, 25]],
    [6, 9, 15, [26, 50, 27, [28, 'adopted']]],
    [7, 16, 10, [31]],
    [8, 13, 17, [29]],
    [9, 18, 19, [15, 20, 21]],
    [10, 20, 22, [32]],
    [11, 23, 21, []],
    [12, 12, 33, [30]],
    [13, 50, 34, [41, 42], { wife_rank: 1 }],
    [14, 50, 35, [43, [37, 'step']], { wife_rank: 2 }],
    [15, 36, 35, [37], { relationship_status: 'widowed' }],
    [16, 26, 38, [44, 45]],
    [17, 39, 27, []],
    [18, 29, 40, [46]],
    [19, 24, null, [47]],
    [20, 41, 48, [53, 54]],
    [21, 49, 51, [48]],
    [22, 52, 42, [55]],
    [23, 44, null, [56]],
    [24, 46, null, [57]],
    [25, 53, 58, [59]],
    [26, 8, 60, [], { visibility: 'managers', union_type: 'concubine' }],
];

module.exports = function buildWideDataset({ person, family, child, clan }) {
    const clanId = 17;
    const inClan = (row) => ({ ...row, clan_id: clanId });
    return {
        clanId,
        me: 50,
        people: PEOPLE.map(([id, name, gender, generation, birth, extra = {}]) => inClan(person(id, name, gender, generation, {
            birth_date: birth, birth_date_precision: birth.endsWith('-01-01') ? 'year' : 'exact', hometown: 'Đông Sơn, Thanh Hóa', ...extra,
        }))),
        families: FAMILIES.map(([id, father, mother, , extra]) => inClan(family(id, father, mother, extra))),
        children: FAMILIES.flatMap(([id, , , kids]) => kids.map((kid, index) => (Array.isArray(kid) ? child(id, kid[0], index + 1, kid[1]) : child(id, kid, index + 1)))),
        clan: { ...clan, id: clanId, clan_name: 'Họ Phan làng Đông Sơn', history: null, hall_address: null },
    };
};
