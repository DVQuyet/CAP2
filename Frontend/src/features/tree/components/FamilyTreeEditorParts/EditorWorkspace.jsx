import { TransformComponent, TransformWrapper } from "react-zoom-pan-pinch";
import TreeToolbar from "../TreeToolbarParts/TreeToolbar";
import TreeMobileControls from "../TreeToolbarParts/TreeMobileControls";
import TreeZoomControls from "../TreeToolbarParts/TreeZoomControls";
import { TreeLinesLayer, TreeNodesLayer } from "../TreeCanvasLayers";
import { TreeEmptyState, TreeLoadingState } from "../TreeCanvasState";
import { motionMs } from "../../utils/tree-editor/treeFlash";
import { MOBILE_MIN_ZOOM } from "../../model/viewportFit.js";
import { fullName, toInt } from "../../utils/tree-editor/treePersonUtils.js";
import TreeCanvasTitle from "./TreeCanvasTitle.jsx";
import { MissingNextBar } from "./MissingNextBar.jsx";
import PathBanner from "./PathBanner.jsx";
import TreeRevisionNotice from "./TreeRevisionNotice.jsx";
import { CenterNoticeDialog } from "./index.js";
import { DEFAULT_TREE_TITLE_LABEL } from "../../utils/tree-editor/treeStyle.js";

function EditorNotices({ editor, dialogs, audit, navigation }) {
  const { t, status, setStatus, constraintNotice, setConstraintNotice, billingWarning } = editor;
  const { treeRelationPicker, setTreeRelationPicker, treeRelationSource } = dialogs;
  const { validationErrors, validationIssueRows } = audit;
  const { focusPerson } = navigation;
  return (
    <>
      {billingWarning ? (
        <div className="fte-billingWarning">
          <div>
            <strong>{t("tree.messages.billingLimit")}</strong>
            <p>{billingWarning.message}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              window.location.href = "/manager/billing";
            }}
          >
            <span className="material-symbols-outlined">workspace_premium</span>
            {t("tree.messages.billingUpgrade")}
          </button>
        </div>
      ) : null}

      {status ? <div className="fte-status" role="status" aria-live="polite">{status}</div> : null}
      {validationIssueRows.length ? (
        <div className="fte-validationPanel" role="status" aria-live="polite">
          <div className="fte-validationPanelHead">
            <strong>{t("tree.messages.validationTitle")}</strong>
            <span>{t("tree.messages.validationSummary", { count: validationErrors.size })}</span>
          </div>
          <div className="fte-validationList">
            {validationIssueRows.slice(0, 12).map((issue, index) => (
              <button
                key={`${issue.personId}-${index}-${issue.message}`}
                type="button"
                onClick={() => focusPerson(issue.personId, { scale: 1.2 })}
              >
                <span className="material-symbols-outlined">warning</span>
                <strong>{issue.personName}{issue.generation ? ` - ${t("tree.card.generation", { count: issue.generation })}` : ""}</strong>
                <small>{issue.message}</small>
              </button>
            ))}
            {validationIssueRows.length > 12 ? (
              <span className="fte-validationMore">{t("tree.messages.validationMore", { count: validationIssueRows.length - 12 })}</span>
            ) : null}
          </div>
        </div>
      ) : null}
      {constraintNotice ? <CenterNoticeDialog message={constraintNotice} onClose={() => setConstraintNotice("")} /> : null}
      {treeRelationPicker ? (
        <div className="fte-treePickFloating" role="status" aria-live="polite">
          <div>
            <strong>{t("tree.messages.treePickHint", { relation: t(`tree.relations.${treeRelationPicker.relation}`), name: treeRelationSource ? fullName(treeRelationSource) : t("tree.card.fallbackName") })}</strong>
          </div>
          <button type="button" onClick={() => { setTreeRelationPicker(null); setStatus(""); }}>{t("common.cancel")}</button>
        </div>
      ) : null}
    </>
  );
}

function CanvasTitle({ editor, view, layout, title }) {
  const { clan, t, canEditAll } = editor;
  const { isTreeMobile } = view;
  const { treeTitleLabel } = layout;
  const {
    draggingTitleLabel, updateTreeTitleLabel, resizeTreeTitleLabel, resetTreeTitleLabel, beginTreeTitleDrag,
    moveTreeTitleDrag, endTreeTitleDrag,
  } = title;
  const defaultTreeTitleText = String(clan?.clan_name || t("tree.card.fallbackName")).toUpperCase();
  return (
    <TreeCanvasTitle
      text={defaultTreeTitleText}
      label={{ ...treeTitleLabel, inputColor: treeTitleLabel.color, color: treeTitleLabel.color === DEFAULT_TREE_TITLE_LABEL.color ? undefined : treeTitleLabel.color }}
      mobile={isTreeMobile}
      editable={canEditAll}
      dragging={draggingTitleLabel}
      dragHandlers={isTreeMobile ? undefined : { onPointerDown: beginTreeTitleDrag, onPointerMove: moveTreeTitleDrag, onPointerUp: endTreeTitleDrag, onPointerCancel: endTreeTitleDrag }}
      onUpdate={updateTreeTitleLabel}
      onResize={resizeTreeTitleLabel}
      onReset={resetTreeTitleLabel}
    />
  );
}

