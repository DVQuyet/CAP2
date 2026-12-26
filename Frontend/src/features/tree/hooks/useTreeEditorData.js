import { useCallback, useMemo, useState } from "react";
import { useLanguage } from "../../../i18n/LanguageContext";
import { asArray, readCurrentAccount, toInt } from "../utils/tree-editor/treePersonUtils.js";
import { dedupePeopleByAccount, remapChildrenByPeople, remapFamiliesByPeople } from "../utils/tree-editor/treeNormalize";
import { layoutTree, mergeManualLayout } from "../model/layout/autoLayout.js";
import { findSpouse } from "../utils/tree-editor/treeRelations";
import { useConfirm } from "../../../shared/components/confirmContext.js";

const EMPTY_ROWS = [];

function useEditPermission({ permission, editPermission, readOnly }) {
  const resolvedPermission = useMemo(() => {
    const activePermission = permission || editPermission;
    if (activePermission) {
      return {
        canEdit: activePermission.canEdit === true,
        editScope: activePermission.editScope || "none",
        allowedNodeIds: asArray(activePermission.allowedNodeIds).map((id) => Number(id)).filter((id) => Number.isFinite(id)),
      };
    }
    if (readOnly) {
      return { canEdit: false, editScope: "none", allowedNodeIds: [] };
    }
    return { canEdit: true, editScope: "all", allowedNodeIds: [] };
  }, [editPermission, permission, readOnly]);
  const canEditAll = resolvedPermission.canEdit && resolvedPermission.editScope === "all";
  const canEditLimited = resolvedPermission.canEdit && resolvedPermission.editScope === "limited";
  const allowedNodeSet = useMemo(() => new Set(resolvedPermission.allowedNodeIds.map((id) => Number(id))), [resolvedPermission.allowedNodeIds]);

  const canEditPerson = useCallback(
    (personId) => canEditAll || (canEditLimited && allowedNodeSet.has(Number(personId))),
    [allowedNodeSet, canEditAll, canEditLimited],
  );

  return { resolvedPermission, canEditAll, canEditLimited, canEditPerson };
}

function useTreeSelection(people, canonicalTree) {
  const [selectedId, setSelectedId] = useState(null);
  const [selectedType, setSelectedType] = useState("person");
  const [selectedCoupleId, setSelectedCoupleId] = useState(null);
  // Người vừa được tìm thấy/định vị: chỉ căn giữa và tô sáng, không mở form hồ sơ.
  const [focusedPersonId, setFocusedPersonId] = useState(null);
  const [pathHighlightIds, setPathHighlightIds] = useState(null); // đường quan hệ (id theo thứ tự) từ trợ lý AI
  const [chatHighlightIds, setChatHighlightIds] = useState(null); // Set id được trợ lý AI nhắc tới ("Xem trên cây")
  const [couplePersonAction, setCouplePersonAction] = useState(null);
  const [selfPersonId, setSelfPersonId] = useState(null);

  const selectedPerson = useMemo(
    () => {
      const person = people.find((item) => Number(item.id) === Number(selectedId)) || null;
      if (!person) return null;
      const childRow = asArray(canonicalTree.childRows).find((row) => Number(row.person_id) === Number(person.id));
      if (!childRow) return person;
      const childOrder = toInt(childRow.sort_order, 0);
      return {
        ...person,
        child_family_id: Number(childRow.family_id),
        child_order: childOrder,
        child_sort_order: childOrder,
      };
    },
    [canonicalTree.childRows, people, selectedId],
  );
  const selectedSpouse = useMemo(
    () => findSpouse(selectedPerson, canonicalTree.families, people),
    [canonicalTree.families, people, selectedPerson],
  );

  return {
    selectedId, setSelectedId, selectedType, setSelectedType, selectedCoupleId, setSelectedCoupleId,
    focusedPersonId, setFocusedPersonId, pathHighlightIds, setPathHighlightIds, chatHighlightIds,
    setChatHighlightIds, couplePersonAction, setCouplePersonAction, selfPersonId, setSelfPersonId,
    selectedPerson, selectedSpouse,
  };
}

export function useTreeEditorData({
  clan,
  people: initialPeople = EMPTY_ROWS,
  families = EMPTY_ROWS,
  children: childRows = EMPTY_ROWS,
  loading = false, // chưa có cây để hiện: thay cây bằng khung chờ
  reloading = false, // đang tải lại: giữ cây trên màn hình, chỉ khóa các nút của thanh công cụ
  onReload,
  layoutSettings,
  permission,
  editPermission,
  readOnly = false,
  enableRealtime = true,
}) {
  const { t, language } = useLanguage();
  const confirm = useConfirm();
  const [status, setStatus] = useState("");
  const [constraintNotice, setConstraintNotice] = useState("");
  const [billingWarning, setBillingWarning] = useState(null);
  const [saving, setSaving] = useState(false);
  const currentAccount = useMemo(() => readCurrentAccount(), []);
  const permissions = useEditPermission({ permission, editPermission, readOnly });

  const canonicalTree = useMemo(() => {
    const { people: uniquePeople, idMap } = dedupePeopleByAccount(initialPeople);
    const familyData = remapFamiliesByPeople(families, idMap, uniquePeople);
    return {
      people: uniquePeople,
      families: familyData.families,
      childRows: remapChildrenByPeople(childRows, idMap, familyData.familyIdMap, familyData.families, uniquePeople),
    };
  }, [initialPeople, families, childRows]);

  // Tự sắp xếp chạy một lần cho mỗi bản dữ liệu: cho vị trí từng người và vị trí thẻ tham chiếu.
  const autoLayout = useMemo(() => layoutTree(canonicalTree.people, canonicalTree.families, canonicalTree.childRows), [canonicalTree]);
  const loadedPeople = useMemo(() => mergeManualLayout(canonicalTree.people, autoLayout.people), [autoLayout, canonicalTree]);
  const [source, setSource] = useState(autoLayout);
  const [editedPeople, setPeople] = useState(loadedPeople);
  const people = source === autoLayout ? editedPeople : loadedPeople;
  const selection = useTreeSelection(people, canonicalTree);
  if (source !== autoLayout) {
    setSource(autoLayout);
    setPeople(people);
    if (!people.some((person) => person.id === selection.selectedId)) selection.setSelectedId(null);
    selection.setSelectedCoupleId(null);
  }
  return {
    clan, loading, reloading, onReload, layoutSettings, enableRealtime, t, language, confirm, currentAccount,
    people, setPeople, loadedPeople, canonicalTree, autoLayout, ...permissions, ...selection,
    status, setStatus, constraintNotice, setConstraintNotice, billingWarning, setBillingWarning, saving, setSaving,
  };
}
