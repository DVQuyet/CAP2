// Schema các route ghi của khu quản trị hệ thống (/api/admin/*, trừ nội dung trang chủ và tài khoản đã có sẵn).
// Trường để trống ('' hoặc null) vẫn qua: form quản trị gửi đủ mọi ô, controller giữ thông báo nghiệp vụ.
const { validate, v } = require('./validate');

const text = (label, max = 255) => v.string({ max, label });
const idParam = (name, label = 'ID') => ({ [name]: v.id({ required: true, label, message: `${label} không hợp lệ` }) });
const clanId = () => idParam('clanId', 'clan_id');

// ---- Dòng họ ----
const clanFields = {
    clan_name: text('tên dòng họ', 200),
    name: text('tên dòng họ', 200),
    history: text('lịch sử', 50000),
    hall_address: text('địa chỉ nhà thờ họ', 500),
};
const adminCreateClan = validate({
    body: {
        ...clanFields,
        manager_email: text('email manager', 254),
        manager_password: v.string({ trim: false, codePoints: true, max: 128, label: 'mật khẩu manager' }),
        manager_surname: text('họ manager', 100),
        manager_middle_name: text('tên đệm manager', 100),
        manager_first_name: text('tên manager', 100),
        manager_display_name: text('họ tên manager'),
    },
});
const adminUpdateClan = validate({ params: clanId(), body: clanFields });
const adminDeleteClan = validate({ params: clanId() });

// ---- Thành viên ----
const adminUpdateMember = validate({
    params: idParam('id', 'person_id'),
    body: {
        display_name: text('họ tên'),
        first_name: text('tên', 100),
        middle_name: text('tên đệm', 100),
        surname: text('họ', 100),
        gender: v.int({ min: 0, max: 2, label: 'giới tính' }),
        birth_date: v.date({ allowTime: true, label: 'ngày sinh' }),
        hometown: text('quê quán'),
        clan_id: v.id({ label: 'dòng họ' }),
        generation: v.int({ min: 1, max: 1000, label: 'đời' }),
    },
});
const adminDeleteMember = validate({ params: idParam('id', 'person_id') });

// ---- Sự kiện ----
const eventDetails = {
    event_date: v.date({ allowTime: true, label: 'ngày sự kiện' }),
    description: text('mô tả', 10000),
};
const eventTitle = (required) => v.string({ required, min: 1, max: 255, label: 'tên sự kiện' });
const adminCreateEvent = validate({
    body: { clan_id: v.id({ required: true, label: 'dòng họ' }), title: eventTitle(true), ...eventDetails },
});
const adminUpdateEvent = validate({ params: idParam('id', 'ID sự kiện'), body: { title: eventTitle(true), ...eventDetails } });
const adminDeleteEvent = validate({ params: idParam('id', 'ID sự kiện') });

// ---- Thư viện, bài viết ----
const adminDeleteGalleryItem = validate({ params: idParam('id', 'ID ảnh') });
const adminPostStatus = validate({
    params: idParam('postId', 'ID bài viết'),
    body: { status: v.enum(['approved', 'pending', 'rejected'], { required: true, message: 'Trạng thái không hợp lệ' }) },
});
const adminDeletePost = validate({ params: idParam('postId', 'ID bài viết') });

module.exports = {
    adminCreateClan, adminUpdateClan, adminDeleteClan, adminUpdateMember, adminDeleteMember,
    adminCreateEvent, adminUpdateEvent, adminDeleteEvent, adminDeleteGalleryItem, adminPostStatus, adminDeletePost,
};
