import { useCallback, useState } from "react";
import { shouldSkipNodeDrag } from "../model/touchDrag.js";
import { resolveNodeDragAction } from "../model/nodeDragEnd.js";
import { useNodeDrag } from "./useNodeDrag";
import { getHiddenDescendantIds } from "../utils/treeFilter.js";
import { asArray, snap, toInt } from "../utils/tree-editor/treePersonUtils.js";
import { DISPLAY_NODE_TYPE } from "../model/scene/cardMetrics.js";
import { useBulkSelection } from "./useBulkSelection.js";
import { useLineDrag, useCardResize } from "./useTreeLayoutDrag.js";

function useDragTargets(editor, view, scene, layout) {
  const { people, setPeople } = editor;
  const { treeRef, scaleRef } = view;
  const { displayNodeByPersonIdRef } = scene;
  const { enqueueLayoutChanges } = layout;
  const startNodeDrag = useNodeDrag({ scaleRef, snap, canvasRef: treeRef });

  // Phần tử DOM và vị trí gốc của các thẻ chứa những người bị kéo theo.
  const dragTargetsForPeople = useCallback((personIds) => {
    const seen = new Set();
    const targets = [];
    asArray(personIds).forEach((personId) => {
      const node = displayNodeByPersonIdRef.current.get(Number(personId));
      if (!node || seen.has(node.id)) return;
      seen.add(node.id);
      const element = document.getElementById(
        node.type === DISPLAY_NODE_TYPE.SINGLE ? `fte-person-${node.person?.id}` : `fte-display-${node.id}`,
      );
      if (element) targets.push({ element, x: toInt(node.x, 0), y: toInt(node.y, 0) });
    });
    return targets;
  }, [displayNodeByPersonIdRef]);

  const originPositionsOf = useCallback((personIds) => {
    const ids = new Set(asArray(personIds).map(Number));
    return new Map(
      people
        .filter((item) => ids.has(Number(item.id)))
        .map((item) => [Number(item.id), { tree_x: toInt(item.tree_x, 0), tree_y: toInt(item.tree_y, 0) }]),
    );
  }, [people]);

  // Thả chuột: ghi vị trí mới vào state một lần và xếp hàng lưu.
  const commitNodeMove = useCallback((originPeople, deltaX, deltaY) => {
    if (!originPeople.size || (!deltaX && !deltaY)) return;
    setPeople((current) => current.map((item) => {
      const origin = originPeople.get(Number(item.id));
      if (!origin) return item;
      return { ...item, tree_x: snap(origin.tree_x + deltaX), tree_y: snap(origin.tree_y + deltaY) };
    }));
    enqueueLayoutChanges({
      nodes: Array.from(originPeople.entries()).map(([personId, origin]) => ({
        person_id: personId,
        tree_x: snap(origin.tree_x + deltaX),
        tree_y: snap(origin.tree_y + deltaY),
      })),
    });
  }, [enqueueLayoutChanges, setPeople]);

  return { startNodeDrag, dragTargetsForPeople, originPositionsOf, commitNodeMove };
}

