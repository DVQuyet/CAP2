// Đọc danh sách con (id, thứ tự, loại con) từ body các API quan hệ; hàm thuần.
const { parseNullableId } = require('../manager/common.service');

const normalizeChildPersonId = (value) => {
    if (value && typeof value === 'object') {
        return parseNullableId(value.person_id ?? value.id);
    }
    return parseNullableId(value);
};

const normalizeChildMap = (value, readItem) => {
    const map = new Map();
    if (!value) return map;
    if (Array.isArray(value)) {
        value.forEach((item) => {
            if (!item || typeof item !== 'object') return;
            const personId = normalizeChildPersonId(item);
            const entry = readItem(item);
            if (personId && entry !== undefined) map.set(personId, entry);
        });
        return map;
    }
    if (typeof value === 'object') {
        Object.entries(value).forEach(([key, raw]) => {
            const personId = parseNullableId(key);
            const entry = readItem(raw);
            if (personId && entry !== undefined) map.set(personId, entry);
        });
    }
    return map;
};

const readOrder = (item) => {
    const raw = item && typeof item === 'object' ? item.sort_order ?? item.child_order ?? item.order : item;
    const order = Number(raw);
    return Number.isFinite(order) ? Math.max(0, Math.round(order)) : undefined;
};

const readChildType = (item) => {
    const raw = item && typeof item === 'object' ? item.child_type ?? item.childType : item;
    return raw ? String(raw) : undefined;
};

const normalizeChildRelationItems = (childrenValue, orderValue, typeValue) => {
    const orderMap = normalizeChildMap(orderValue, readOrder);
    const typeMap = normalizeChildMap(typeValue, readChildType);
    const values = Array.isArray(childrenValue)
        ? childrenValue
        : typeof childrenValue === 'string'
            ? childrenValue.split(',').map((item) => item.trim()).filter(Boolean)
            : childrenValue === undefined || childrenValue === null || childrenValue === ''
                ? []
                : [childrenValue];
    const seen = new Set();
    const items = [];

    values.forEach((item, index) => {
        const personId = normalizeChildPersonId(item);
        if (!personId || seen.has(personId)) return;
        seen.add(personId);
        const itemOrder = item && typeof item === 'object' ? readOrder(item) : undefined;
        const itemType = item && typeof item === 'object' ? readChildType(item) : undefined;
        items.push({
            person_id: personId,
            sort_order: itemOrder ?? orderMap.get(personId) ?? index + 1,
            child_type: itemType ?? typeMap.get(personId),
        });
    });

    return items;
};

const hasDuplicateChildRelationItems = (childrenValue) => {
    const values = Array.isArray(childrenValue)
        ? childrenValue
        : typeof childrenValue === 'string'
            ? childrenValue.split(',').map((item) => item.trim()).filter(Boolean)
            : childrenValue === undefined || childrenValue === null || childrenValue === ''
                ? []
                : [childrenValue];
    const ids = values.map(normalizeChildPersonId).filter(Boolean);
    return new Set(ids).size !== ids.length;
};

module.exports = { normalizeChildRelationItems, hasDuplicateChildRelationItems };
