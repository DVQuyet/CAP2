import { fullName } from "../../utils/tree-editor/treePersonUtils.js";
import GenealogyAuditDialog from "./GenealogyAuditDialog";
import { blankCreateForm } from "../../utils/tree-editor/blankCreateForm.js";
import TreeExportDialog from "./TreeExportDialog";
import { MissingInfoDialog } from "./MissingInfoDialog.jsx";
import PersonActionDialog from "./PersonActionDialog.jsx";
import { CreatePersonDialog, PersonInspector, QuickCreateRelationDialog, RelationSelectDialog, ArchivedMembersDialog } from "./index.js";
import { GenealogyAiDialog } from "./GenealogyAiDialog.jsx";
import PersonFacts from "./PersonFacts.jsx";
import "./CoupleInspector.css";
import { useViewerKinship } from "../../hooks/useViewerKinship.js";
import { branchHeadOf } from "../../model/branchHead.js";

function CoupleInspector({ editor, scene, dialogs, navigation, person, exporting }) {
  const { t, canonicalTree, canEditAll, setSelectedCoupleId } = editor;
  const { selectedCoupleNode } = scene;
  const { setDialog } = dialogs;
  const { focusPerson } = navigation;
  const { openPersonEditor } = person;
  return (
    <div className="fte-inspectorOverlay fte-coupleOverlay" role="presentation">
      <aside className="fte-inspector fte-coupleInspector" role="dialog" aria-modal="false" onMouseDown={(event) => event.stopPropagation()}>
        <div className="fte-inspectorHeader">
          <div>
            <span>{t("tree.couple.eyebrow")}</span>
            <h3>{fullName(selectedCoupleNode.husband, t("tree.card.fallbackName"))}</h3>
            <p>{fullName(selectedCoupleNode.wife, t("tree.card.fallbackName"))}</p>
          </div>
          <button
            type="button"
            className="fte-iconButton"
            onClick={() => setSelectedCoupleId(null)}
            title={t("common.close")} aria-label={t("common.close")}
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <div className="fte-coupleInspectorChildren">
          <strong>{t("tree.couple.children")}</strong>
          {selectedCoupleNode.children.length ? (
            <div>
              {selectedCoupleNode.children.map((child) => (
                <button key={child.id} type="button" onClick={() => focusPerson(child.id, { scale: 1.1 })}>
                  {fullName(child, t("tree.card.fallbackName"))}
                </button>
              ))}
            </div>
          ) : (
            <p>{t("tree.couple.noChildren")}</p>
          )}
        </div>
        <div className="fte-inspectorActions">
          <button type="button" onClick={() => openPersonEditor(selectedCoupleNode.husband)}>
            <span className="material-symbols-outlined">man</span>
            {t("tree.couple.editHusband")}
          </button>
          <button type="button" onClick={() => openPersonEditor(selectedCoupleNode.wife)}>
            <span className="material-symbols-outlined">woman</span>
            {t("tree.couple.editWife")}
          </button>
          <button
            type="button"
            disabled={!canEditAll}
            onClick={() => {
              setDialog({
                relation: "child",
                sourcePersonId: selectedCoupleNode.husband.id,
                form: blankCreateForm("child", selectedCoupleNode.husband, selectedCoupleNode.wife),
              });
              setSelectedCoupleId(null);
            }}
          >
            <span className="material-symbols-outlined">person_add</span>
            {t("tree.couple.addChild")}
          </button>
          <button type="button" onClick={() => exporting.openBranchExport(branchHeadOf(selectedCoupleNode, canonicalTree.childRows).id)}>
            <span className="material-symbols-outlined" aria-hidden="true">download</span>
            {t("tree.export.branchAction")}
          </button>
        </div>
      </aside>
    </div>
  );
}

function EditorPersonInspector({ editor, scene, person, creation, exporting, missing }) {
  const { t, clan, people, canonicalTree, canEditAll, setSelectedId, setFocusedPersonId, selectedPerson, selectedSpouse, saving } = editor;
  const { treeRealtime, accountPersonId } = scene;
  const { handleSavePerson, handleDeletePerson, selectedCanEdit, selectedNotice } = person;
  const { openCreateDialog } = creation;
  // Tài khoản không gắn với ai trên cây (vd quản trị hệ thống) thì không có cách gọi: không hỏi máy chủ.
  const kinship = useViewerKinship({ clanId: accountPersonId ? clan?.id || clan?.clan_id : null, tree: canonicalTree, personId: selectedPerson?.id });
  return (
    <PersonInspector
      person={selectedPerson}
      spouse={selectedSpouse}
      saving={saving}
      canEdit={selectedCanEdit}
      canEditRole={canEditAll && selectedCanEdit}
      canEditRelations={canEditAll && selectedCanEdit}
      canDelete={canEditAll && selectedCanEdit}
      notice={selectedNotice}
      focusField={missing?.focusField || null}
      facts={selectedPerson ? (
        <>
          <PersonFacts person={selectedPerson} people={people} families={canonicalTree.families} childRows={canonicalTree.childRows} kinship={kinship} />
          <div className="fte-inspectorActions">
            <button type="button" onClick={() => exporting.openBranchExport(selectedPerson.id)}>
              <span className="material-symbols-outlined" aria-hidden="true">download</span>
              {t("tree.export.branchAction")}
            </button>
          </div>
        </>
      ) : null}
      onClose={() => {
        if (selectedPerson && selectedCanEdit) treeRealtime.stopEditing(selectedPerson.id);
        setSelectedId(null);
        setFocusedPersonId(null);
      }}
      onSave={handleSavePerson}
      onDelete={handleDeletePerson}
      onCreateRelation={openCreateDialog}
    />
  );
}