function useNodeGestures(editor, view, scene, layout, bulk) {
  const { people, canonicalTree, canEditPerson, setSelectedId, setSelectedType, setSelectedCoupleId } = editor;
  const { treeViewMode, displayNodes } = scene;
  const { bulkMoveMode, selectedDisplayNodeIds } = bulk;
  const [draggingId, setDraggingId] = useState(null);
  const { startNodeDrag, dragTargetsForPeople, originPositionsOf, commitNodeMove } = useDragTargets(editor, view, scene, layout);
  const beginDrag = useCallback((event, person) => {
    if (shouldSkipNodeDrag(event)) return;
    event.preventDefault();
    event.stopPropagation();

    const draggedPersonId = Number(person.id);
    // Nhánh đang thu gọn đi theo người được kéo (các thẻ đó không hiện nên chỉ cần dời trong state).
    const collapsedBranchIds = treeViewMode.collapsedIds.has(draggedPersonId)
      ? getHiddenDescendantIds([draggedPersonId], people, canonicalTree.families, canonicalTree.childRows)
      : new Set();
    const originPeople = originPositionsOf([draggedPersonId, ...collapsedBranchIds]);

    startNodeDrag(event, {
      targets: dragTargetsForPeople([draggedPersonId]),
      onStart: () => setDraggingId(person.id),
      onEnd: (result) => {
        setDraggingId(null);
        const action = resolveNodeDragAction(result, "person");
        if (action === "cancel") return;
        if (action === "move") return commitNodeMove(originPeople, result.deltaX, result.deltaY);
        setSelectedType("person");
        setSelectedCoupleId(null);
        setSelectedId(person.id);
      },
    });
  }, [
    canonicalTree.childRows, canonicalTree.families, commitNodeMove, dragTargetsForPeople, originPositionsOf,
    people, setSelectedCoupleId, setSelectedId, setSelectedType, startNodeDrag, treeViewMode.collapsedIds,
  ]);

  const beginDisplayNodeDrag = useCallback((event, node, options = {}) => {
    if (!node || shouldSkipNodeDrag(event)) return;
    event.preventDefault();
    event.stopPropagation();

    const movableIds = asArray(node.personIds).filter((personId) => canEditPerson(personId));
    // Đang chọn nhiều thẻ ở chế độ dời hàng loạt: kéo một thẻ thì cả nhóm đi theo.
    const groupNodes = bulkMoveMode && selectedDisplayNodeIds.has(node.id) && selectedDisplayNodeIds.size > 1
      ? displayNodes.filter((item) => selectedDisplayNodeIds.has(item.id) && asArray(item.personIds).some((personId) => canEditPerson(personId)))
      : [];
    const movedPersonIds = groupNodes.length > 1
      ? groupNodes.flatMap((item) => asArray(item.personIds).map(Number)).filter(Number.isFinite)
      : movableIds;
    const originPeople = originPositionsOf(movedPersonIds);

    startNodeDrag(event, {
      targets: groupNodes.length > 1
        ? dragTargetsForPeople(movedPersonIds)
        : (movableIds.length ? dragTargetsForPeople(node.personIds) : []),
      threshold: 4,
      onStart: () => setDraggingId(node.id),
      onEnd: (result) => {
        setDraggingId(null);
        const action = resolveNodeDragAction(result, "display");
        if (action === "cancel") return;
        if (action === "move") return commitNodeMove(originPeople, result.deltaX, result.deltaY);
        options.onClick?.();
      },
    });
  }, [bulkMoveMode, canEditPerson, commitNodeMove, displayNodes, dragTargetsForPeople, originPositionsOf, selectedDisplayNodeIds, startNodeDrag]);

  return { beginDrag, beginDisplayNodeDrag, draggingId };
}

function useCardPointer(editor, scene, bulk, dialogs, relations, beginDrag, beginDisplayNodeDrag) {
  const { t, resolvedPermission, canEditPerson, setSelectedId, setSelectedType, setSelectedCoupleId, setStatus } = editor;
  const { displayNodeByPersonId } = scene;
  const { bulkMoveMode, setSelectedDisplayNodeIds } = bulk;
  const { treeRelationPicker } = dialogs;
  const { submitTreeRelationPick } = relations;
  return useCallback(
    (event, person) => {
      if (treeRelationPicker) {
        event.preventDefault();
        event.stopPropagation();
        submitTreeRelationPick(person);
        return;
      }
      if (!canEditPerson(person.id)) {
        event.preventDefault();
        event.stopPropagation();
        setSelectedType("person");
        setSelectedCoupleId(null);
        setSelectedId(person.id);
        if (resolvedPermission.editScope === "limited") {
          setStatus(t("tree.toolbar.limitedEdit"));
        }
        return;
      }
      if (bulkMoveMode) {
        const displayNode = displayNodeByPersonId.get(Number(person.id));
        if (displayNode) {
          beginDisplayNodeDrag(event, displayNode, {
            onClick: () => {
              setSelectedDisplayNodeIds(new Set([displayNode.id]));
              setSelectedType("person");
              setSelectedCoupleId(null);
              setSelectedId(person.id);
            },
          });
          return;
        }
      }
      beginDrag(event, person);
    },
    [
      treeRelationPicker, canEditPerson, bulkMoveMode, beginDrag, submitTreeRelationPick, setSelectedType,
      setSelectedCoupleId, setSelectedId, resolvedPermission.editScope, setStatus, t, displayNodeByPersonId,
      beginDisplayNodeDrag, setSelectedDisplayNodeIds,
    ],
  );
}

