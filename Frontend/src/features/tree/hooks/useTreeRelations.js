import { useCallback } from "react";
import { linkRelationsAPI, previewRelationsAPI } from "../api";
import { asArray } from "../utils/tree-editor/treePersonUtils.js";
import { buildLinkPayload, defaultRelationOptions, findParentFamilyForChild, findSpouseFamily, getChildOrderMapForFamily, getChildrenForFamily } from "../utils/tree-editor/treeRelations";
import { relationCandidates, relationLinkedIds } from "../utils/tree-editor/relationCandidates.js";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { shouldSuppressInlineRelationError } from "../utils/tree-editor/treeDialogError.js";

function useRelationPicker(editor, dialogs) {
  const {
    t, people, canonicalTree, setSelectedId, setSelectedType, setSelectedCoupleId, selectedPerson,
    setStatus, setConstraintNotice,
  } = editor;
  const { relationDialog, setRelationDialog, treeRelationPicker, setTreeRelationPicker } = dialogs;
  const previewRelation = relationDialog?.relation;
  const requestRelationPreview = useCallback((targetId, options) => {
    if (!selectedPerson || !previewRelation) return Promise.resolve(null);
    const payload = buildLinkPayload(previewRelation, selectedPerson, targetId, options || {}, canonicalTree.families, canonicalTree.childRows);
    return payload ? previewRelationsAPI(payload) : Promise.resolve(null);
  }, [canonicalTree.childRows, canonicalTree.families, previewRelation, selectedPerson]);

  const submitTreeRelationPick = useCallback((targetPerson) => {
    if (!treeRelationPicker || !targetPerson) return;
    const relation = treeRelationPicker.relation;
    const sourcePerson = people.find((item) => Number(item.id) === Number(treeRelationPicker.sourcePersonId));
    if (!sourcePerson) {
      setTreeRelationPicker(null);
      setStatus(t("tree.messages.linkSourceNotFound"));
      return;
    }
    const linkedIds = relationLinkedIds(relation, sourcePerson, canonicalTree.families, canonicalTree.childRows);
    if (linkedIds.has(Number(targetPerson.id))) {
      setConstraintNotice(t("tree.messages.linkAlreadyExists"));
      return;
    }
    const candidates = relationCandidates(relation, sourcePerson, people, linkedIds, canonicalTree.families);
    const allowed = candidates.some((item) => Number(item.id) === Number(targetPerson.id));
    if (!allowed) {
      setConstraintNotice(t("tree.messages.linkNotAllowed"));
      return;
    }
    // Mở lại hộp thoại với người vừa chọn để người dùng thấy kết quả kiểm tra và chọn "con với ai" trước khi lưu.
    setTreeRelationPicker(null);
    setSelectedType("person");
    setSelectedCoupleId(null);
    setSelectedId(sourcePerson.id);
    setRelationDialog({
      relation,
      personId: targetPerson.id,
      options: treeRelationPicker.options || defaultRelationOptions(relation, sourcePerson, canonicalTree.families, people),
    });
  }, [
    treeRelationPicker, people, canonicalTree.families, canonicalTree.childRows, setTreeRelationPicker,
    setSelectedType, setSelectedCoupleId, setSelectedId, setRelationDialog, setStatus, t, setConstraintNotice,
  ]);

  return { requestRelationPreview, submitTreeRelationPick };
}

async function unlinkRelationDialog(editor, dialogs) {
  const { onReload, t, canonicalTree, canEditAll, selectedPerson, setStatus, setConstraintNotice } = editor;
  const { relationDialog, setRelationDialog, setDialogSaving } = dialogs;
  if (!canEditAll || !relationDialog || !selectedPerson) return;
  const relation = relationDialog.relation;
  const targetId = Number(relationDialog.personId);

  setDialogSaving(true);
  setStatus("");
  try {
    if (relation === "spouse") {
      const family = findSpouseFamily(selectedPerson.id, targetId, canonicalTree.families);
      await linkRelationsAPI({
        person_id: selectedPerson.id,
        family_id: family?.id || null,
        spouse_person_id: null,
      });
    }

    if (relation === "child") {
      const family = asArray(canonicalTree.families).find((item) =>
        asArray(canonicalTree.childRows).some(
          (row) => Number(row.family_id) === Number(item.id) && Number(row.person_id) === targetId,
        ) && (Number(item.father_id) === Number(selectedPerson.id) || Number(item.mother_id) === Number(selectedPerson.id))
      );
      if (!family) {
        setConstraintNotice(t("tree.messages.unlinkError"));
        return;
      }
      const existingChildren = getChildrenForFamily(family.id, canonicalTree.childRows);
      const childrenIds = existingChildren.filter((id) => Number(id) !== targetId);
      const childOrders = getChildOrderMapForFamily(family.id, canonicalTree.childRows);
      delete childOrders[targetId];
      await linkRelationsAPI({
        person_id: selectedPerson.id,
        family_id: family.id,
        children_person_ids: childrenIds,
        child_orders: childOrders,
      });
    }

    if (relation === "father" || relation === "mother") {
      const currentParents = findParentFamilyForChild(selectedPerson.id, canonicalTree.families, canonicalTree.childRows);
      await linkRelationsAPI({
        person_id: selectedPerson.id,
        father_person_id: relation === "father" ? null : currentParents?.father_id || null,
        mother_person_id: relation === "mother" ? null : currentParents?.mother_id || null,
      });
    }

    setRelationDialog(null);
    setStatus(t("tree.messages.unlinkSuccess", { relation: t(`tree.relations.${relation}`) }));
    await onReload?.();
  } catch (error) {
    if (!shouldSuppressInlineRelationError(error)) setConstraintNotice(friendlyErrorMessage(error, t));
  } finally {
    setDialogSaving(false);
  }
}

export function useTreeRelations(editor, dialogs) {
  const { onReload, t, people, canonicalTree, canEditAll, selectedPerson, setStatus, setConstraintNotice } = editor;
  const { relationDialog, setRelationDialog, setDialogSaving } = dialogs;
  const submitRelationDialog = async () => {
    if (!canEditAll || !relationDialog || !selectedPerson || !relationDialog.personId) return;
    const relation = relationDialog.relation;
    const targetId = Number(relationDialog.personId);
    // Tuổi cha mẹ - con do máy chủ kiểm tra theo độ chính xác của ngày (hộp thoại đã hiện kết quả xem trước).

    setDialogSaving(true);
    setStatus("");
    try {
      const relationOptions = relationDialog.options || defaultRelationOptions(relation, selectedPerson, canonicalTree.families, people);
      if (relation === "child" && !relationOptions.unionKey) {
        setConstraintNotice(t("tree.relationOptions.chooseUnionHint"));
        return;
      }
      await linkRelationsAPI(buildLinkPayload(relation, selectedPerson, targetId, relationOptions, canonicalTree.families, canonicalTree.childRows));

      setRelationDialog(null);
      setStatus(t("tree.messages.linkSuccess", { relation: t(`tree.relations.${relation}`) }));
      await onReload?.();
    } catch (error) {
      if (!shouldSuppressInlineRelationError(error)) setConstraintNotice(friendlyErrorMessage(error, t));
    } finally {
      setDialogSaving(false);
    }
  };

  const picker = useRelationPicker(editor, dialogs);
  return { ...picker, submitRelationDialog, unlinkRelationDialog: () => unlinkRelationDialog(editor, dialogs) };
}
