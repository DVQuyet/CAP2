const db = require('../../config/db');
const { SECTION_KEYS, CONTENT_COLUMNS, itemTextColumns } = require('./siteContent.fields');

const isMissingTable = (error) => error && (error.code === 'ER_NO_SUCH_TABLE' || /doesn't exist/i.test(error.message || ''));
const isMissingColumn = (error) => error && (error.code === 'ER_BAD_FIELD_ERROR' || /unknown column/i.test(error.message || ''));
const MISSING_COLUMN_MESSAGE = 'Chưa có cột nội dung bài tin. Hãy chạy migration 2026_10_30_site_content_more.sql.';

async function ensureLandingSchema() {
    await db.query(`
        CREATE TABLE IF NOT EXISTS landing_sections (
            id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
            section_key VARCHAR(30) NOT NULL,
            sort_order INT NOT NULL DEFAULT 0,
            is_visible TINYINT(1) NOT NULL DEFAULT 1,
            items_custom TINYINT(1) NOT NULL DEFAULT 0,
            tag_vi VARCHAR(255) NULL, tag_en VARCHAR(255) NULL,
            title_vi VARCHAR(500) NULL, title_en VARCHAR(500) NULL,
            body_vi TEXT NULL, body_en TEXT NULL,
            quote_vi VARCHAR(1000) NULL, quote_en VARCHAR(1000) NULL,
            image_url VARCHAR(1000) NULL,
            updated_by INT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uk_landing_section_key (section_key)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await db.query(`
        CREATE TABLE IF NOT EXISTS landing_items (
            id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
            section_id INT NOT NULL,
            sort_order INT NOT NULL DEFAULT 0,
            is_visible TINYINT(1) NOT NULL DEFAULT 1,
            title_vi VARCHAR(500) NULL, title_en VARCHAR(500) NULL,
            body_vi TEXT NULL, body_en TEXT NULL,
            meta_vi VARCHAR(255) NULL, meta_en VARCHAR(255) NULL,
            link_label_vi VARCHAR(255) NULL, link_label_en VARCHAR(255) NULL,
            content_vi MEDIUMTEXT NULL, content_en MEDIUMTEXT NULL,
            image_url VARCHAR(1000) NULL,
            link_url VARCHAR(1000) NULL,
            icon VARCHAR(60) NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            KEY idx_landing_items_section (section_id, sort_order)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    // Bảng đã có từ đợt 11: thêm cột nội dung bài tin (bỏ qua nếu đã có).
    for (const column of CONTENT_COLUMNS) {
        try {
            await db.query(`ALTER TABLE landing_items ADD COLUMN ${column} MEDIUMTEXT NULL AFTER link_label_en`);
        } catch (error) {
            if (error.code !== 'ER_DUP_FIELDNAME') throw error;
        }
    }
}

function groupBySection(items) {
    const map = new Map();
    for (const item of items) {
        if (!map.has(item.section_id)) map.set(item.section_id, []);
        map.get(item.section_id).push(item);
    }
    return map;
}

const listItems = async (columns) => {
    const [items] = await db.query(`SELECT ${columns} FROM landing_items ORDER BY section_id ASC, sort_order ASC, id ASC`);
    return items;
};

// Trang chủ chỉ cần biết bài tin có nội dung chi tiết hay không, không tải cả bài (MEDIUMTEXT) về rồi bỏ.
const PUBLIC_ITEM_COLUMNS = [
    'id', 'section_id', 'sort_order', 'is_visible', 'image_url', 'link_url', 'icon',
    ...itemTextColumns.filter((column) => !CONTENT_COLUMNS.includes(column)),
    `(${CONTENT_COLUMNS.map((column) => `COALESCE(LENGTH(${column}), 0) > 0`).join(' OR ')}) AS has_content`,
].join(', ');

async function listPublicItems() {
    try {
        return await listItems(PUBLIC_ITEM_COLUMNS);
    } catch (error) {
        // DB chưa chạy migration thêm cột content_*.
        if (!isMissingColumn(error)) throw error;
        return listItems('*');
    }
}

async function loadAll({ forPublic = false } = {}) {
    const [sections] = await db.query('SELECT * FROM landing_sections ORDER BY sort_order ASC, id ASC');
    return { sections, grouped: groupBySection(await (forPublic ? listPublicItems() : listItems('*'))) };
}

function findItem(id) {
    return db.query('SELECT * FROM landing_items WHERE id = ? LIMIT 1', [id]);
}

function findNewsSection(sectionId) {
    return db.query('SELECT section_key, is_visible, items_custom FROM landing_sections WHERE id = ? LIMIT 1', [sectionId]);
}

// Chưa migrate cột content_*: nếu giá trị đang ghi đều rỗng thì ghi lại không có cột đó, còn không thì báo lỗi rõ ràng.
async function withContentFallback(fields, run) {
    try {
        return await run(fields);
    } catch (error) {
        if (!isMissingColumn(error) || !CONTENT_COLUMNS.some((c) => c in fields)) throw error;
        if (CONTENT_COLUMNS.some((c) => fields[c])) {
            const wrapped = new Error(MISSING_COLUMN_MESSAGE);
            wrapped.code = 'ER_BAD_FIELD_ERROR';
            wrapped.migrationMissing = true;
            throw wrapped;
        }
        const rest = { ...fields };
        CONTENT_COLUMNS.forEach((c) => delete rest[c]);
        return run(rest);
    }
}

const defaultSortOrder = (key) => (SECTION_KEYS.indexOf(key) + 1) * 10;

function findSectionId(key, executor = db) {
    return executor.query('SELECT id FROM landing_sections WHERE section_key = ? LIMIT 1', [key]);
}

// Tạo dòng mục nếu chưa có (giữ nguyên nếu đã có) rồi trả id.
async function ensureSectionRow(key, accountId) {
    await db.query(
        'INSERT IGNORE INTO landing_sections (section_key, sort_order, updated_by) VALUES (?, ?, ?)',
        [key, defaultSortOrder(key), accountId || null]
    );
    const [rows] = await findSectionId(key);
    return rows[0] ? rows[0].id : null;
}

function writeSection(sectionId, fields, accountId) {
    const columns = Object.keys(fields);
    const sets = [...columns.map((c) => `${c} = ?`), 'updated_by = ?'];
    return db.query(`UPDATE landing_sections SET ${sets.join(', ')} WHERE id = ?`, [...columns.map((c) => fields[c]), accountId || null, sectionId]);
}

function setSectionOrder(sectionId, sortOrder, accountId) {
    return db.query('UPDATE landing_sections SET sort_order = ?, updated_by = ? WHERE id = ?', [sortOrder, accountId || null, sectionId]);
}

async function deleteSection(sectionId, executor = db) {
    await executor.query('DELETE FROM landing_items WHERE section_id = ?', [sectionId]);
    await executor.query('DELETE FROM landing_sections WHERE id = ?', [sectionId]);
}

function insertSection(conn, key, fields, items, accountId) {
    const columns = ['section_key', 'sort_order', 'items_custom', 'updated_by', ...Object.keys(fields).filter((c) => c !== 'sort_order')];
    const values = [key, fields.sort_order ?? defaultSortOrder(key), items.length ? 1 : 0, accountId, ...columns.slice(4).map((c) => fields[c])];
    return conn.query(
        `INSERT INTO landing_sections (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
        values
    );
}

function markItemsCustom(sectionId, accountId) {
    return db.query('UPDATE landing_sections SET items_custom = 1, updated_by = ? WHERE id = ?', [accountId || null, sectionId]);
}

function findMaxOrder(sectionId) {
    return db.query('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM landing_items WHERE section_id = ?', [sectionId]);
}

function findItemSection(itemId) {
    return db.query('SELECT id, section_id FROM landing_items WHERE id = ? LIMIT 1', [itemId]);
}

function findSectionKey(sectionId) {
    return db.query('SELECT section_key FROM landing_sections WHERE id = ? LIMIT 1', [sectionId]);
}

async function insertItem(sectionId, fields, sortOrder, executor = db) {
    const columns = ['section_id', 'sort_order', ...Object.keys(fields).filter((c) => c !== 'sort_order')];
    const values = [sectionId, sortOrder, ...columns.slice(2).map((c) => fields[c])];
    const [result] = await executor.query(
        `INSERT INTO landing_items (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
        values
    );
    return result.insertId;
}

function writeItem(itemId, f) {
    const columns = Object.keys(f);
    if (!columns.length) return null; // chỉ gửi nội dung rỗng mà DB chưa có cột content_*: không còn gì để ghi
    return db.query(`UPDATE landing_items SET ${columns.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...columns.map((c) => f[c]), itemId]);
}

function deleteItem(itemId) {
    return db.query('DELETE FROM landing_items WHERE id = ?', [itemId]);
}

function listItemIds(sectionId) {
    return db.query('SELECT id FROM landing_items WHERE section_id = ?', [sectionId]);
}

function setItemOrder(sectionId, itemId, sortOrder) {
    return db.query('UPDATE landing_items SET sort_order = ? WHERE id = ? AND section_id = ?', [sortOrder, itemId, sectionId]);
}

function getConnection() {
    return db.getConnection();
}

module.exports = {
    isMissingTable,
    isMissingColumn,
    MISSING_COLUMN_MESSAGE,
    ensureLandingSchema,
    loadAll,
    findItem,
    findNewsSection,
    withContentFallback,
    findSectionId,
    ensureSectionRow,
    writeSection,
    setSectionOrder,
    deleteSection,
    insertSection,
    markItemsCustom,
    findMaxOrder,
    findItemSection,
    findSectionKey,
    insertItem,
    writeItem,
    deleteItem,
    listItemIds,
    setItemOrder,
    getConnection,
};