function RelationDialogs({ editor, dialogs, creation, relations }) {
  const { people, canonicalTree, setSelectedId, selectedPerson, setStatus } = editor;
  const {
    dialog, setDialog, relationDialog, setRelationDialog, setQuickCreateDialog, setTreeRelationPicker,
    dialogSaving, dialogSourcePerson, quickCreateSourcePerson,
  } = dialogs;
  const { openCreateDialogFromQuickRelation, submitCreateDialog } = creation;
  const { requestRelationPreview, submitRelationDialog, unlinkRelationDialog } = relations;
  return (
    <>
      {relationDialog ? <RelationSelectDialog
        relation={relationDialog.relation}
        selectedPerson={selectedPerson}
        people={people}
        families={canonicalTree.families}
        childRows={canonicalTree.childRows}
        value={relationDialog?.personId}
        saving={dialogSaving}
        relationOptions={relationDialog?.options || {}}
        onRelationOptionsChange={(options) => setRelationDialog((current) => (current ? { ...current, options } : current))}
        requestPreview={requestRelationPreview}
        onChange={(personId) => setRelationDialog((current) => (current ? { ...current, personId } : current))}
        onCancel={() => !dialogSaving && setRelationDialog(null)}
        onSubmit={submitRelationDialog}
        onUnlink={unlinkRelationDialog}
        onPickOnTree={() => {
          if (!selectedPerson) return;
          const relation = relationDialog?.relation;
          setTreeRelationPicker({ relation, sourcePersonId: selectedPerson.id, options: relationDialog?.options });
          setRelationDialog(null);
          setSelectedId(null);
          setStatus("");
        }}
      /> : null}

      <QuickCreateRelationDialog
        sourcePerson={quickCreateSourcePerson}
        onChoose={openCreateDialogFromQuickRelation}
        onCancel={() => !dialogSaving && setQuickCreateDialog(null)}
      />

      <CreatePersonDialog
        relation={dialog?.relation}
        form={dialog?.form}
        selectedPerson={dialogSourcePerson}
        saving={dialogSaving}
        families={canonicalTree.families}
        people={people}
        relationOptions={dialog?.relationOptions || {}}
        onRelationOptionsChange={(relationOptions) => setDialog((current) => (current ? { ...current, relationOptions } : current))}
        onChange={(form) => setDialog((current) => (current ? { ...current, form } : current))}
        onCancel={() => !dialogSaving && setDialog(null)}
        onSubmit={submitCreateDialog}
      />
    </>
  );
}

function ReviewDialogs({ editor, audit, dialogs, navigation }) {
  const { clan, onReload, people, canEditAll } = editor;
  const { auditOpen, setAuditOpen, validationErrors, applyAuditResult } = audit;
  const { archiveDialogOpen, setArchiveDialogOpen } = dialogs;
  const { focusPerson } = navigation;
  return (
    <>
      <GenealogyAuditDialog
        open={auditOpen}
        clanId={clan?.id}
        people={people} errors={validationErrors}
        canManage={canEditAll}
        onClose={() => setAuditOpen(false)}
        onFocusPerson={(personId) => {
          setAuditOpen(false);
          focusPerson(personId, { scale: 1.2 });
        }}
        onAudit={applyAuditResult}
        onChanged={async () => {
          await onReload?.();
        }}
      />
      {archiveDialogOpen && (
        <ArchivedMembersDialog
          people={people}
          onClose={() => setArchiveDialogOpen(false)}
          onReload={async () => {
            await onReload?.();
          }}
        />
      )}
    </>
  );
}

export function EditorDialogs({ editor, scene, layout, navigation, dialogs, person, creation, relations, audit, ai, exporting, missing, VoiceRecorder }) {
  const { t, canEditAll, selectedType, setCouplePersonAction } = editor;
  const { selectedCoupleNode } = scene;
  const { treeStyle, updateTreeStyle } = layout;
  const { coupleActionPerson } = dialogs;
  const { openPersonEditor } = person;
  const { openCreateDialogForPerson } = creation;
  const { genealogyAiOpen } = ai;
  return (
    <>
      {coupleActionPerson ? (
        <PersonActionDialog person={coupleActionPerson} canEditAll={canEditAll} onClose={() => setCouplePersonAction(null)} onCreate={openCreateDialogForPerson} onOpenEditor={openPersonEditor} onExportBranch={exporting.openBranchExport} />
      ) : null}

      {selectedType === "couple" && selectedCoupleNode ? (
        <CoupleInspector editor={editor} scene={scene} dialogs={dialogs} navigation={navigation} person={person} exporting={exporting} />
      ) : null}

      {genealogyAiOpen && <GenealogyAiDialog ai={ai} t={t} VoiceRecorder={VoiceRecorder} />}
      <EditorPersonInspector editor={editor} scene={scene} person={person} creation={creation} exporting={exporting} missing={missing} />
      {/* Sau bảng thông tin người để nằm trên bảng đó: xuất xong quay lại bảng, chữ đang sửa dở vẫn còn. */}
      {exporting.exportDialogOpen && <TreeExportDialog exporting={exporting} treeStyle={treeStyle} onTreeStyleChange={updateTreeStyle} />}
      <RelationDialogs editor={editor} dialogs={dialogs} creation={creation} relations={relations} />
      <ReviewDialogs editor={editor} audit={audit} dialogs={dialogs} navigation={navigation} />
      <MissingInfoDialog missing={missing} />
    </>
  );
}
