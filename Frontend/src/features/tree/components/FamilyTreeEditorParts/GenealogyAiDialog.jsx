import { aiRelationshipTypeLabel } from "../../utils/tree-editor/genealogyAiDraft.js";
import { GenealogyAiFields } from "./GenealogyAiFields.jsx";

function AiComposer({ ai, t, VoiceRecorder }) {
  const {
    genealogyAiPrompt, setGenealogyAiPrompt, genealogyAiError, genealogyAiLoading, genealogyAiSaving,
    genealogyVoiceListening, appendGenealogyAiTranscript, toggleGenealogyAiVoiceInput,
    submitGenealogyAiExtract,
  } = ai;
  return (
    <div className="fte-aiComposer">
      <label className="fte-aiPromptField">
        <span>{t("tree.genealogyAi.promptLabel")}</span>
        <div className="fte-aiVoiceRow">
          <div className="fte-aiVoiceControls">
            <button
              type="button"
              className={`fte-browserVoiceButton ${genealogyVoiceListening ? "is-listening" : ""}`}
              onClick={toggleGenealogyAiVoiceInput}
              disabled={genealogyAiLoading || genealogyAiSaving}
              title={genealogyVoiceListening ? t("common.stopVoice") : t("common.startVoice")}
              aria-label={genealogyVoiceListening ? t("common.stopVoice") : t("common.startVoice")}
            >
              <span className="material-symbols-outlined">{genealogyVoiceListening ? "mic_off" : "mic"}</span>
            </button>
            <VoiceRecorder
              disabled={genealogyAiLoading || genealogyAiSaving}
              maxSeconds={180}
              onTranscript={appendGenealogyAiTranscript}
            />
          </div>
          <small>{t("tree.genealogyAi.voiceHelp")}</small>
        </div>
        <textarea
          value={genealogyAiPrompt}
          onChange={(event) => setGenealogyAiPrompt(event.target.value)}
          placeholder={t("tree.genealogyAi.promptPlaceholder")}
          disabled={genealogyAiLoading || genealogyAiSaving}
          rows={6}
        />
      </label>

      {genealogyAiError ? (
        <div className="fte-aiError" role="alert">
          <span className="material-symbols-outlined">error</span>
          <span>{genealogyAiError}</span>
        </div>
      ) : null}

      <div className="fte-aiActions">
        <span>{t("tree.genealogyAi.draftNotice")}</span>
        <button
          type="button"
          className="fte-primaryButton"
          onClick={submitGenealogyAiExtract}
          disabled={genealogyAiLoading || genealogyAiSaving}
        >
          <span className="material-symbols-outlined">{genealogyAiLoading ? "progress_activity" : "auto_awesome"}</span>
          {genealogyAiLoading ? t("tree.genealogyAi.extracting") : t("tree.genealogyAi.extract")}
        </button>
      </div>
    </div>
  );
}

