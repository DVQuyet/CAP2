// Nội dung trang chủ công khai do admin quản lý.
// Mô hình: bảng landing_sections (mỗi mục trang chủ tối đa 1 dòng) + landing_items (danh sách trong mục).
// Chưa có dòng nào => API công khai trả null và giao diện dùng nội dung i18n mặc định (trang không đổi).
// Mục đã có dòng => chữ trống trong DB vẫn lấy mặc định i18n; danh sách chỉ lấy từ DB khi items_custom = 1.
const repository = require('./siteContent.repository');
const { createCache } = require('../../platform/cache');
const {
    SECTION_KEYS, SECTION_TEXT_FIELDS, ITEM_TEXT_FIELDS, NEWS_SECTION_KEY, SOCIAL_ICONS,
    bool, isSafeUrl, isHttpsUrl, isAllowedVideoUrl, LandingValidationError,
    sanitizePlainText, sanitizeUrl, assertItemRules, pickSectionFields, pickItemFields,
} = require('./siteContent.fields');
const { mapSectionAdmin, mapSectionPublic, mapItemPublic } = require('./siteContent.mapper');
const {
    isMissingTable, isMissingColumn, MISSING_COLUMN_MESSAGE, ensureLandingSchema,
    loadAll, withContentFallback, ensureSectionRow, insertItem,
} = repository;

const CACHE_TTL_MS = 60 * 1000;

// ---- Bộ nhớ đệm ngắn cho GET công khai, xóa mỗi khi admin ghi ----
const cache = createCache('siteContent.landing', { max: 10, ttlMs: CACHE_TTL_MS });
const invalidateLandingCache = () => cache.clear();

// Trả null khi chưa có gì (hoặc chưa migrate): giao diện dùng mặc định.
async function getPublicLanding(lang = 'vi') {
    const language = lang === 'en' ? 'en' : 'vi';
    const hit = cache.get(language);
    if (hit) return hit.value;

    let value = null;
    try {
        const { sections, grouped } = await loadAll({ forPublic: true });
        if (sections.length) {
            value = { sections: {}, order: [] };
            for (const row of sections) {
                value.sections[row.section_key] = mapSectionPublic(row, grouped.get(row.id) || [], language);
                value.order.push(row.section_key);
            }
        }
    } catch (error) {
        if (!isMissingTable(error)) throw error;
        value = null;
    }
    cache.set(language, { value });
    return value;
}

// Chi tiết một bài tin: chỉ khi mục Tin tức đang hiện, đã tùy chỉnh danh sách (items_custom) và bài đang hiện. Không thì null (404).
async function getPublicNewsItem(id, lang = 'vi') {
    const language = lang === 'en' ? 'en' : 'vi';
    let item;
    let section;
    try {
        const [items] = await repository.findItem(id);
        item = items[0];
        if (!item || !bool(item.is_visible)) return null;
        const [sections] = await repository.findNewsSection(item.section_id);
        section = sections[0];
    } catch (error) {
        if (isMissingTable(error)) return null;
        throw error;
    }
    if (!section || section.section_key !== NEWS_SECTION_KEY || !bool(section.is_visible) || !bool(section.items_custom)) return null;
    const base = mapItemPublic(item, language);
    return { ...base, content: item[`content_${language}`] || item.content_vi || '' };
}

async function getAdminLanding() {
    try {
        const { sections, grouped } = await loadAll();
        return { tableMissing: false, sections: sections.map((s) => mapSectionAdmin(s, grouped.get(s.id) || [])) };
    } catch (error) {
        if (isMissingTable(error)) return { tableMissing: true, sections: [] };
        throw error;
    }
}

async function updateSection(key, input, accountId) {
    const fields = pickSectionFields(input);
    const sectionId = await ensureSectionRow(key, accountId);
    await repository.writeSection(sectionId, fields, accountId);
    invalidateLandingCache();
    return sectionId;
}

async function reorderSections(keys, accountId) {
    for (let i = 0; i < keys.length; i += 1) {
        const sectionId = await ensureSectionRow(keys[i], accountId);
        await repository.setSectionOrder(sectionId, (i + 1) * 10, accountId);
    }
    invalidateLandingCache();
}

// "Khôi phục mặc định": xóa toàn bộ ghi đè của mục; giao diện quay lại i18n.
async function resetSection(key) {
    const [rows] = await repository.findSectionId(key);
    if (!rows.length) return false;
    await repository.deleteSection(rows[0].id);
    invalidateLandingCache();
    return true;
}