function useCouplePointer(editor, bulk, dialogs, relations, beginDisplayNodeDrag) {
  const {
    t, people, resolvedPermission, canEditPerson, setSelectedId, setSelectedType, setSelectedCoupleId,
    setCouplePersonAction, setStatus,
  } = editor;
  const { bulkMoveMode, setSelectedDisplayNodeIds } = bulk;
  const { treeRelationPicker } = dialogs;
  const { submitTreeRelationPick } = relations;
  return useCallback((event, node) => {
    if (!node) return;
    const personId = Number(event.target?.closest?.("[data-person-id]")?.dataset?.personId);
    const clickedPerson = Number.isFinite(personId)
      ? people.find((person) => Number(person.id) === personId)
      : null;
    if (bulkMoveMode) {
      beginDisplayNodeDrag(event, node, {
        onClick: () => {
          setSelectedDisplayNodeIds(new Set([node.id]));
          setCouplePersonAction(null);
          setSelectedType("couple");
          setSelectedId(null);
          setSelectedCoupleId(node.id);
        },
      });
      return;
    }
    beginDisplayNodeDrag(event, node, {
      onClick: () => {
        if (treeRelationPicker && clickedPerson) {
          submitTreeRelationPick(clickedPerson);
          return;
        }
        if (clickedPerson) {
          setSelectedType("person");
          setSelectedCoupleId(null);
          setSelectedId(null);
          setCouplePersonAction({ personId: clickedPerson.id, coupleId: node.id });
          if (resolvedPermission.editScope === "limited" && !canEditPerson(clickedPerson.id)) {
            setStatus(t("tree.toolbar.limitedEdit"));
          }
          return;
        }
        setSelectedType("couple");
        setCouplePersonAction(null);
        setSelectedId(null);
        setSelectedCoupleId(node.id);
      },
    });
  }, [
    beginDisplayNodeDrag, bulkMoveMode, canEditPerson, people, resolvedPermission.editScope,
    setCouplePersonAction, setSelectedCoupleId, setSelectedDisplayNodeIds, setSelectedId, setSelectedType,
    setStatus, submitTreeRelationPick, t, treeRelationPicker,
  ]);
}

export function useTreeCardDrag(editor, view, scene, layout, dialogs, relations) {
  const bulk = useBulkSelection(editor, view, scene);
  const { draggingLineId, beginLineDrag } = useLineDrag(editor, view, layout, scene);
  const beginCardResize = useCardResize(editor, view, layout);
  const { beginDrag, beginDisplayNodeDrag, draggingId } = useNodeGestures(editor, view, scene, layout, bulk);
  const handleCardPointerDown = useCardPointer(editor, scene, bulk, dialogs, relations, beginDrag, beginDisplayNodeDrag);
  const handleCouplePointerDown = useCouplePointer(editor, bulk, dialogs, relations, beginDisplayNodeDrag);
  return { ...bulk, draggingLineId, beginLineDrag, beginCardResize, draggingId, handleCardPointerDown, handleCouplePointerDown };
}
