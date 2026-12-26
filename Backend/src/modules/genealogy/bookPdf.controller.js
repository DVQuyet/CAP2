// Tải "Sổ gia phả" dạng PDF. Hai cửa vào, cùng một đường dựng nội dung:
//  - Quản lý/admin: GET /api/manager/tree/genealogy-book.pdf (dòng họ do mình phụ trách; admin chọn ?clan_id=), thấy cả quan hệ visibility='managers'.
//  - Thành viên:    GET /api/member/genealogy-book.pdf (chỉ dòng họ của tài khoản; bỏ qua clan_id), áp dụng applyFamilyVisibility như trang cây.
// Tham số tùy chọn: generation_from, generation_to, root_id, living_only, lang=vi|en.
const { db, ACTIVE_TREE_MEMBER_WHERE_SQL, ARCHIVED_MEMBER_JOIN_SQL, filterTreeRelationsForVisiblePeople } = require('../manager/common.service');
const { resolveManagedClanId } = require('../manager/managerClan.service');
const { getAccountContext } = require('../member/memberAccount.helpers');
const { applyFamilyVisibility } = require('./treeVisibility');
const { TREE_CHILD_COLUMNS, TREE_FAMILY_COLUMNS, TREE_PERSON_EXTRA_COLUMNS } = require('./treeQueries');
const { buildBookModel, parseBookFilters } = require('./bookPdf.model');
const { renderBookPdf } = require('./bookPdf.render');
const { buildContentDisposition } = require('../../shared/utils/contentDisposition');

// Chỉ lấy cột cần cho sổ (không SĐT/email/địa chỉ), nên không phải che thông tin liên hệ.
const loadBookSource = async (clanId, user) => {
    const [peopleRows] = await db.query(
        `SELECT p.id, p.display_name, p.first_name, p.middle_name, p.surname, p.generation, p.birth_date, p.death_date,
                p.is_living, p.gender, ${TREE_PERSON_EXTRA_COLUMNS}
         FROM people p LEFT JOIN accounts a ON a.person_id = p.id
         ${ARCHIVED_MEMBER_JOIN_SQL}
         WHERE p.clan_id = ? ${ACTIVE_TREE_MEMBER_WHERE_SQL}
         ORDER BY p.generation, p.display_order, p.id`,
        [clanId]
    );
    const [familyRows] = await db.query(`SELECT ${TREE_FAMILY_COLUMNS} FROM families WHERE clan_id = ? ORDER BY id ASC`, [clanId]);
    const [childRows] = await db.query(
        `SELECT ${TREE_CHILD_COLUMNS} FROM families f STRAIGHT_JOIN children c ON c.family_id = f.id WHERE f.clan_id = ? ORDER BY c.family_id, c.sort_order, c.id`,
        [clanId]
    );
    const [clanRows] = await db.query('SELECT clan_name FROM clans WHERE id = ? LIMIT 1', [clanId]);
    const scoped = applyFamilyVisibility({ people: peopleRows, families: familyRows, children: childRows }, user);
    const tree = filterTreeRelationsForVisiblePeople(scoped.families, scoped.children, scoped.people);
    return { clanName: clanRows[0]?.clan_name || '', people: scoped.people, families: tree.familyRows, children: tree.childRows };
};

const safeName = (name) => String(name || 'dong-ho').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'dong-ho';

const streamBook = async (req, res, clanId) => {
    const parsed = parseBookFilters(req.query || {});
    if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });
    const source = await loadBookSource(clanId, req.user);
    const model = buildBookModel(source, parsed.filters);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', buildContentDisposition('attachment', `so-gia-pha-${safeName(source.clanName)}.pdf`));
    res.setHeader('Cache-Control', 'no-store');
    await renderBookPdf(model, res);
    return null;
};

const fail = (res, error) => {
    console.error('genealogyBookPdf error:', error);
    if (res.headersSent) return res.destroy(error);
    return res.status(500).json({ success: false, message: 'Không thể xuất PDF sổ gia phả' });
};

const exportBookPdfManager = async (req, res) => {
    try {
        const clanId = await resolveManagedClanId(req, { ...(req.query || {}) });
        if (clanId == null) return res.status(404).json({ success: false, message: 'Không xác định được dòng họ cần xuất' });
        return await streamBook(req, res, clanId);
    } catch (error) {
        return fail(res, error);
    }
};

const exportBookPdfMember = async (req, res) => {
    try {
        const context = await getAccountContext(req.user.id);
        if (!context?.clan_id) return res.status(403).json({ success: false, code: 'NO_CLAN', message: 'Tài khoản chưa thuộc dòng họ nào' });
        return await streamBook(req, res, context.clan_id);
    } catch (error) {
        return fail(res, error);
    }
};

module.exports = { exportBookPdfManager, exportBookPdfMember, loadBookSource };
