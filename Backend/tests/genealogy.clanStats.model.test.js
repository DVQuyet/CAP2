// Tính số liệu "Thống kê dòng họ" (hàm thuần).
const test = require('node:test');
const assert = require('assert');
const { buildClanStats, hometownPlace } = require('../src/modules/genealogy/clanStats.model');

const TODAY = '2026-12-26';
let nextId = 1;
const person = (fields = {}) => ({
    id: nextId++, gender: 1, generation: 1, is_living: 1, birth_date_precision: 'exact', death_date_precision: 'exact', ...fields,
});
const stats = (...people) => buildClanStats(people.map(person), TODAY);

test('dòng họ chưa có ai: mọi số bằng 0, không chia cho 0', () => {
    const result = stats();
    assert.strictEqual(result.summary.total, 0);
    assert.deepStrictEqual(result.generations, []);
    assert.deepStrictEqual(result.lifespan, { average: null, counted: 0, deceased: 0 });
    assert.deepStrictEqual(result.completeness.photo, { have: 0, total: 0 });
});

test('thẻ tổng quan: đếm giới tính, còn sống, đã mất, chưa rõ, số đời và số chi', () => {
    const { summary } = stats(
        { branch: 'Chi 1' }, { gender: 2, generation: 2, branch: ' Chi 1 ' }, { gender: null, generation: 4, is_living: 0, branch: 'Chi 2' },
        { is_living: null, generation: null, branch: '' }, { is_living: 1, death_date: '2020-01-01' },
    );
    assert.deepStrictEqual(summary, {
        total: 5, generations: 3, living: 2, deceased: 2, unknown_status: 1, male: 3, female: 1, unknown_gender: 1, branches: 2,
    });
});

test('theo đời: xếp tăng dần, người chưa ghi đời nằm cuối', () => {
    const { generations } = stats({ generation: 3, gender: 2 }, { generation: null }, { generation: 1, is_living: 0 }, { generation: '3' });
    assert.deepStrictEqual(generations, [
        { generation: 1, total: 1, male: 1, female: 0, unknown_gender: 0, living: 0 },
        { generation: 3, total: 2, male: 1, female: 1, unknown_gender: 0, living: 2 },
        { generation: null, total: 1, male: 1, female: 0, unknown_gender: 0, living: 1 },
    ]);
});

test('tháp tuổi: sinh nhật chưa tới thì chưa thêm tuổi, thiếu ngày sinh đếm riêng, bỏ người đã mất', () => {
    const { age_pyramid: pyramid } = stats(
        { birth_date: '2016-12-26' }, // đúng hôm nay tròn 10
        { birth_date: '2016-12-27' }, // mai mới tròn 10
        { birth_date: '1930-01-01', birth_date_precision: 'year', gender: 2 },
        { birth_date: null }, { birth_date: '1990-01-01', birth_date_precision: 'unknown' }, { birth_date: '2030-01-01' },
        { birth_date: '1950-01-01', is_living: 0 },
    );
    assert.strictEqual(pyramid.living, 6);
    assert.strictEqual(pyramid.unknown_age, 3);
    assert.strictEqual(pyramid.groups.length, 10);
    assert.deepStrictEqual(pyramid.groups[0], { from: 0, to: 9, male: 1, female: 0, unknown_gender: 0 });
    assert.strictEqual(pyramid.groups[1].male, 1);
    assert.deepStrictEqual(pyramid.groups[9], { from: 90, to: null, male: 0, female: 1, unknown_gender: 0 });
});

test('tuổi thọ: chỉ tính người đã mất biết chắc năm sinh và năm mất', () => {
    const dead = (birth, death, extra = {}) => ({ is_living: 0, birth_date: birth, death_date: death, ...extra });
    const { lifespan } = stats(
        dead('1900-06-01', '1980-05-31'), // 79 tuổi, chưa tới sinh nhật 80
        dead('1920-01-01', '2000-01-01', { birth_date_precision: 'year' }), // 80
        dead('1900-01-01', '1950-01-01', { birth_date_precision: 'approximate' }),
        dead(null, '1950-01-01'), dead('1950-01-01', '1940-01-01'), dead('1700-01-01', '1900-01-01'),
        { birth_date: '1990-01-01' },
    );
    assert.deepStrictEqual(lifespan, { average: 79.5, counted: 2, deceased: 6 });
});

test('quê quán: lấy phần cuối sau dấu phẩy, gom không phân biệt hoa thường, không trả chuỗi có số', () => {
    assert.strictEqual(hometownPlace('xã A,  Điện  Bàn, Quảng Nam, Việt Nam'), 'Quảng Nam');
    assert.strictEqual(hometownPlace('Hoằng Hóa, '), 'Hoằng Hóa');
    assert.strictEqual(hometownPlace(null), '');
    const { hometowns } = stats(
        { hometown: 'Điện Bàn, Quảng Nam' }, { hometown: 'quảng nam' }, { hometown: 'Huế' }, { hometown: '' }, { hometown: 'liên hệ 0905123456' },
    );
    assert.deepStrictEqual(hometowns, { places: [{ name: 'Quảng Nam', count: 2 }, { name: 'Huế', count: 1 }], unrecognized: 1, missing: 1 });
});

test('độ đầy đủ: ngày mất hoặc ngày giỗ chỉ xét người đã mất', () => {
    const { completeness } = stats(
        { birth_date: '1990-01-01', avatar_url: '/a.jpg', hometown: 'Huế' }, { avatar_media_id: 9, avatar_url: '' },
        { is_living: 0, death_anniversary_lunar: '03-10' }, { is_living: 0, death_date: '2001-02-03' }, { is_living: 0 },
    );
    assert.deepStrictEqual(completeness, {
        birth_date: { have: 1, total: 5 }, photo: { have: 2, total: 5 }, hometown: { have: 1, total: 5 }, death_date: { have: 2, total: 3 },
    });
});

test('tháng sinh (dương, người còn sống) và tháng giỗ (âm): ngày chỉ biết năm không bị coi là tháng 1', () => {
    const { months } = stats(
        { birth_date: '1990-05-20' }, { birth_date: '1990-01-01', birth_date_precision: 'year' }, { birth_date: '1990-07-01', birth_date_precision: 'month' },
        { is_living: 0, birth_date: '1940-05-01', death_anniversary_lunar: '03-10', death_date: '2000-12-01' },
        { is_living: 0, death_date: '2024-02-10' }, // mùng 1 Tết Giáp Thìn
        { is_living: 0, death_date: '2024-01-01', death_date_precision: 'year' },
    );
    assert.deepStrictEqual(months.birth_solar, [0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0]);
    assert.deepStrictEqual(months.death_lunar, [1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
});
