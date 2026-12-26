// Schema các route ghi vị trí trên cây và xóa người (dùng chung cho /api/... và /api/manager/...).
// Chỉ chặn sai kiểu và quá cỡ; giao diện gửi kèm cả hồ sơ người nên trường lạ đi qua nguyên vẹn.
const { validate, v } = require('./validate');

const LAYOUT_NODES_MAX = 20000;
const COORDINATE_MAX = 1000000000; // people.tree_x/tree_y là INT
const nullableId = (label) => v.int({ min: 0, label });
const coordinate = (label, options) => v.number({ min: -COORDINATE_MAX, max: COORDINATE_MAX, label, ...options });
const personId = { id: v.id({ required: true, label: 'person_id', message: 'person_id không hợp lệ' }) };

const layoutNodes = () => v.array(
    v.object({
        person_id: nullableId('person_id'),
        id: nullableId('id'),
        tree_x: coordinate('tree_x'),
        tree_y: coordinate('tree_y'),
        display_order: coordinate('thứ tự'),
    }),
    { max: LAYOUT_NODES_MAX, label: 'danh sách vị trí' }
);
const settings = (label) => v.object({}, { label });
const layoutSettings = {
    line_routes: settings('đường nối'), lineRoutes: settings('đường nối'),
    card_sizes: settings('cỡ thẻ'), cardSizes: settings('cỡ thẻ'),
    tree_style: settings('kiểu cây'), treeStyle: settings('kiểu cây'),
};

const layoutBody = {
    clan_id: nullableId('dòng họ'),
    client_layout_id: v.string({ max: 255, label: 'client_layout_id' }),
    positions: layoutNodes(),
    people: layoutNodes(),
    ...layoutSettings,
};
const saveTreeLayout = validate({ body: layoutBody });
const saveClanTreeLayout = validate({
    params: { clanId: v.id({ required: true, label: 'clanId', message: 'clan_id không hợp lệ' }) },
    body: layoutBody,
});
// Thiếu tọa độ thì từ chối: trước đây ô trống được hiểu là 0 và kéo người đó về góc cây.
const movePerson = validate({
    params: personId,
    body: {
        tree_x: coordinate('tree_x', { required: true }),
        tree_y: coordinate('tree_y', { required: true }),
        display_order: coordinate('thứ tự'),
    },
});
const deletePerson = validate({ params: personId });

module.exports = { layoutNodes, saveTreeLayout, saveClanTreeLayout, movePerson, deletePerson };