async function createItem(key, input, accountId) {
    const fields = pickItemFields(input);
    assertItemRules(key, fields);
    const sectionId = await ensureSectionRow(key, accountId);
    let sortOrder = fields.sort_order;
    if (sortOrder === undefined) {
        const [rows] = await repository.findMaxOrder(sectionId);
        sortOrder = Number(rows[0]?.max_order || 0) + 10;
    }
    const id = await withContentFallback(fields, (f) => insertItem(sectionId, f, sortOrder));
    await repository.markItemsCustom(sectionId, accountId);
    invalidateLandingCache();
    return id;
}

async function updateItem(itemId, input, accountId) {
    const fields = pickItemFields(input);
    const [rows] = await repository.findItemSection(itemId);
    if (!rows.length) return false;
    const [owner] = await repository.findSectionKey(rows[0].section_id);
    assertItemRules(owner[0] && owner[0].section_key, fields);
    if (Object.keys(fields).length) {
        await withContentFallback(fields, (f) => repository.writeItem(itemId, f));
    }
    await repository.markItemsCustom(rows[0].section_id, accountId);
    invalidateLandingCache();
    return true;
}

async function deleteItem(itemId, accountId) {
    const [rows] = await repository.findItemSection(itemId);
    if (!rows.length) return false;
    await repository.deleteItem(itemId);
    // Xóa hết mục vẫn là chủ ý của admin: giữ items_custom = 1 để danh sách rỗng, không quay về mặc định.
    await repository.markItemsCustom(rows[0].section_id, accountId);
    invalidateLandingCache();
    return true;
}

// ids: thứ tự mới của các mục trong cùng một section; id lạ/không thuộc section bị bỏ qua.
async function reorderItems(key, ids, accountId) {
    const [sections] = await repository.findSectionId(key);
    if (!sections.length) return false;
    const sectionId = sections[0].id;
    const [existing] = await repository.listItemIds(sectionId);
    const valid = new Set(existing.map((r) => Number(r.id)));
    const ordered = [...new Set(ids.map(Number))].filter((id) => valid.has(id));
    for (let i = 0; i < ordered.length; i += 1) {
        await repository.setItemOrder(sectionId, ordered[i], (i + 1) * 10);
    }
    await repository.markItemsCustom(sectionId, accountId);
    invalidateLandingCache();
    return true;
}

// "Lấy nội dung hiện tại": nhận nội dung mặc định (do giao diện dựng từ i18n vi/en) và ghi vào DB cho các mục chưa có.
// overwrite=true thay thế mục đã có. Trả danh sách mục đã tạo/bỏ qua.
async function seedSections(sections, { overwrite = false, accountId = null } = {}) {
    for (const input of sections) {
        for (const item of Array.isArray(input.items) ? input.items : []) assertItemRules(input.section_key, pickItemFields(item));
    }
    const conn = await repository.getConnection();
    const seeded = [];
    const skipped = [];
    try {
        await conn.beginTransaction();
        for (const input of sections) {
            const key = input.section_key;
            const [existing] = await repository.findSectionId(key, conn);
            if (existing.length) {
                if (!overwrite) { skipped.push(key); continue; }
                await repository.deleteSection(existing[0].id, conn);
            }
            const fields = pickSectionFields(input);
            const items = Array.isArray(input.items) ? input.items : [];
            const [result] = await repository.insertSection(conn, key, fields, items, accountId);
            for (let i = 0; i < items.length; i += 1) {
                await withContentFallback(pickItemFields(items[i]), (f) => insertItem(result.insertId, f, (i + 1) * 10, conn));
            }
            seeded.push(key);
        }
        await conn.commit();
    } catch (error) {
        await conn.rollback();
        throw error;
    } finally {
        conn.release();
    }
    invalidateLandingCache();
    return { seeded, skipped };
}

module.exports = {
    SECTION_KEYS,
    SECTION_TEXT_FIELDS,
    ITEM_TEXT_FIELDS,
    CACHE_TTL_MS,
    isMissingTable,
    isSafeUrl,
    isHttpsUrl,
    isAllowedVideoUrl,
    isMissingColumn,
    MISSING_COLUMN_MESSAGE,
    LandingValidationError,
    SOCIAL_ICONS,
    getPublicNewsItem,
    sanitizePlainText,
    sanitizeUrl,
    invalidateLandingCache,
    ensureLandingSchema,
    getPublicLanding,
    getAdminLanding,
    updateSection,
    reorderSections,
    resetSection,
    createItem,
    updateItem,
    deleteItem,
    reorderItems,
    seedSections,
};
