const { bool, SECTION_TEXT_FIELDS, sectionTextColumns, itemTextColumns } = require('./siteContent.fields');

function mapItemAdmin(row) {
    const out = {
        id: row.id,
        section_id: row.section_id,
        sort_order: row.sort_order,
        is_visible: bool(row.is_visible),
        image_url: row.image_url || '',
        link_url: row.link_url || '',
        icon: row.icon || '',
    };
    itemTextColumns.forEach((c) => { out[c] = row[c] || ''; });
    return out;
}

function mapSectionAdmin(row, items) {
    const out = {
        id: row.id,
        section_key: row.section_key,
        sort_order: row.sort_order,
        is_visible: bool(row.is_visible),
        items_custom: bool(row.items_custom),
        image_url: row.image_url || '',
        updated_by: row.updated_by ?? null,
        updated_at: row.updated_at || null,
        items: items.map(mapItemAdmin),
    };
    sectionTextColumns.forEach((c) => { out[c] = row[c] || ''; });
    return out;
}

// Chữ theo ngôn ngữ: mục -> thiếu bản dịch thì dùng tiếng Việt; chữ cấp mục -> để trống cho giao diện lấy i18n mặc định.
function mapItemPublic(row, lang) {
    const pick = (f) => row[`${f}_${lang}`] || row[`${f}_vi`] || '';
    return {
        id: row.id,
        title: pick('title'),
        body: pick('body'),
        meta: pick('meta'),
        link_label: pick('link_label'),
        image_url: row.image_url || '',
        link_url: row.link_url || '',
        icon: row.icon || '',
        // Bài tin có nội dung chi tiết (nội dung dài chỉ trả ở endpoint chi tiết).
        has_content: Boolean(row.has_content ?? (row.content_vi || row.content_en)),
    };
}

function mapSectionPublic(row, items, lang) {
    if (!bool(row.is_visible)) {
        return { section_key: row.section_key, sort_order: row.sort_order, visible: false };
    }
    const out = {
        section_key: row.section_key,
        sort_order: row.sort_order,
        visible: true,
        image_url: row.image_url || '',
        items_custom: bool(row.items_custom),
        items: bool(row.items_custom) ? items.filter((i) => bool(i.is_visible)).map((i) => mapItemPublic(i, lang)) : [],
    };
    SECTION_TEXT_FIELDS.forEach((f) => { out[f] = row[`${f}_${lang}`] || ''; });
    return out;
}

module.exports = { mapSectionAdmin, mapSectionPublic, mapItemPublic };
