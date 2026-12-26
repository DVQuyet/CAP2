// Schema kiểm tra đầu vào cho các route ghi rủi ro nhất. Đây chỉ là lớp kiểm tra thêm:
// controller vẫn giữ nguyên các kiểm tra và thông báo lỗi cũ. Thông báo ở đây cố ý khớp thông báo cũ.
const { validate, v } = require('./validate');

const EMAIL_MAX = 254;
const PASSWORD_MAX = 128;
const AMOUNT_MAX = 1000000000000; // 1 nghìn tỷ, đủ rộng cho quỹ dòng họ

// Mật khẩu so sánh nguyên văn nên không trim; đếm code point như passwordPolicy (chỉ nới so với UTF-16, mật khẩu cũ vẫn qua).
const password = (o) => v.string({ trim: false, codePoints: true, max: PASSWORD_MAX, label: 'mật khẩu', ...o });
const name = (label, max = 100) => v.string({ max, label });
// Id tuỳ chọn: chấp nhận null/''/0 (nghĩa là "không có") để không phá client cũ.
const nullableId = (label) => v.int({ min: 0, label });
const amount = () => v.int({ required: true, min: 1, max: AMOUNT_MAX, label: 'số tiền', message: 'Số tiền phải lớn hơn 0.' });

// ---- Auth ----
const register = validate({
    body: {
        email: v.string({ max: EMAIL_MAX, label: 'email' }),
        password: password(),
        display_name: name('tên hiển thị', 150),
        first_name: name('tên'),
        middle_name: name('tên đệm'),
        surname: name('họ'),
        hometown: name('quê quán', 255),
        birth_date: v.string({ max: 32, label: 'ngày sinh' }),
        clan_id: v.id({ label: 'ID dòng họ', message: 'Vui lòng nhập ID dòng họ hợp lệ' }),
    },
});

const login = validate({
    body: {
        email: v.string({ max: EMAIL_MAX, label: 'email', message: 'Vui lòng nhập email và mật khẩu!' }),
        password: password({ message: 'Vui lòng nhập email và mật khẩu!' }),
    },
});

const forgotPassword = validate({
    body: { email: v.string({ max: EMAIL_MAX, label: 'email', message: 'Email không hợp lệ.' }) },
});

const resetPassword = validate({
    body: {
        email: v.string({ max: EMAIL_MAX, label: 'email' }),
        code: v.string({ max: 20, label: 'mã xác nhận' }),
        new_password: password({ label: 'mật khẩu mới' }),
    },
});

// ---- Gia phả ----
const personFields = {
    display_name: name('họ tên', 150),
    surname: name('họ'),
    middle_name: name('tên đệm'),
    first_name: name('tên'),
    hometown: name('quê quán', 255),
    address: name('địa chỉ', 255),
    phone: name('số điện thoại', 30),
    email: name('email', EMAIL_MAX),
    bio: v.string({ max: 5000, label: 'tiểu sử' }),
    note: v.string({ max: 5000, label: 'ghi chú' }),
    birth_date: v.string({ max: 32, label: 'ngày sinh' }),
    death_date: v.string({ max: 32, label: 'ngày mất' }),
};

const parentFields = {
    parent_father_id: nullableId('id cha'),
    parent_mother_id: nullableId('id mẹ'),
    father_person_id: nullableId('id cha'),
    mother_person_id: nullableId('id mẹ'),
};

const createPerson = validate({ body: { ...personFields, ...parentFields } });
const updatePerson = validate({
    params: { id: v.id({ label: 'id thành viên' }) },
    body: personFields,
});
const linkRelations = validate({
    body: { person_id: v.id({ label: 'person_id', message: 'person_id không hợp lệ' }), ...parentFields },
});
const createFamily = validate({
    body: {
        father_id: nullableId('id cha'),
        mother_id: nullableId('id mẹ'),
        father_person_id: nullableId('id cha'),
        mother_person_id: nullableId('id mẹ'),
    },
});
const updateFamily = validate({
    params: { familyId: v.id({ label: 'family_id', message: 'family_id khong hop le' }) },
    body: {
        father_id: nullableId('id cha'),
        mother_id: nullableId('id mẹ'),
        father_person_id: nullableId('id cha'),
        mother_person_id: nullableId('id mẹ'),
    },
});
const addFamilyChild = validate({
    params: { familyId: v.id({ label: 'family_id', message: 'family_id hoac person_id khong hop le' }) },
    body: { person_id: nullableId('person_id'), child_id: nullableId('child_id') },
});