function EditorCanvas({ editor, view, scene, layers, drag, dialogs, children }) {
  const { t, canEditAll } = editor;
  const { treeRef, laneLabelsRef, zoomLevel, isTreeMobile } = view;
  const { canvasSize, generationLanes, pathHighlight, selectedRelatedIds } = scene;
  const { stableBeginLineDrag, visibleLines, visibleNodes, cardLayerContext } = layers;
  const { bulkMoveMode, bulkSelectionRect, beginBulkSelection, draggingLineId } = drag;
  const { treeRelationPicker } = dialogs;
  return (
    <div
      id="family-tree"
      ref={treeRef}
      className={`fte-canvas ${treeRelationPicker ? "is-relation-picking" : ""} ${bulkMoveMode ? "is-bulkMoveMode" : ""} ${zoomLevel === "far" ? "is-zoomFar" : zoomLevel === "mid" ? "is-zoomMid" : ""}`}
      style={{ width: canvasSize.width, height: canvasSize.height }}
      onPointerDown={beginBulkSelection}
    >
      {bulkSelectionRect ? (
        <div
          className="fte-bulkSelectionRect"
          style={{
            left: bulkSelectionRect.x,
            top: bulkSelectionRect.y,
            width: bulkSelectionRect.width,
            height: bulkSelectionRect.height,
          }}
        />
      ) : null}
      {!isTreeMobile && children}
      {generationLanes.map((lane) => (
        <div
          key={`lane-${lane.generation}`}
          className={`fte2-lane ${lane.striped ? "is-striped" : ""}`}
          style={{ left: lane.left, top: lane.top, width: lane.width, height: lane.height }}
          aria-hidden="true"
        />
      ))}
      <TreeLinesLayer
        width={canvasSize.width}
        height={canvasSize.height}
        lines={visibleLines}
        selectedRelatedIds={selectedRelatedIds}
        pathHighlight={pathHighlight}
        draggingLineId={draggingLineId}
        canEditAll={canEditAll}
        onLinePointerDown={stableBeginLineDrag}
      />
      <TreeNodesLayer nodes={visibleNodes} ctx={cardLayerContext} />
      {/* Nhãn "Đời N" nằm trên thẻ và dính mép trái vùng nhìn (--fte-view-left do useTreeViewport ghi). */}
      <div className="fte2-laneLabels" ref={laneLabelsRef} aria-hidden="true">
        {generationLanes.map((lane) => (
          <span key={`lane-label-${lane.generation}`} className="fte2-laneLabel" style={{ "--lane-left": lane.left, left: lane.left, top: lane.top + lane.height / 2 }}>
            {t("tree.lanes.generation", { count: lane.generation })}
          </span>
        ))}
      </div>
    </div>
  );
}

function EditorViewport({ editor, view, layout, scene, title, drag, dialogs, layers, creation }) {
  const { loading, onReload, people, canEditAll } = editor;
  const { viewportRef, isTreeMobile } = view;
  const { treeStyle } = layout;
  const { openCreateDialog } = creation;
  const canvasTitle = <CanvasTitle editor={editor} view={view} layout={layout} title={title} />;
  return (
    <div className="fte-viewport" ref={viewportRef} style={treeStyle.backgroundColor ? { "--fte-tree-bg": treeStyle.backgroundColor } : undefined}>
      {isTreeMobile && !loading && people.length > 0 && canvasTitle}
      {loading ? (
        <TreeLoadingState />
      ) : people.length === 0 ? (
        <TreeEmptyState canEditAll={canEditAll} onAddFirst={() => openCreateDialog("person")} onReload={onReload} />
      ) : (
        <TransformComponent wrapperClass="fte-transformWrapper" contentClass="fte-transformContent">
          <EditorCanvas editor={editor} view={view} scene={scene} layers={layers} drag={drag} dialogs={dialogs}>
            {canvasTitle}
          </EditorCanvas>
        </TransformComponent>
      )}
    </div>
  );
}