function AiSummary({ ai, t }) {
  const { genealogyAiResult } = ai;
  return (
    <>
      <div className="fte-aiSummary">
        <div>
          <strong>{genealogyAiResult.summary?.total_members_detected ?? genealogyAiResult.members.length}</strong>
          <span>{t("tree.genealogyAi.members")}</span>
        </div>
        <div>
          <strong>{genealogyAiResult.summary?.total_relationships_detected ?? genealogyAiResult.relationships.length}</strong>
          <span>{t("tree.genealogyAi.relationships")}</span>
        </div>
        <div>
          <strong>{genealogyAiResult.summary?.needs_human_review ? t("tree.genealogyAi.yes") : t("tree.genealogyAi.no")}</strong>
          <span>{t("tree.genealogyAi.needsReview")}</span>
        </div>
      </div>

      <div className="fte-aiResultGrid">
        <section className="fte-aiDraftSection">
          <h4>{t("tree.genealogyAi.members")}</h4>
          {genealogyAiResult.members.length ? (
            <div className="fte-aiDraftList">
              {genealogyAiResult.members.map((member) => (
                <div className="fte-aiDraftItem" key={member.temporary_id}>
                  <strong>{member.full_name || t("tree.genealogyAi.unknownName")}</strong>
                  <span>
                    {member.temporary_id}
                    {member.gender ? ` · ${member.gender}` : ""}
                    {member.birth_year ? ` · ${member.birth_year}` : ""}
                    {member.death_year ? ` - ${member.death_year}` : ""}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p>{t("tree.genealogyAi.emptyMembers")}</p>
          )}
        </section>

        <section className="fte-aiDraftSection">
          <h4>{t("tree.genealogyAi.relationships")}</h4>
          {genealogyAiResult.relationships.length ? (
            <div className="fte-aiDraftList">
              {genealogyAiResult.relationships.map((relation, index) => (
                <div className="fte-aiDraftItem" key={`${relation.type}-${index}`}>
                  <strong>{aiRelationshipTypeLabel(relation.type, t)}</strong>
                  <span>
                    {relation.type === "parent_child"
                      ? `${relation.parent || "?"} -> ${relation.child || "?"}`
                      : `${relation.from || "?"} -> ${relation.to || "?"}`}
                  </span>
                  {relation.evidence ? <small>{relation.evidence}</small> : null}
                </div>
              ))}
            </div>
          ) : (
            <p>{t("tree.genealogyAi.emptyRelationships")}</p>
          )}
        </section>
      </div>
    </>
  );
}

function AiReview({ ai, t }) {
  const { genealogyAiResult } = ai;
  return (
    <div className="fte-aiReviewGrid">
      <section className="fte-aiDraftSection">
        <h4>{t("tree.genealogyAi.uncertain")}</h4>
        {genealogyAiResult.uncertain_items.length ? (
          <div className="fte-aiDraftList">
            {genealogyAiResult.uncertain_items.map((item, index) => (
              <div className="fte-aiDraftItem" key={`uncertain-${index}`}>
                <strong>{item.reference_id || item.item_type || t("tree.genealogyAi.uncertain")}</strong>
                <span>{item.reason || item.field || t("tree.genealogyAi.needsReview")}</span>
              </div>
            ))}
          </div>
        ) : (
          <p>{t("tree.genealogyAi.emptyUncertain")}</p>
        )}
      </section>

      <section className="fte-aiDraftSection">
        <h4>{t("tree.genealogyAi.warnings")}</h4>
        {genealogyAiResult.warnings.length ? (
          <div className="fte-aiDraftList">
            {genealogyAiResult.warnings.map((warning, index) => (
              <div className="fte-aiDraftItem is-warning" key={`warning-${index}`}>
                <strong>{warning.warning_type || t("tree.genealogyAi.warning")}</strong>
                <span>{warning.message || t("tree.genealogyAi.needsReview")}</span>
              </div>
            ))}
          </div>
        ) : (
          <p>{t("tree.genealogyAi.emptyWarnings")}</p>
        )}
      </section>
    </div>
  );
}

export function GenealogyAiDialog({ ai, t, VoiceRecorder }) {
  const {
    setGenealogyAiOpen, genealogyAiResult, genealogyAiLoading, genealogyAiSaving,
    saveGenealogyAiDraftToTree,
  } = ai;
  return (
    <div className="fte-modalOverlay" role="presentation" onMouseDown={() => !genealogyAiLoading && !genealogyAiSaving && setGenealogyAiOpen(false)}>
      <div className="fte-modal fte-aiModal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <div className="fte-modalHeader">
          <div>
            <span>{t("tree.genealogyAi.eyebrow")}</span>
            <h3>{t("tree.genealogyAi.title")}</h3>
          </div>

          <button
            type="button"
            className="fte-iconButton"
            onClick={() => setGenealogyAiOpen(false)}
            disabled={genealogyAiLoading || genealogyAiSaving}
            title={t("common.close")} aria-label={t("common.close")}
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <AiComposer ai={ai} t={t} VoiceRecorder={VoiceRecorder} />
        {genealogyAiResult ? (
          <div className="fte-aiResult">
            <AiSummary ai={ai} t={t} />
            <GenealogyAiFields ai={ai} t={t} />
            {genealogyAiResult.uncertain_items.length || genealogyAiResult.warnings.length ? (
              <AiReview ai={ai} t={t} />
            ) : null}
            <div className="fte-aiSaveBar">
              <span>{t("tree.genealogyAi.saveNotice")}</span>
              <button type="button" className="fte-primaryButton" onClick={saveGenealogyAiDraftToTree} disabled={genealogyAiSaving || genealogyAiLoading}>
                <span className="material-symbols-outlined">{genealogyAiSaving ? "progress_activity" : "save"}</span>
                {genealogyAiSaving ? t("tree.genealogyAi.saving") : t("tree.genealogyAi.saveToTree")}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
