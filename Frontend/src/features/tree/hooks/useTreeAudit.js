import { useCallback, useMemo, useState } from "react";
import { mergeAuditErrors, validateTreeData } from "../utils/treeValidation";
import { asArray, fullName } from "../utils/tree-editor/treePersonUtils.js";

export function useTreeAudit(editor) {
  const { clan, t, people, canonicalTree, canEditAll, setStatus } = editor;
  const [auditOpen, setAuditOpen] = useState(false);

  const source = useMemo(() => ({ people, canonicalTree, t }), [people, canonicalTree, t]);
  const [audit, setAudit] = useState(() => ({ errors: new Map() }));
  const validationErrors = audit.errors;

  // Kết quả kiểm tra quan hệ từ máy chủ (nếu có) gộp vào lỗi hồ sơ: thông báo, thẻ tô đỏ và hộp kiểm tra dùng chung một số.
  const applyAuditResult = useCallback((result) => {
    const errors = mergeAuditErrors(validateTreeData(people, canonicalTree.families, canonicalTree.childRows, t), result,
      ({ from, to }) => t("tree.audit.generationWrong", { from: from ?? "?", to }));
    setAudit({ errors, source });
    setStatus(errors.size ? t("tree.messages.validationErrorCount", { count: errors.size }) : t("tree.messages.validationSuccess"));
  }, [canonicalTree.childRows, canonicalTree.families, people, setStatus, source, t]);

  const handleValidateTree = useCallback(() => {
    applyAuditResult(null);
    // Kiểm tra quan hệ toàn cây dùng API quản lý: chỉ mở với người có quyền sửa toàn cây.
    if (clan?.id && canEditAll) setAuditOpen(true);
  }, [applyAuditResult, canEditAll, clan?.id]);

  // Dữ liệu hoặc ngôn ngữ đổi khi đang có lỗi: kiểm tra lại ngay lúc render (setState trong render, không qua effect).
  // Giữ lỗi máy chủ tới lần dữ liệu đổi tiếp theo. Ngừng kiểm tra tự động khi đã hết lỗi.
  if (validationErrors.size && audit.source !== source) {
    const errors = validateTreeData(people, canonicalTree.families, canonicalTree.childRows, t);
    setAudit({ errors, source });
    if (!errors.size) setStatus(t("tree.messages.validationFixed"));
  }

  const validationIssueRows = useMemo(() => {
    if (!validationErrors.size) return [];
    const peopleById = new Map(people.map((person) => [Number(person.id), person]));
    return Array.from(validationErrors.entries()).flatMap(([personId, messages]) => {
      const person = peopleById.get(Number(personId));
      return asArray(messages).map((message) => ({
        personId: Number(personId),
        personName: fullName(person, t("tree.card.fallbackName")),
        generation: person?.generation || "",
        message,
      }));
    });
  }, [people, validationErrors, t]);

  return { auditOpen, setAuditOpen, validationErrors, applyAuditResult, handleValidateTree, validationIssueRows };
}
