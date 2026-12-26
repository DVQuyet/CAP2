const test = require('node:test');
const assert = require('node:assert/strict');
const { mockRes } = require('./helpers.mockDb');
const schemas = require('../src/shared/validation/schemas');

// Mỗi hàng gồm schema, body hợp lệ, các thay đổi phải bị từ chối và params hợp lệ nếu có.
const groups = [
    ['Công việc kiểm tra tiêu đề bắt buộc, trạng thái và danh sách lồng nhau', [
        ['createEventTask', { title: 'Dọn nhà thờ' }, [
            { title: undefined }, { title: {} }, { title: 'a'.repeat(256) }, { member_account_ids: [0] },
        ], { eventId: '5' }],
        ['bulkAssignTasks', { tasks: [{ title: 'Dọn nhà thờ' }] }, [
            { tasks: [{ member_ids: '5' }] }, { tasks: [{ description: 'a'.repeat(5001) }] },
        ]],
        ['updateTaskStatus', { status: 'in_progress' }, [{ status: null }, { status: 'assigned' }], { id: 2 }],
    ]],
    ['Kỷ niệm kiểm tra giới hạn người đọc và nội dung', [
        ['createFamilyMemory', { readers: Array.from({ length: 500 }, (_, i) => ({ person_id: i + 1 })) }, [
            { readers: Array(501).fill({ person_id: 1 }) }, { readers: [null] }, { original_filename: 'a'.repeat(256) },
        ]],
        ['updateFamilyMemory', { content: 'Kỷ niệm' }, [
            { content: 'a'.repeat(20001) }, { visibility: {} },
        ], { id: '4' }],
    ]],
    ['Hồ sơ kiểm tra đời, tên và hai cách gửi mã dòng họ', [
        ['updateMemberProfile', { generation: '1000' }, [
            { generation: 1001 }, { generation: -1 }, { surname: 'Đ'.repeat(101) },
        ]],
        ['updateMyProfile', { display_name: 'Đỗ Ánh' }, [{ avatar_url: [] }, { bio: 'a'.repeat(5001) }]],
        ['setCurrentPerson', { person_id: null, clanId: '2' }, [{ clanId: 1.2 }, { clan_id: {} }]],
    ]],
    ['Dòng họ kiểm tra trường bắt buộc khi tạo và độ dài lịch sử khi sửa', [
        ['registerClan', { clan_name: 'Họ Đỗ', chief_account_id: 2 }, [
            { chief_account_id: undefined }, { clan_name: [] }, { clan_name: 'Đ'.repeat(256) },
        ]],
        ['registerClanWithManager', {
            clan_name: 'Họ Đỗ', display_name: 'Đỗ Ánh', email: 'a@example.test', password: 'test-secret',
        }, [{ display_name: null }, { email: {} }, { password: 'a'.repeat(129) }]],
        ['updateClanInfo', { clan_name: 'Họ Đỗ' }, [{ history: 'a'.repeat(50001) }, { hall_address: [] }]],
    ]],
    ['Tài khoản và lưu trữ kiểm tra mã dòng họ, đời và lý do', [
        ['adminCreateManager', { clan_id: '1' }, [{ clan_id: null }, { generation: 1001 }, { hometown: [] }]],
        ['adminCreateAccount', { role_id: 0 }, [{ role_id: -1 }, { status: 'x'.repeat(21) }]],
        ['archiveMember', { reason: 'Đã chuyển' }, [{ reason: {} }, { reason: 'a'.repeat(1001) }], { id: 1 }],
    ]],
    ['Lịch chấp nhận hai biên ngày nhắc, kiểm tra cả tên trường cũ và mới', [
        ['createCalendarEvent', { reminderDays: -1000 }, [
            { reminderDays: -1001 }, { repeatYearly: [] }, { title: 'Đ'.repeat(1001) },
        ]],
        ['updateCalendarEvent', { reminder_days: 1000 }, [
            { reminder_days: 1001 }, { repeat_yearly: {} }, { event_time: 'x'.repeat(41) },
        ], { id: 2 }],
    ]],
    ['Trang chủ kiểm tra dữ liệu song ngữ, thứ tự và danh sách mục con', [
        ['landingSection', { title_vi: 'Giới thiệu' }, [
            { title_en: 'a'.repeat(501) }, { sort_order: -1 }, { image_url: '//example.test' },
        ], { key: 'about' }],
        ['landingItemCreate', { title_vi: 'Tin mới' }, [
            { icon: 'a b' }, { content_en: 'a'.repeat(20001) }, { link_url: [] },
        ], { key: 'news' }],
        ['landingReorderItems', { ids: ['3', 2] }, [
            { ids: undefined }, { ids: [1, 0] }, { ids: Array(101).fill(1) },
        ], { key: 'news' }],
    ]],
    ['Khởi tạo trang chủ yêu cầu mục có khóa hợp lệ và giới hạn số mục con', [
        ['landingSeed', { sections: [{ section_key: 'news', items: [{ title_vi: 'Tin' }] }] }, [
            { sections: [] }, { sections: [{}] }, { sections: [{ section_key: 'news', items: Array(51).fill({}) }] },
            { sections: [{ section_key: 'news', items: [{ title_vi: [] }] }] },
        ]],
        ['landingReorderSections', { keys: ['hero', 'news'] }, [{ keys: null }, { keys: ['unknown'] }]],
    ]],
];

for (const [title, cases] of groups) {
    test(title, (t) => {
        for (const [name, valid, invalid, params] of cases) {
            const next = t.mock.fn();
            schemas[name]({ body: valid, params: { ...params } }, mockRes(), next);
            assert.equal(next.mock.callCount(), 1, name);
            for (const changes of invalid) {
                const res = mockRes();
                const field = Object.keys(changes)[0];
                schemas[name]({ body: { ...valid, ...changes }, params: { ...params } }, res, () => assert.fail(name));
                assert.equal(res.statusCode, 400, name);
                assert.deepEqual(res.body.errors.map((error) => error.field), [field], name);
            }
        }
    });
}