// ---- Quỹ ----
// method là chuỗi tự do ('Tiền mặt', 'Chuyển khoản'...) nên chỉ giới hạn độ dài.
const method = () => v.string({ max: 50, label: 'phương thức' });
const dateLike = () => v.date({ allowTime: true, label: 'ngày' });
const fundIncome = validate({
    body: {
        amount: amount(),
        note: v.string({ max: 1000, label: 'ghi chú' }),
        method: method(),
        date: dateLike(),
        person_id: nullableId('người nộp'),
        event_id: nullableId('sự kiện'),
        campaign_id: nullableId('đợt quỹ'),
    },
});
const fundExpense = validate({
    body: {
        amount: amount(),
        note: v.string({ max: 1000, label: 'ghi chú' }),
        date: dateLike(),
        event_id: nullableId('sự kiện'),
        campaign_id: nullableId('đợt quỹ'),
        recipient_person_id: nullableId('người nhận'),
        recipient_note: v.string({ max: 1000, label: 'ghi chú người nhận' }),
        status: v.enum(['pending', 'approved', 'rejected'], { label: 'trạng thái' }),
    },
});
const fundReportPayment = validate({
    body: {
        amount: amount(),
        note: v.string({ max: 1000, label: 'ghi chú' }),
        method: method(),
        campaign_id: nullableId('đợt quỹ'),
    },
});

// ---- Bài viết / bình luận ----
const postComment = validate({
    params: { id: v.id({ label: 'id bài viết' }) },
    body: {
        content: v.string({ max: 5000, label: 'bình luận', message: 'Bình luận quá dài (tối đa 5000 ký tự).' }),
        parent_id: nullableId('bình luận gốc'),
    },
});
const postCreate = validate({
    body: {
        description: v.string({ max: 5000, label: 'mô tả' }),
        content: v.string({ max: 50000, label: 'nội dung' }),
        image_url: v.string({ max: 2048, label: 'URL ảnh' }),
    },
});
const postUpdate = validate({
    params: { id: v.id({ label: 'id bài viết' }) },
    body: {
        description: v.string({ max: 5000, label: 'mô tả' }),
        content: v.string({ max: 50000, label: 'nội dung' }),
    },
});

// ---- Lời mời / phân quyền ----
const createInvitation = validate({
    body: {
        email: v.string({ max: EMAIL_MAX, label: 'email', message: 'Email khong hop le.' }),
        role: v.string({ max: 20, label: 'vai trò' }),
    },
});
const updateAccountAccess = validate({
    params: { id: v.id({ label: 'account_id', message: 'account_id không hợp lệ' }) },
    body: {
        email: v.string({ max: EMAIL_MAX, label: 'email' }),
        password: password({ trim: false }),
        role_id: v.id({ label: 'vai trò' }),
    },
});

