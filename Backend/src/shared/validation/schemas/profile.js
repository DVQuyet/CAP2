// Schema kỷ niệm gia đình và hồ sơ cá nhân.
const { validate, v } = require('../validate');
const { EMAIL_MAX, TEXT_BYTES, name, nullableId, password } = require('./fields');

// ---- Kỷ niệm / time capsule ----
const memoryReader = v.object({
    account_id: nullableId('account_id'),
    person_id: nullableId('person_id'),
});
const createFamilyMemory = validate({
    body: {
        title: v.string({ max: 255, label: 'tiêu đề' }),
        content: v.string({ max: 20000, label: 'nội dung' }),
        media_url: v.string({ max: 2048, label: 'URL tệp' }),
        mime_type: v.string({ max: 100, label: 'mime_type' }),
        original_filename: v.string({ max: 255, label: 'tên tệp' }),
        visibility: v.string({ max: 20, label: 'quyền xem' }),
        scheduled_publish_at: v.string({ max: 40, label: 'thời điểm công khai' }),
        readers: v.array(memoryReader, { max: 500, label: 'người được đọc' }),
    },
});
const updateFamilyMemory = validate({
    params: { id: v.id({ label: 'ID kỷ niệm', message: 'ID kỷ niệm không hợp lệ.' }) },
    body: {
        title: v.string({ max: 255, label: 'tiêu đề' }),
        content: v.string({ max: 20000, label: 'nội dung' }),
        visibility: v.string({ max: 20, label: 'quyền xem' }),
    },
});

// ---- Hồ sơ cá nhân ----
const updateMemberProfile = validate({
    body: {
        surname: name('họ'),
        middle_name: name('tên đệm'),
        first_name: name('tên'),
        email: name('email', EMAIL_MAX),
        current_password: password({ label: 'mật khẩu hiện tại' }), // bắt buộc khi email thay đổi, controller kiểm
        hometown: name('quê quán', 255),
        generation: v.int({ min: 0, max: 1000, label: 'đời' }),
    },
});
const updateMyProfile = validate({
    body: {
        full_name: name('họ và tên', 150),
        display_name: name('họ và tên', 150),
        gender: v.string({ max: 20, label: 'giới tính' }),
        birth_date: v.date({ label: 'ngày sinh' }),
        phone: name('số điện thoại', 20),
        address: name('địa chỉ', 255),
        hometown: name('quê quán', 255),
        bio: v.string({ max: 5000, label: 'tiểu sử' }),
        avatar_url: v.string({ maxBytes: TEXT_BYTES, label: 'ảnh đại diện' }), // có thể là data URL
    },
});
// Chọn "tôi là ai" cho trợ lý; client cũ gửi cả camelCase lẫn snake_case.
const setCurrentPerson = validate({
    body: {
        personId: nullableId('ID người'),
        person_id: nullableId('ID người'),
        clanId: nullableId('ID dòng họ'),
        clan_id: nullableId('ID dòng họ'),
    },
});

module.exports = {
    createFamilyMemory, updateFamilyMemory, updateMemberProfile, updateMyProfile, setCurrentPerson,
};
