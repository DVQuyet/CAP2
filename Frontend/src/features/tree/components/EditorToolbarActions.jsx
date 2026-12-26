import TreeStyleControls from "./TreeToolbarParts/TreeStyleControls";

export function buildToolbarActions({ editor, scene, fit, layout, title, drag, creation, exporting, audit, ai, dialogs, navigation, missing }) {
  const { loading, reloading, t, canEditAll, saving } = editor;
  const { treeViewMode } = scene;
  const {
    treeStyle, updateTreeStyle, saveLayoutToDatabase, resetLocalLayout, resetLayoutFromDatabase,
    applyAutoLayoutAndSave, resetLineRoutes,
  } = layout;
  const { resetTreeTitleLabel } = title;
  const { bulkMoveMode, toggleBulkMoveMode } = drag;
  const { openCreateDialog } = creation;
  const { openExportDialog } = exporting;
  const { handleValidateTree } = audit;
  const { openGenealogyAiDialog } = ai;
  const { setArchiveDialogOpen } = dialogs;
  const busy = loading || reloading || saving;

  const toolbarPrimaryActions = [
    { key: "add", icon: "person_add", label: t("tree.toolbar.addPerson"), primary: true, onClick: () => openCreateDialog("person"), disabled: busy, hidden: !canEditAll },
    { key: "auto", icon: "auto_fix_high", label: t("tree.toolbar.autoLayout"), title: t("tree.toolbar.autoLayoutHint"), onClick: applyAutoLayoutAndSave, disabled: busy, hidden: !canEditAll },
    { key: "save", icon: "save", label: t("tree.toolbar.saveLayout"), onClick: saveLayoutToDatabase, disabled: busy, hidden: !canEditAll },
    { key: "export", icon: "download", label: t("tree.toolbar.exportPng"), onClick: openExportDialog, disabled: busy },
  ];
  const toolbarToolGroups = [
    {
      key: "branches",
      label: t("tree.toolbar.groupBranches"),
      items: [
        { key: "expandAll", icon: "unfold_more", label: t("tree.toolbar.expandAll"), onClick: treeViewMode.expandAll },
        { key: "collapseDefault", icon: "unfold_less", label: t("tree.toolbar.collapseDefault"), onClick: treeViewMode.resetCollapse },
        { key: "resetView", icon: "restart_alt", label: t("tree.toolbar.resetView"), onClick: fit.resetView, disabled: busy },
      ],
    },
    {
      key: "layout",
      label: t("tree.toolbar.groupLayout"),
      items: [
        { key: "resetLines", icon: "alt_route", label: t("tree.toolbar.resetLines"), onClick: resetLineRoutes, disabled: busy, hidden: !canEditAll },
        { key: "bulk", icon: "select_all", label: bulkMoveMode ? t("tree.toolbar.bulkSelectOff") : t("tree.toolbar.bulkSelect"), onClick: toggleBulkMoveMode, disabled: busy, active: bulkMoveMode, hidden: !canEditAll },
        { key: "resetTitle", icon: "title", label: t("tree.toolbar.resetTitle"), onClick: resetTreeTitleLabel, disabled: busy, hidden: !canEditAll },
        { key: "reload", icon: "cloud_sync", label: t("tree.toolbar.reloadLayout"), onClick: resetLayoutFromDatabase, disabled: busy },
        { key: "clearLocal", icon: "delete_sweep", label: t("tree.toolbar.clearLocalLayout"), onClick: resetLocalLayout, disabled: busy },
      ],
    },
    {
      key: "data",
      label: t("tree.toolbar.groupData"),
      items: [
        { key: "validate", icon: "rule", label: t("tree.toolbar.validate"), onClick: handleValidateTree, disabled: busy },
        { key: "missing", icon: "fact_check", label: t("tree.missing.title"), onClick: missing.openList, disabled: busy || !editor.people.length },
        { key: "ai", icon: "auto_awesome", label: t("tree.genealogyAi.open"), onClick: openGenealogyAiDialog, disabled: busy, hidden: !canEditAll },
        { key: "archive", icon: "inventory_2", label: t("tree.toolbar.archive"), onClick: () => setArchiveDialogOpen(true), disabled: busy, hidden: !canEditAll },
      ],
    },
  ];

  const mobileSpeedDialActions = [
    { key: "add", icon: "person_add", label: t("tree.toolbar.addPerson"), onClick: () => openCreateDialog("person"), disabled: busy, hidden: !canEditAll },
    { key: "findMe", icon: "my_location", label: t("tree.toolbar.findMe"), onClick: navigation.handleFindMe },
    { key: "auto", icon: "auto_fix_high", label: t("tree.toolbar.autoLayout"), onClick: applyAutoLayoutAndSave, disabled: busy, hidden: !canEditAll },
    { key: "save", icon: "save", label: t("tree.toolbar.saveLayout"), onClick: saveLayoutToDatabase, disabled: busy, hidden: !canEditAll },
    { key: "export", icon: "download", label: t("tree.toolbar.exportPng"), onClick: openExportDialog, disabled: busy },
  ];

  const treeStyleControls = <TreeStyleControls treeStyle={treeStyle} onChange={updateTreeStyle} />;

  return { toolbarPrimaryActions, toolbarToolGroups, mobileSpeedDialActions, treeStyleControls };
}
