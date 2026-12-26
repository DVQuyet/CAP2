import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTreeSearch } from "./useTreeSearch";
import { useTreeViewMode } from "./useTreeViewMode";
import { useTreeRealtime } from "./useTreeRealtime";
import { findFounderIds } from "../model/layout/generationRows.js";
import { buildCollapseStorageKey, resolveSelfPersonId } from "../utils/tree-editor/treeCollapse";
import { computePathHighlight } from "../utils/treePathHighlight";
import { useTreeScene } from "./useTreeScene";
import { useCompactLayout } from "./useCompactLayout.js";
import { buildGenerationLanes } from "../model/editorGeometry.js";
import { relatedPersonIds, countChildren, directLineageIds, lineageControls, bloodLineIds, sameLineage } from "../model/editorLineage.js";

function useLineage(editor, displayNodes) {
  const { canonicalTree, selectedId, selectedType, selectedCoupleId, pathHighlightIds } = editor;
  const [knownPeople, setKnownPeople] = useState(editor.people);
  const people = sameLineage(knownPeople, editor.people) ? knownPeople : editor.people;
  if (people !== knownPeople) setKnownPeople(people);
  const selectedCoupleNode = useMemo(
    () => displayNodes.find((node) => node.id === selectedCoupleId) || null,
    [displayNodes, selectedCoupleId],
  );
  const pathHighlight = useMemo(
    () => (pathHighlightIds?.length ? computePathHighlight(pathHighlightIds, canonicalTree.families, canonicalTree.childRows) : null),
    [canonicalTree.childRows, canonicalTree.families, pathHighlightIds],
  );
  const selectedRelatedIds = useMemo(() =>
    relatedPersonIds(people, canonicalTree.families, canonicalTree.childRows, pathHighlight, selectedId, selectedType, selectedCoupleNode),
    [canonicalTree.childRows, canonicalTree.families, pathHighlight, people, selectedCoupleNode, selectedId, selectedType]);
  const childCountByParentId = useMemo(() =>
    countChildren(canonicalTree.families, canonicalTree.childRows),
    [canonicalTree.childRows, canonicalTree.families]);
  const directLineagePersonIds = useMemo(() =>
    directLineageIds(people, canonicalTree.families, canonicalTree.childRows),
    [canonicalTree.childRows, canonicalTree.families, people]);
  const lineageControlsByPersonId = useMemo(() =>
    lineageControls(people, canonicalTree.families, canonicalTree.childRows),
    [canonicalTree.childRows, canonicalTree.families, people]);

  const founderIds = useMemo(
    () => findFounderIds(people, canonicalTree.families, canonicalTree.childRows),
    [people, canonicalTree.families, canonicalTree.childRows],
  );
  // Người trực hệ để tô màu thẻ: con cháu có cha mẹ trong cây, cộng thủy tổ ở gốc
  // (người chồng của cặp gốc, hoặc người gốc không có chồng).
  const bloodLinePersonIds = useMemo(() =>
    bloodLineIds(canonicalTree.families, directLineagePersonIds, founderIds),
    [canonicalTree.families, directLineagePersonIds, founderIds]);

  return {
    selectedCoupleNode, pathHighlight, selectedRelatedIds, childCountByParentId, lineageControlsByPersonId,
    founderIds, bloodLinePersonIds,
  };
}

export function useEditorScene(editor, layout) {
  const { clan, enableRealtime, currentAccount, people, canonicalTree, canEditAll } = editor;
  const { treeStyle, lineRoutes } = layout;
  const treeSearch = useTreeSearch(people);
  const accountPersonId = resolveSelfPersonId(currentAccount, people);
  const collapseStorageKey = buildCollapseStorageKey(currentAccount?.account_id ?? currentAccount?.accountId ?? currentAccount?.id, clan?.id);
  const treeViewMode = useTreeViewMode({
    people,
    families: canonicalTree.families,
    childRows: canonicalTree.childRows,
    storageKey: collapseStorageKey,
    selfPersonId: accountPersonId,
  });
  const treeRealtime = useTreeRealtime({
    clanId: clan?.id,
    enabled: enableRealtime,
  });
  const visiblePeople = treeViewMode.visibleData.people;
  const visibleFamilies = treeViewMode.visibleData.families;
  const visibleChildRows = treeViewMode.visibleData.childRows;
  const { people: placedPeople, routes, references, routeShift } = useCompactLayout(editor, treeViewMode.visibleData, lineRoutes);
  const { renderPeople, renderPersonById, displayTree, lines, canvasSize } = useTreeScene({
    people: placedPeople,
    families: visibleFamilies,
    childRows: visibleChildRows,
    cardOrientation: treeStyle.cardOrientation,
    referencePlacements: references,
    lineRoutes: routes,
    withControls: canEditAll,
  });
  const displayNodes = displayTree.nodes;
  const displayNodeByPersonId = displayTree.nodeByPersonId;
  const displayNodeByPersonIdRef = useRef(displayNodeByPersonId);
  useLayoutEffect(() => {
    displayNodeByPersonIdRef.current = displayNodeByPersonId;
  }, [displayNodeByPersonId]);
  const generationLanes = useMemo(
    () => buildGenerationLanes(displayNodes, treeStyle.showGenerations),
    [displayNodes, treeStyle.showGenerations],
  );
  const lineage = useLineage(editor, displayNodes);

  return {
    treeSearch, accountPersonId, treeViewMode, treeRealtime, visiblePeople, visibleFamilies,
    visibleChildRows, renderPeople, renderPersonById, displayNodes, displayNodeByPersonId,
    displayNodeByPersonIdRef, routeShift, lines, canvasSize, generationLanes, ...lineage,
  };
}
