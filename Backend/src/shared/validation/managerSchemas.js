// Schema các route ghi của khu quản lý (/api/manager/*), tách khỏi schemas.js để file đó không dài thêm.
// Chỉ chặn sai kiểu và quá cỡ; controller giữ kiểm tra nghiệp vụ và thông báo cũ, trường lạ đi qua nguyên vẹn.
const { validate, v } = require('./validate');

const MONEY_MAX = 1000000000000;
const text = (label, max = 255) => v.string({ max, label });
const nullableId = (label) => v.int({ min: 0, label });
const secret = (label) => v.string({ trim: false, codePoints: true, max: 128, label });
const money = (label) => v.number({ min: 0, max: MONEY_MAX, label, message: `${label} không hợp lệ.` });
const idParam = (label) => ({ id: v.id({ required: true, label, message: `${label} không hợp lệ` }) });

// ---- Thành viên và quan hệ ----
const personFields = {
    email: text('email', 254),
    surname: text('họ', 100),
    middle_name: text('tên đệm', 100),
    first_name: text('tên', 100),
    gender: text('giới tính', 20),
    birth_date: text('ngày sinh', 32),
    hometown: text('quê quán'),
    generation: text('đời', 20), // controller tự ép số, sai thì dùng giá trị cũ
    clan_id: nullableId('dòng họ'),
};
// children_ids không khai ở đây: giao diện gửi chuỗi "1, 2", client khác gửi mảng.
const relationFields = {
    parent_father_id: nullableId('id cha'),
    parent_mother_id: nullableId('id mẹ'),
    family_id: nullableId('gia đình'),
    spouse_id: nullableId('vợ/chồng'),
    marriage_date: text('ngày cưới', 32),
    ended_at: text('ngày kết thúc', 32),
    relationship_status: text('tình trạng hôn nhân', 50),
    relation_note: text('ghi chú quan hệ', 5000),
    historicalOverrideReason: text('lý do lưu', 5000),
    override_source_type: text('nguồn dữ liệu', 50),
    override_source_note: text('ghi chú nguồn', 5000),
};
const createManagedMember = validate({ body: { ...personFields, password: secret('mật khẩu') } });
const updateManagedMember = validate({
    params: idParam('account_id'),
    body: {
        ...personFields,
        ...relationFields,
        status: text('trạng thái', 20),
        role_id: nullableId('vai trò'),
        new_password: secret('mật khẩu mới'),
        death_date: text('ngày mất', 32),
        branch: text('chi', 20),
        address: text('địa chỉ', 1000),
        phone: text('số điện thoại', 30),
        people_email: text('email liên hệ', 254),
        zalo: text('zalo', 50),
        facebook: text('facebook'),
        avatar_url: text('ảnh đại diện', 65535),
        bio: text('tiểu sử', 20000),
        note: text('ghi chú', 20000),
    },
});
const updateManagedRelations = validate({
    params: idParam('account_id'),
    body: { mode: text('mode', 20), ...relationFields },
});
const createTreeEditKeys = validate({
    body: {
        member_account_id: nullableId('thành viên'),
        member_account_ids: v.ids({ max: 1000, label: 'danh sách thành viên' }),
        member_ids: v.ids({ max: 1000, label: 'danh sách thành viên' }),
    },
});
const archivedMemberId = validate({ params: idParam('archive_id') });

// ---- Duyệt / từ chối ----
const approveItem = validate({ params: idParam('ID') });
// Bài viết và hồ sơ lưu lý do ở cột VARCHAR(255); kỷ niệm lưu TEXT, tài khoản chỉ gửi thông báo.
const rejectItem = validate({ params: idParam('ID'), body: { reason: text('lý do') } });
const rejectWithLongReason = validate({ params: idParam('ID'), body: { reason: text('lý do', 1000) } });

// ---- Sự kiện ----
const eventDate = () => text('ngày sự kiện', 40);
const eventFields = {
    title: text('tên sự kiện'),
    description: text('mô tả', 10000),
    start_date: eventDate(),
    end_date: eventDate(),
    event_date: eventDate(),
    startDate: eventDate(),
    endDate: eventDate(),
    eventDate: eventDate(),
    event_start_date: eventDate(),
    event_end_date: eventDate(),
    clan_id: nullableId('dòng họ'),
};
const createManagerEvent = validate({ body: eventFields });
const updateManagerEvent = validate({ params: idParam('ID sự kiện'), body: eventFields });
const deleteManagerEvent = validate({ params: idParam('ID sự kiện'), body: { clan_id: nullableId('dòng họ') } });

// ---- Cây ----
const layoutNodes = () => v.array(
    v.object({
        person_id: nullableId('person_id'),
        id: nullableId('id'),
        tree_x: v.number({ label: 'tree_x' }),
        tree_y: v.number({ label: 'tree_y' }),
    }),
    { max: 20000, label: 'danh sách vị trí' }
);
const saveTreeLayoutBatch = validate({
    body: {
        clan_id: nullableId('dòng họ'),
        client_layout_id: text('client_layout_id'),
        nodes: layoutNodes(),
        positions: layoutNodes(),
        line_routes: v.object({}, { label: 'đường nối' }),
        card_sizes: v.object({}, { label: 'cỡ thẻ' }),
        tree_style: v.object({}, { label: 'kiểu cây' }),
    },
});
const recomputeGenerations = validate({ body: { clan_id: nullableId('dòng họ') } });
const updateGenealogyPolicy = validate({
    body: { clan_id: nullableId('dòng họ'), policy: v.object({}, { label: 'cài đặt gia phả' }) },
});

// Trường chữ đi kèm file GEDCOM (sau multer); giữ dạng chuỗi vì controller kiểm clan_id theo chuỗi.
const gedcomPreview = validate({ body: { clan_id: text('mã dòng họ', 20) } });

// ---- Quỹ ----
const createCampaign = validate({
    body: {
        name: text('tên đợt thu'),
        description: text('mô tả', 10000),
        target_goal: money('Mục tiêu'),
        year: v.int({ label: 'năm', message: 'Năm của đợt thu không hợp lệ.' }),
        amount_per_member: money('Mức đóng'),
        deadline: text('hạn chốt', 40),
        contribution_unit_definition: text('cách tính suất đóng', 50),
        bank_name: text('ngân hàng', 100),
        bank_account: text('số tài khoản', 50),
        bank_owner: text('chủ tài khoản', 100),
        qr_code_media_id: nullableId('ảnh QR'),
    },
});
const updateCampaign = validate({
    params: idParam('ID đợt thu'),
    body: {
        status: v.enum(['open', 'closed'], { label: 'trạng thái' }),
        amount_per_member: money('Mức đóng'),
        name: text('tên đợt thu'),
        deadline: text('hạn chốt', 40),
    },
});
const approveContribution = validate({
    body: {
        transaction_id: v.id({ required: true, label: 'khoản đóng góp' }),
        status: text('trạng thái', 20),
        manager_note: text('ghi chú', 5000),
    },
});

module.exports = {
    createManagedMember, updateManagedMember, updateManagedRelations, createTreeEditKeys, archivedMemberId,
    approveItem, rejectItem, rejectWithLongReason,
    createManagerEvent, updateManagerEvent, deleteManagerEvent,
    saveTreeLayoutBatch, recomputeGenerations, updateGenealogyPolicy, gedcomPreview,
    createCampaign, updateCampaign, approveContribution,
};