// ---- Công việc (task) ----
const taskText = {
    description: v.string({ max: 5000, label: 'mô tả' }),
    due_date: v.string({ max: 40, label: 'hạn hoàn thành' }),
};
const assignTask = validate({
    body: {
        title: v.string({ required: true, max: 255, label: 'tiêu đề', message: 'Tiêu đề công việc là bắt buộc' }),
        ...taskText,
        event_id: nullableId('sự kiện'),
        member_account_ids: v.ids({ max: 1000, label: 'danh sách thành viên' }),
    },
});
const createEventTask = validate({
    params: { eventId: v.id({ label: 'event_id', message: 'event_id không hợp lệ' }) },
    body: {
        title: v.string({ required: true, max: 255, label: 'tiêu đề', message: 'Tiêu đề công việc là bắt buộc' }),
        ...taskText,
        member_account_ids: v.ids({ max: 1000, label: 'danh sách thành viên' }),
    },
});
const bulkAssignTasks = validate({
    body: {
        event_id: nullableId('sự kiện'),
        tasks: v.array(
            v.object({
                title: v.string({ max: 255, label: 'tiêu đề' }),
                ...taskText,
                member_account_ids: v.ids({ max: 1000, label: 'danh sách thành viên' }),
                member_ids: v.ids({ max: 1000, label: 'danh sách thành viên' }),
            }),
            { max: 50, label: 'danh sách công việc', message: 'Không được giao quá 50 công việc trong một lần' }
        ),
    },
});
const updateAssignedTask = validate({
    params: { id: v.id({ label: 'ID công việc', message: 'ID công việc không hợp lệ' }) },
    body: {
        title: v.string({ required: true, max: 255, label: 'tên công việc', message: 'Tên công việc không được để trống' }),
        ...taskText,
        clan_id: nullableId('dòng họ'),
    },
});
const taskIdParam = validate({
    params: { id: v.id({ label: 'ID công việc', message: 'ID công việc không hợp lệ' }) },
});
const updateTaskStatus = validate({
    params: { id: v.id({ label: 'ID công việc', message: 'ID công việc không hợp lệ' }) },
    body: { status: v.enum(['in_progress', 'completed'], { required: true, label: 'trạng thái', message: 'Trạng thái không hợp lệ' }) },
});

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
        hometown: name('quê quán', 255),
        generation: v.int({ min: 0, max: 1000, label: 'đời' }),
    },
});
const updateMyProfile = validate({
    body: {
        full_name: name('họ và tên', 150),
        display_name: name('họ và tên', 150),
        gender: v.string({ max: 20, label: 'giới tính' }),
        birth_date: v.string({ max: 32, label: 'ngày sinh' }),
        phone: name('số điện thoại', 30),
        address: name('địa chỉ', 255),
        hometown: name('quê quán', 255),
        bio: v.string({ max: 5000, label: 'tiểu sử' }),
        avatar_url: v.string({ max: 500000, label: 'ảnh đại diện' }), // có thể là data URL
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

// ---- AI soạn tiểu sử / lời tưởng niệm ----
const biographyDraft = validate({
    params: { id: v.id({ label: 'ID người', message: 'ID người không hợp lệ.' }) },
    body: {
        purpose: v.enum(['biography', 'memorial'], { label: 'mục đích' }),
        tone: v.enum(['formal', 'warm'], { label: 'giọng văn' }),
        length: v.enum(['short', 'medium'], { label: 'độ dài' }),
        language: v.enum(['vi', 'en'], { label: 'ngôn ngữ' }),
    },
});

// ---- Đăng nhập mạng xã hội ----
const oauthExchange = validate({
    body: { code: v.string({ required: true, max: 100, label: 'mã đăng nhập', message: 'Mã đăng nhập không hợp lệ hoặc đã hết hạn.' }) },
});

// ---- Dòng họ ----
const updateClanInfo = validate({
    body: {
        clan_name: v.string({ required: true, max: 255, label: 'tên dòng họ', message: 'Tên dòng họ không được để trống' }),
        history: v.string({ max: 50000, label: 'lịch sử' }),
        hall_address: v.string({ max: 500, label: 'địa chỉ nhà thờ họ' }),
        clan_id: v.id({ label: 'dòng họ' }),
    },
});
const registerClan = validate({
    body: {
        clan_name: v.string({ required: true, max: 255, label: 'tên dòng họ', message: 'Thiếu tên dòng họ (clan_name)' }),
        chief_account_id: v.id({ required: true, label: 'chief_account_id', message: 'Thiếu id trưởng họ (chief_account_id) hoặc không hợp lệ' }),
    },
});
const registerClanWithManager = validate({
    body: {
        clan_name: v.string({ required: true, max: 255, label: 'tên dòng họ', message: 'Thiếu tên dòng họ' }),
        email: v.string({ required: true, max: EMAIL_MAX, label: 'email', message: 'Thiếu email' }),
        password: password({ required: true, message: 'Thiếu mật khẩu' }),
        display_name: v.string({ required: true, max: 150, label: 'tên hiển thị', message: 'Thiếu tên hiển thị' }),
        first_name: name('tên'),
        middle_name: name('tên đệm'),
        surname: name('họ'),
        birth_date: v.string({ max: 32, label: 'ngày sinh' }),
        gender: v.string({ max: 20, label: 'giới tính' }),
        hometown: name('quê quán', 255),
    },
});

// ---- Tài khoản (admin, trừ đổi vai trò) ----
const adminCreateAccount = validate({
    body: {
        email: v.string({ max: EMAIL_MAX, label: 'email' }),
        password: password(),
        role_id: v.int({ min: 0, label: 'vai trò' }),
        status: v.string({ max: 20, label: 'trạng thái' }),
        display_name: name('tên hiển thị', 150),
        first_name: name('tên'),
        middle_name: name('tên đệm'),
        surname: name('họ'),
        clan_id: nullableId('ID dòng họ'),
    },
});
const adminCreateManager = validate({
    body: {
        email: v.string({ max: EMAIL_MAX, label: 'email' }),
        password: password(),
        surname: name('họ'),
        middle_name: name('tên đệm'),
        first_name: name('tên'),
        gender: v.string({ max: 20, label: 'giới tính' }),
        birth_date: v.string({ max: 32, label: 'ngày sinh' }),
        hometown: name('quê quán', 255),
        generation: v.int({ min: 0, max: 1000, label: 'đời' }),
        clan_id: v.id({ required: true, label: 'clan_id', message: 'Cần clan_id (dòng họ) hợp lệ' }),
    },
});
const adminDeleteAccount = validate({
    params: { id: v.id({ label: 'account_id', message: 'account_id không hợp lệ' }) },
});

// ---- Lưu trữ thành viên ----
const archiveMember = validate({
    params: { id: v.id({ label: 'account_id', message: 'account_id không hợp lệ' }) },
    body: { reason: v.string({ max: 1000, label: 'lý do' }) },
});
const restoreArchivedMember = validate({
    params: { id: v.id({ label: 'archive_id', message: 'archive_id không hợp lệ' }) },
});

// ---- Lịch (calendar) ----
// Controller tự chuẩn hóa/cắt chuỗi và giữ thông báo lỗi cũ (rỗng, ngày sai...), nên ở đây chỉ chặn sai kiểu và quá cỡ.
const calendarEventBody = {
    title: v.string({ max: 1000, label: 'tên lịch' }),
    date: v.string({ max: 40, label: 'ngày lịch' }),
    event_date: v.string({ max: 40, label: 'ngày lịch' }),
    time: v.string({ max: 40, label: 'giờ' }),
    event_time: v.string({ max: 40, label: 'giờ' }),
    type: v.string({ max: 50, label: 'loại lịch' }),
    note: v.string({ max: 5000, label: 'ghi chú' }),
    visibility: v.string({ max: 20, label: 'phạm vi' }),
    scope: v.string({ max: 20, label: 'phạm vi' }),
    reminder_days: v.number({ min: -1000, max: 1000, label: 'số ngày nhắc' }),
    reminderDays: v.number({ min: -1000, max: 1000, label: 'số ngày nhắc' }),
    person_id: nullableId('người được gắn'),
    personId: nullableId('người được gắn'),
    repeat_yearly: v.boolean({ label: 'lặp hằng năm' }),
    repeatYearly: v.boolean({ label: 'lặp hằng năm' }),
};
const calendarEventId = { id: v.id({ label: 'ID lịch', message: 'ID lịch không hợp lệ.' }) };
const createCalendarEvent = validate({ body: calendarEventBody });
const updateCalendarEvent = validate({ params: calendarEventId, body: calendarEventBody });
const deleteCalendarEvent = validate({ params: calendarEventId });

const generatePostDraft = validate({
    body: {
        idea: v.string({ max: 1000, label: 'ý tưởng' }),
        event_id: v.string({ max: 80, pattern: /^[A-Za-z0-9_-]+$/, label: 'sự kiện' }),
        kind: v.enum(['meeting', 'anniversary', 'celebration', 'general'], { label: 'loại bài' }),
        tone: v.enum(['formal', 'friendly'], { label: 'giọng văn' }),
    },
});

const generateFundSummary = validate({
    body: {
        period: v.enum(['month', 'quarter', 'year'], { required: true, label: 'kỳ tóm tắt' }),
        from: v.date({ label: 'từ ngày' }),
        to: v.date({ label: 'đến ngày' }),
        clan_id: v.id({ label: 'ID dòng họ' }),
    },
});

const dismissDuplicate = validate({
    body: {
        person_a_id: v.id({ required: true, label: 'người thứ nhất' }),
        person_b_id: v.id({ required: true, label: 'người thứ hai' }),
    },
});

// ---- Nội dung trang chủ do admin quản lý (chỉ văn bản thuần; URL chỉ http(s) hoặc đường dẫn nội bộ "/...") ----
const LANDING_SECTION_KEYS = [
    'hero', 'about', 'features', 'stats', 'news', 'guide',
    'demo', 'benefits', 'benefits_why', 'news_latest', 'news_categories', 'news_subscribe',
    'guide_videos', 'faq', 'footer', 'footer_contact', 'footer_links', 'footer_social',
];
const LANDING_URL_RE = /^(https?:\/\/[^\s<>"']+|\/(?!\/)[^\s<>"']*)$/i;
const landingText = (label, max) => v.string({ max, label });
const landingUrl = (label) => v.string({ max: 1000, pattern: LANDING_URL_RE, label, message: `${label} chỉ nhận http(s):// hoặc đường dẫn bắt đầu bằng "/".` });
const landingBilingual = (field, label, max) => ({
    [`${field}_vi`]: landingText(`${label} (VI)`, max),
    [`${field}_en`]: landingText(`${label} (EN)`, max),
});
const landingSectionShape = () => ({
    ...landingBilingual('tag', 'nhãn', 255),
    ...landingBilingual('title', 'tiêu đề', 500),
    ...landingBilingual('body', 'nội dung', 5000),
    ...landingBilingual('quote', 'trích dẫn', 1000),
    image_url: landingUrl('ảnh'),
    is_visible: v.boolean({ label: 'hiển thị' }),
    sort_order: v.int({ min: 0, max: 100000, label: 'thứ tự' }),
});
const landingItemShape = () => ({
    ...landingBilingual('title', 'tiêu đề', 500),
    ...landingBilingual('body', 'nội dung', 3000),
    ...landingBilingual('meta', 'giá trị/ngày', 255),
    ...landingBilingual('link_label', 'nhãn liên kết', 255),
    ...landingBilingual('content', 'nội dung chi tiết', 20000),
    image_url: landingUrl('ảnh'),
    link_url: landingUrl('liên kết'),
    icon: v.string({ max: 60, pattern: /^[a-z0-9_]+$/i, label: 'biểu tượng' }),
    is_visible: v.boolean({ label: 'hiển thị' }),
    sort_order: v.int({ min: 0, max: 100000, label: 'thứ tự' }),
});
const landingKeyParam = () => ({ key: v.enum(LANDING_SECTION_KEYS, { required: true, label: 'mục trang chủ' }) });

const landingSectionKey = validate({ params: landingKeyParam() });
const landingSection = validate({ params: landingKeyParam(), body: landingSectionShape() });
const landingReorderSections = validate({
    body: { keys: v.array(v.enum(LANDING_SECTION_KEYS), { required: true, min: 1, max: LANDING_SECTION_KEYS.length, label: 'danh sách mục' }) },
});
const landingItemCreate = validate({ params: landingKeyParam(), body: landingItemShape() });
const landingItemUpdate = validate({ params: { id: v.id({ required: true, label: 'ID mục' }) }, body: landingItemShape() });
const landingItemId = validate({ params: { id: v.id({ required: true, label: 'ID mục' }) } });
const landingReorderItems = validate({
    params: landingKeyParam(),
    body: { ids: v.array(v.id(), { required: true, max: 100, label: 'danh sách mục' }) },
});
const landingSeed = validate({
    body: {
        overwrite: v.boolean({ label: 'ghi đè' }),
        sections: v.array(
            v.object({
                section_key: v.enum(LANDING_SECTION_KEYS, { required: true, label: 'mục trang chủ' }),
                ...landingSectionShape(),
                items: v.array(v.object(landingItemShape()), { max: 50, label: 'danh sách mục con' }),
            }),
            { required: true, min: 1, max: LANDING_SECTION_KEYS.length, label: 'danh sách mục' }
        ),
    },
});

module.exports = { gedcomCommit: require('./gedcomCommit'), ...require('./managerSchemas'), ...require('./accountSchemas'), ...require('./aiSchemas'), ...require('./treeSchemas'), ...require('./adminSchemas'),
    landingSectionKey, landingSection, landingReorderSections, landingItemCreate, landingItemUpdate, landingItemId, landingReorderItems, landingSeed,
    generatePostDraft, generateFundSummary, dismissDuplicate,
    createCalendarEvent, updateCalendarEvent, deleteCalendarEvent,
    assignTask, createEventTask, bulkAssignTasks, updateAssignedTask, taskIdParam, updateTaskStatus,
    createFamilyMemory, updateFamilyMemory, updateMemberProfile, updateMyProfile, setCurrentPerson,
    updateClanInfo, registerClan, registerClanWithManager,
    adminCreateAccount, adminCreateManager, adminDeleteAccount, archiveMember, restoreArchivedMember,
    register, login, forgotPassword, resetPassword, oauthExchange, biographyDraft,
    createPerson, updatePerson, linkRelations, createFamily, updateFamily, addFamilyChild,
    fundIncome, fundExpense, fundReportPayment,
    postComment, postCreate, postUpdate,
    createInvitation, updateAccountAccess,
};