function WorkspaceControls({ editor, view, scene, navigation, fit, toolbar, zoomIn, zoomOut, revisionWatch }) {
  const { mobileSpeedDialActions, toolbarToolGroups, treeStyleControls } = toolbar;
  const { loading, people } = editor;
  const { scaleStore, treeDisplayMode, setTreeDisplayMode, treeFullscreen, isTreeMobile } = view;
  const { pathHighlight, founderIds, renderPersonById } = scene;
  const { focusPerson, clearPathHighlight, pathTour, stepPath, handleFindMe, treeSearchProps, rootSelectorProps } = navigation;
  const { fitTreeToScreen, toggleTreeFullscreen } = fit;
  // Về thủy tổ: người gốc ở đời nhỏ nhất (nhiều gốc thì lấy id nhỏ nhất); không có thì vừa khít cả cây.
  const handleGoToFounder = () => {
    const founder = people
      .filter((person) => founderIds.has(Number(person.id)))
      .sort((a, b) => (toInt(a.generation, 0) - toInt(b.generation, 0)) || (Number(a.id) - Number(b.id)))[0];
    if (!founder || !focusPerson(founder.id, { scale: 1.1 })) fitTreeToScreen(260);
  };
  return (
    <>
      {pathHighlight ? (
        <PathBanner count={pathHighlight.nodeIds.size} tour={pathTour} personById={renderPersonById} onStep={stepPath} onClear={clearPathHighlight} />
      ) : null}
      {revisionWatch?.stale ? <TreeRevisionNotice onReload={revisionWatch.reloadNow} /> : null}
      {!loading && people.length > 0 ? (
        <TreeZoomControls
          scaleStore={scaleStore} minScale={isTreeMobile ? MOBILE_MIN_ZOOM : 0.18} maxScale={2.6} compact={isTreeMobile}
          onZoomIn={() => zoomIn(0.16, motionMs(180))} onZoomOut={() => zoomOut(0.16, motionMs(180))} onFit={() => fitTreeToScreen(260, { fitAll: true })}
          onGoToMe={handleFindMe} onGoToFounder={handleGoToFounder} fullscreen={treeFullscreen} onToggleFullscreen={toggleTreeFullscreen}
        />
      ) : null}
      {isTreeMobile && !loading && people.length > 0 ? (
        <TreeMobileControls
          speedDialActions={mobileSpeedDialActions}
          search={treeSearchProps}
          rootSelector={rootSelectorProps}
          displayMode={treeDisplayMode}
          onDisplayModeChange={setTreeDisplayMode}
          toolGroups={toolbarToolGroups}
          styleControls={treeStyleControls}
        />
      ) : null}
    </>
  );
}

export function EditorWorkspace({ editor, view, layout, scene, title, drag, dialogs, layers, creation, audit, navigation, fit, toolbar, missing, revisionWatch }) {
  const { toolbarPrimaryActions, toolbarToolGroups, treeStyleControls } = toolbar;
  const { t, canEditLimited } = editor;
  const { transformApiRef, syncView, setTransformReady, treeDisplayMode, setTreeDisplayMode, isTreeMobile } = view;
  const { draggingTitleLabel } = title;
  const { bulkMoveMode, draggingLineId, draggingId } = drag;
  const { treeSearchProps, rootSelectorProps } = navigation;
  return (
    <TransformWrapper
      initialScale={isTreeMobile ? 0.68 : 0.85}
      minScale={isTreeMobile ? MOBILE_MIN_ZOOM : 0.18}
      maxScale={2.6}
      centerOnInit={false}
      limitToBounds={false}
      panning={{ disabled: bulkMoveMode || draggingId !== null || draggingLineId !== null || draggingTitleLabel, velocityDisabled: false }}
      doubleClick={{ disabled: true }}

      pinch={{ step: 5 }}
      velocityAnimation={{ sensitivity: 1.05, animationTime: 260 }}
      alignmentAnimation={{ sizeX: 0, sizeY: 0, animationTime: 220 }}
      onInit={(ref) => {
        transformApiRef.current = ref;
        syncView(ref?.state);
        setTransformReady((value) => value + 1);
      }}
      onTransform={(_ref, state) => syncView(state)}
    >
      {({ zoomIn, zoomOut }) => (
        <>
          {isTreeMobile ? null : (
            <TreeToolbar
              search={treeSearchProps}
              rootSelector={rootSelectorProps}
              displayMode={treeDisplayMode}
              onDisplayModeChange={setTreeDisplayMode}
              primaryActions={toolbarPrimaryActions}
              toolGroups={toolbarToolGroups}
              styleControls={treeStyleControls}
              badge={canEditLimited ? t("tree.toolbar.limitedEdit") : ""}
            />
          )}

          <EditorNotices editor={editor} dialogs={dialogs} audit={audit} navigation={navigation} />
          <div className="fte-workspace">
            <EditorViewport editor={editor} view={view} layout={layout} scene={scene} title={title}
              drag={drag} dialogs={dialogs} layers={layers} creation={creation} />
            <MissingNextBar missing={missing} />
            <WorkspaceControls editor={editor} view={view} scene={scene} navigation={navigation}
              fit={fit} toolbar={toolbar} zoomIn={zoomIn} zoomOut={zoomOut} revisionWatch={revisionWatch} />
          </div>
        </>
      )}
    </TransformWrapper>
  );
}
