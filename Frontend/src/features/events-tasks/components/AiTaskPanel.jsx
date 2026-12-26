import DateInput from "../../../shared/components/DateInput";
import { suggestionFields } from "../model/taskForms.js";
import MemberCombobox from "./MemberCombobox";
import { AiTaskHeader, AiTaskPrompt } from "./AiPrompts";

function AiTaskFields({
  t, task, titleOk, descriptionOk, dueDateOk, assigneeOk, updateAiTaskSuggestion, members, bulkAssigning,
}) {
  return (
    <div className="ai-task-fields ai-task-fields-compact" style={{ display: 'grid', gap: '12px' }}>
      <label className={!titleOk ? "field-invalid" : ""}>
        <span style={{ display: 'block', color: 'var(--color-ink-brown-1)', fontSize: '0.8rem', marginBottom: '4px' }}>{t("eventsTasks.form.title")}</span>
        <input
          value={task.title}
          onChange={(event) => updateAiTaskSuggestion(task.id, { title: event.target.value })}
          placeholder={t("eventsTasks.placeholders.enterTaskTitle")}
          style={{ width: '100%', background: 'var(--color-white)', border: '1px solid rgb(215, 198, 170)', borderRadius: '8px', padding: '8px', color: 'rgb(17, 24, 39)' }}
        />
      </label>

      <label className={!dueDateOk ? "field-invalid" : ""}>
        <span style={{ display: 'block', color: 'var(--color-ink-brown-1)', fontSize: '0.8rem', marginBottom: '4px' }}>{t("eventsTasks.form.deadline")}</span>
        <DateInput
          value={task.due_date || ""}
          onChange={(event) => updateAiTaskSuggestion(task.id, { due_date: event.target.value })}
        />
      </label>

      <label className={!descriptionOk ? "field-invalid" : "ai-task-desc"}>
        <span style={{ display: 'block', color: 'var(--color-ink-brown-1)', fontSize: '0.8rem', marginBottom: '4px' }}>{t("eventsTasks.form.description")}</span>
        <textarea
          rows={2}
          value={task.description}
          onChange={(event) => updateAiTaskSuggestion(task.id, { description: event.target.value })}
          placeholder={t("eventsTasks.placeholders.enterDescription")}
          style={{ width: '100%', background: 'var(--color-white)', border: '1px solid rgb(215, 198, 170)', borderRadius: '8px', padding: '8px', color: 'rgb(17, 24, 39)', resize: 'vertical' }}
        />
      </label>

      <div className={!assigneeOk ? "task-field field-invalid" : "task-field"}>
        <span style={{ display: 'block', color: 'var(--color-ink-brown-1)', fontSize: '0.8rem', marginBottom: '4px' }}>{t("eventsTasks.form.assignee")}</span>
        <MemberCombobox
          members={members}
          value={task.member_account_ids || []}
          disabled={bulkAssigning || !members.length}
          onChange={(memberIds) => updateAiTaskSuggestion(task.id, { member_account_ids: memberIds })}
        />
      </div>

      {task.suggested_role && (
        <div className="ai-task-role" style={{ fontSize: '0.8rem', color: 'var(--color-gold-metal)', background: 'rgba(212, 175, 55, 0.1)', padding: '6px 10px', borderRadius: '8px' }}>
          {t("eventsTasks.placeholders.suggestion")}: <strong>{task.suggested_role}</strong>
        </div>
      )}
    </div>
  );
}

function AiTaskCard({
  t, task, members, bulkAssigning, updateAiTaskSuggestion, removeAiTaskSuggestion, submitSingleAiTaskSuggestion,
}) {
  const fields = suggestionFields(task, bulkAssigning);
  const { canSend } = fields;

  return (
    <article className="ai-task-card ai-task-card-compact" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '16px', padding: '1rem', marginBottom: '1rem' }}>
      <div className="ai-task-card-top" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
        <label className="ai-task-check" style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={Boolean(task.selected)}
            onChange={(event) => updateAiTaskSuggestion(task.id, { selected: event.target.checked })}
          />
          <span style={{ color: 'var(--color-ink-brown-1)', fontSize: '0.9rem' }}>{t("common.select")}</span>
        </label>

        <div className="ai-task-top-actions" style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
          <span className={canSend ? "ai-task-valid is-ok" : "ai-task-valid is-warning"} style={{ fontSize: '0.8rem', color: canSend ? 'rgb(74, 222, 128)' : 'rgb(251, 191, 36)' }}>
            {canSend ? t("eventsTasks.placeholders.infoComplete") : t("eventsTasks.placeholders.infoIncomplete")}
          </span>
          <button aria-label={t("common.delete")} className="task-icon-btn is-danger" type="button" onClick={() => removeAiTaskSuggestion(task.id)} style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', color: 'rgb(239, 68, 68)', width: '32px', height: '32px', borderRadius: '8px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '1.2rem' }}>delete</span>
          </button>
        </div>
      </div>

      <AiTaskFields
        t={t} task={task} {...fields} updateAiTaskSuggestion={updateAiTaskSuggestion}
        members={members} bulkAssigning={bulkAssigning}
      />

      <div className="ai-task-card-actions" style={{ marginTop: '1rem' }}>
        <button className="task-btn task-btn-primary" type="button" onClick={() => submitSingleAiTaskSuggestion(task)} disabled={!canSend} style={{ width: '100%' }}>
          <span className="material-symbols-outlined">send</span>
          {t("eventsTasks.actions.sendThisTask")}
        </button>
      </div>
    </article>
  );
}

export default function AiTaskPanel({ t, ai, members, bulkAssigning, submitSingleAiTaskSuggestion, VoiceRecorder }) {
  const { aiTaskSuggestions, updateAiTaskSuggestion, removeAiTaskSuggestion } = ai;
  return (
    <section className="premium-dark-glass ai-task-panel event-ai-panel" style={{ padding: '1.5rem' }}>
      <AiTaskHeader t={t} {...ai} />
      <AiTaskPrompt t={t} {...ai} VoiceRecorder={VoiceRecorder} />

      {aiTaskSuggestions.length ? (
        <div className="ai-task-grid ai-task-grid-compact" style={{ marginTop: '1.5rem' }}>
          {aiTaskSuggestions.map((task) => (
            <AiTaskCard
              key={task.id} t={t} task={task} members={members} bulkAssigning={bulkAssigning}
              updateAiTaskSuggestion={updateAiTaskSuggestion} removeAiTaskSuggestion={removeAiTaskSuggestion}
              submitSingleAiTaskSuggestion={submitSingleAiTaskSuggestion}
            />
          ))}
        </div>
      ) : (
        <div className="task-empty ai-empty" style={{ padding: '3rem', textAlign: 'center', color: 'rgba(255,255,255,0.3)' }}>{t("eventsTasks.placeholders.noAiTasks")}</div>
      )}
    </section>
  );
}
