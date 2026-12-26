// Logic thuần của FamilyTreeEditor (dựng payload API, cập nhật danh sách người, gom hàng đợi bố cục).
// Tách nguyên văn từ FamilyTreeEditor.jsx để test bằng node --test; KHÔNG đổi hành vi.
// Chỉ import module có đuôi .js để Node tự nạp được.
import { asArray, snap, snapLine } from "../../model/geometry.js";
import { normalizePerson } from "../../model/personOrder.js";

export const LAYOUT_BATCH_SIZE = 5;

// Lưu cả bố cục: chỉ gửi thứ máy chủ ghi, không kèm hồ sơ. Khoảng 65 byte một người nên 20.000 người (mức tối đa
// của máy chủ) vẫn dưới giới hạn 2 MB; một yêu cầu là một giao dịch nên không cần chia lô.
export const layoutPositions = (people) => asArray(people).map(({ id, tree_x, tree_y, display_order }) => ({ id, tree_x, tree_y, display_order }));

const FORM_ONLY_FIELDS = ["birth_year", "death_year", "birth_lunar_leap", "death_lunar_leap"];

// ── Sửa người: payload gửi updatePersonAPI ──
export function buildUpdatePersonPayload({ form, historicalPayload, selectedPerson, canEditAll, wantsCreateAccount, accountEmail, accountPassword }) {
  const payload = {
    ...form,
    ...historicalPayload,
    gender: form.gender === "" ? null : Number(form.gender),
    generation: Number(form.generation) || 1,
    branch: String(form.branch || "").trim() === "" ? null : Number(form.branch),
  };
  FORM_ONLY_FIELDS.forEach((key) => delete payload[key]);

  // Không gửi role_id rỗng lên backend: backend sẽ hiểu là đổi vai trò và chặn việc lưu ngày sinh/ngày mất.
  delete payload.role_id;
  delete payload.account_email;
  delete payload.account_password;

  if (canEditAll && selectedPerson.account_id && (form.role_id === "2" || form.role_id === "3")) {
    payload.role_id = Number(form.role_id);
  }

  if (wantsCreateAccount) {
    payload.role_id = 3;
    payload.account_email = accountEmail;
    payload.account_password = accountPassword;
  }

  if (canEditAll && Number(selectedPerson.child_family_id) > 0) {
    const childOrderText = String(form.child_order ?? "").trim();
    payload.child_order = childOrderText === "" ? 0 : Math.max(0, Math.round(Number(childOrderText) || 0));
  }
  return payload;
}

// Danh sách sau khi sửa: gộp person server trả về vào đúng người.
export const applyUpdatedPerson = (people, personId, serverPerson) =>
  people.map((person) => (person.id === personId ? normalizePerson({ ...person, ...serverPerson }) : person));

// ── Thêm người: body gửi createPersonAPI (chưa gồm trường quan hệ) ──
export function buildCreatePersonBody({ form, historicalPayload, clanId, accountEmail, accountPassword, shouldCreateAccount }) {
  const body = {
    ...form,
    ...historicalPayload,
    clan_id: clanId,
    gender: form.gender === "" ? null : Number(form.gender),
    generation: Number(form.generation) || 1,
    branch: String(form.branch || "").trim() === "" ? null : Number(form.branch),
    tree_x: Number(form.tree_x) || 0,
    tree_y: Number(form.tree_y) || 0,
    email: accountEmail || null,
    account_email: shouldCreateAccount ? accountEmail : null,
    account_password: shouldCreateAccount ? accountPassword : null,
  };
  FORM_ONLY_FIELDS.forEach((key) => delete body[key]);
  return body;
}

// Danh sách sau khi thêm: thêm mới, hoặc gộp nếu id đã có (realtime có thể đến trước).
export const applyCreatedPerson = (people, createdPerson) =>
  people.some((person) => Number(person.id) === Number(createdPerson.id))
    ? people.map((person) => (Number(person.id) === Number(createdPerson.id) ? { ...person, ...createdPerson } : person))
    : [...people, createdPerson];

// ── Xóa/lưu trữ người ──
export const removePersonById = (people, personId) => people.filter((person) => person.id !== personId);
export const clearSelectedIfDeleted = (currentSelectedId, deletedId) =>
  Number(currentSelectedId) === Number(deletedId) ? null : currentSelectedId;

// ── Bố cục: hàng đợi thay đổi ──
export const createPendingLayout = () => ({ nodes: new Map(), lineRoutes: new Map(), cardSizes: new Map() });

export const pendingLayoutCount = (pending) => pending.nodes.size + pending.lineRoutes.size + pending.cardSizes.size;

// Ghi thay đổi vào hàng đợi (mutate pending như bản gốc). normalizeCardSize được truyền vào để module này thuần.
export function enqueueLayoutInto(pending, changes = {}, normalizeCardSize) {
  asArray(changes.nodes).forEach((node) => {
    const personId = Number(node?.person_id ?? node?.id);
    if (!Number.isFinite(personId) || personId <= 0) return;
    pending.nodes.set(personId, {
      person_id: personId,
      tree_x: snap(node.tree_x),
      tree_y: snap(node.tree_y),
    });
  });

  asArray(changes.lineRoutes).forEach((route) => {
    const familyId = Number(route?.family_id ?? route?.familyId);
    const routeKey = route?.route_key || route?.routeKey || "baseY";
    const value = snapLine(route?.value);
    if (!Number.isFinite(familyId)) return;
    pending.lineRoutes.set(`${familyId}:${routeKey}`, {
      family_id: familyId,
      route_key: routeKey,
      value,
    });
  });

  asArray(changes.cardSizes).forEach((item) => {
    const personId = Number(item?.person_id ?? item?.personId ?? item?.id);
    if (!Number.isFinite(personId) || personId <= 0) return;
    pending.cardSizes.set(String(personId), normalizeCardSize(item));
  });
}

// Chuyển hàng đợi thành payload gửi saveTreeLayoutBatchAPI.
export function buildLayoutBatch(pending, clanId, clientLayoutId) {
  const nodes = Array.from(pending.nodes.values());
  const lineRoutes = {};
  pending.lineRoutes.forEach((item) => {
    const familyId = Number(item.family_id);
    if (!Number.isFinite(familyId)) return;
    const routeKey = item.route_key || "baseY";
    lineRoutes[familyId] = { ...(lineRoutes[familyId] || {}), [routeKey]: item.value };
  });
  const cardSizes = Object.fromEntries(pending.cardSizes.entries());
  return {
    nodes,
    lineRoutes,
    cardSizes,
    payload: { clan_id: clanId, client_layout_id: clientLayoutId, nodes, line_routes: lineRoutes, card_sizes: cardSizes },
  };
}

// Lưu lỗi thì trả lại các thay đổi chưa bị ghi đè trong hàng đợi.
export function restoreLayoutAfterFailure(current, { nodes, lineRoutes, cardSizes }) {
  nodes.forEach((node) => {
    const key = Number(node.person_id);
    if (!current.nodes.has(key)) current.nodes.set(key, node);
  });
  Object.entries(lineRoutes).forEach(([familyId, routes]) => {
    Object.entries(routes || {}).forEach(([routeKey, value]) => {
      const key = `${familyId}:${routeKey}`;
      if (!current.lineRoutes.has(key)) {
        current.lineRoutes.set(key, { family_id: Number(familyId), route_key: routeKey, value });
      }
    });
  });
  Object.entries(cardSizes).forEach(([personId, size]) => {
    if (!current.cardSizes.has(String(personId))) current.cardSizes.set(String(personId), size);
  });
}
