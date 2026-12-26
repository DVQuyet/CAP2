import { useCallback, useEffect, useMemo, useState } from "react";
import { mergeAuditErrors, validateTreeData } from "../utils/treeValidation";
import { asArray, fullName } from "../utils/tree-editor/treePersonUtils.js";

export function useTreeAudit(editor) {
  const { clan, t, people, canonicalTree, canEditAll, setStatus } = editor;
  const [auditOpen, setAuditOpen] = useState(false);

  const [validationErrors, setValidationErrors] = useState(() => new Map());

  // Kết quả kiểm tra quan hệ từ máy chủ (nếu có) gộp vào lỗi hồ sơ: thông báo, thẻ tô đỏ và hộp kiểm tra dùng chung một số.
  const applyAuditResult = useCallback((result) => {
    const errors = mergeAuditErrors(validateTreeData(people, canonicalTree.families, canonicalTree.childRows), result,
      ({ from, to }) => t("tree.audit.generationWrong", { from: from ?? "?", to }));
    setValidationErrors(errors);
    setStatus(errors.size ? t("tree.messages.validationErrorCount", { count: errors.size }) : t("tree.messages.validationSuccess"));
  }, [canonicalTree.childRows, canonicalTree.families, people, setStatus, t]);

  const handleValidateTree = useCallback(() => {
    applyAuditResult(null);
    // Kiểm tra quan hệ toàn cây dùng API quản lý: chỉ mở với người có quyền sửa toàn cây.
    if (clan?.id && canEditAll) setAuditOpen(true);
  }, [applyAuditResult, canEditAll, clan?.id]);

  useEffect(() => {
    if (!validationErrors.size) return;
    const errors = validateTreeData(people, canonicalTree.families, canonicalTree.childRows);
    setValidationErrors(errors);
    if (!errors.size) setStatus(t("tree.messages.validationFixed"));
  }, [canonicalTree.childRows, canonicalTree.families, people, t]); // eslint-disable-line react-hooks/exhaustive-deps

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

  return {
    auditOpen, setAuditOpen, validationErrors, setValidationErrors, applyAuditResult, handleValidateTree,
    validationIssueRows,
  };
}
