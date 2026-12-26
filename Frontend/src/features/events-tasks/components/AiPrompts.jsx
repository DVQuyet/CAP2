export function AiEventDialog({
  t, error, setShowAiEventModal, aiPrompt, setAiPrompt, aiLoading, voiceListening, toggleAiPromptVoiceInput,
  speechSupported, VoiceRecorder, appendAiPromptText, aiTaskCount, handleAiTaskCountChange, requestAiEventCreate,
}) {
  return (
    <div className="task-modal-backdrop" role="presentation" onMouseDown={() => setShowAiEventModal(false)}>
      <div className="task-modal-card ai-event-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <div className="task-modal-head">
          <div className="task-card-title">
            <span className="material-symbols-outlined">auto_awesome</span>
            <div>
              <h2>{t("eventsTasks.actions.aiCreateTitle")}</h2>
              <p>{t("eventsTasks.placeholders.aiCreateHelp")}</p>
            </div>
          </div>
          <button className="task-icon-btn" type="button" onClick={() => setShowAiEventModal(false)} aria-label={t("eventsTasks.actions.closeAi")}>
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <label className="ai-modal-field">
          <span>{t("eventsTasks.placeholders.aiPromptLabel")}</span>
          <div className="ai-prompt-input-wrap ai-prompt-input-wrap-textarea">
            <textarea
              value={aiPrompt}
              onChange={(event) => setAiPrompt(event.target.value)}
              rows={4}
              placeholder={t("eventsTasks.placeholders.aiPromptCreateExample")}
              disabled={aiLoading}
            />
            <button
              className={`ai-voice-btn ${voiceListening ? "is-listening" : ""}`}
              type="button"
              onClick={toggleAiPromptVoiceInput}
              disabled={aiLoading}
              aria-label={voiceListening ? t("common.stopVoice") : t("common.startVoice")}
              title={speechSupported ? t("common.startVoice") : t("common.speechUnsupported")}
            >
              <span className="material-symbols-outlined">{voiceListening ? "mic_off" : "mic"}</span>
            </button>
          </div>
          {!speechSupported && <VoiceRecorder disabled={aiLoading} onTranscript={appendAiPromptText} />}
          {voiceListening && <small className="ai-voice-status">{t("eventsTasks.placeholders.listening")}</small>}
        </label>
        <label className="ai-count-control ai-count-control-wide">
          <span>{t("eventsTasks.placeholders.aiTaskCountLabel")}</span>
          <input
            type="number"
            min="1"
            max="20"
            value={aiTaskCount}
            onChange={handleAiTaskCountChange}
          />
          <small>{t("eventsTasks.placeholders.aiMaxNotice")}</small>
        </label>
        {error && <div className="task-alert is-error" role="alert">{error}</div>}
        <div className="task-form-actions task-modal-actions">
          <button className="task-btn task-btn-primary" type="button" onClick={() => requestAiEventCreate()} disabled={aiLoading || !aiPrompt.trim()}>
            <span className="material-symbols-outlined">auto_awesome</span>
            {aiLoading ? t("eventsTasks.actions.aiGenerating") : t("eventsTasks.actions.aiFillForm")}
          </button>
          <button className="task-btn task-btn-ghost" type="button" onClick={() => setShowAiEventModal(false)}>
            {t("common.cancel")}
          </button>
        </div>
      </div>
    </div>
  );
}

export function AiTaskPrompt({
  t, aiPrompt, setAiPrompt, aiLoading, voiceListening, toggleAiPromptVoiceInput,
  requestAiTaskCreate, speechSupported, VoiceRecorder, appendAiPromptText,
}) {
  return (
    <div className="ai-inline-prompt" style={{ marginTop: '1.5rem', display: 'flex', gap: '10px' }}>
      <div className="ai-prompt-input-wrap" style={{ flex: 1, position: 'relative' }}>
        <input
          value={aiPrompt}
          onChange={(event) => setAiPrompt(event.target.value)}
          placeholder={t("eventsTasks.placeholders.aiPromptHint")}
          disabled={aiLoading}
          style={{ width: '100%', background: 'var(--color-white)', border: '1px solid rgb(215, 198, 170)', borderRadius: '12px', padding: '12px 45px 12px 12px', color: 'rgb(17, 24, 39)' }}
        />
        <button
          className={`ai-voice-btn ${voiceListening ? "is-listening" : ""}`}
          type="button"
          onClick={toggleAiPromptVoiceInput}
          disabled={aiLoading}
          aria-label={voiceListening ? t("common.stopVoice") : t("common.startVoice")}
          aria-pressed={voiceListening}
          style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: voiceListening ? 'rgb(239, 68, 68)' : 'var(--color-gold-metal)' }}
        >
          <span className="material-symbols-outlined">{voiceListening ? "mic_off" : "mic"}</span>
        </button>
      </div>
      <button className="task-btn task-btn-ghost" type="button" onClick={requestAiTaskCreate} disabled={aiLoading}>
        <span className="material-symbols-outlined">auto_awesome</span>
        {t("common.createMore")}
      </button>
      {!speechSupported && <VoiceRecorder disabled={aiLoading} onTranscript={appendAiPromptText} />}
    </div>
  );
}

export function AiTaskHeader({
  t, currentAiTaskTarget, aiTaskTotal, selectedAiTaskCount, aiTaskCount, handleAiTaskCountChange,
}) {
  return (
    <div className="ai-task-panel-head">
      <div>
        <span className="task-section-kicker" style={{ color: 'var(--color-gold-metal)', fontWeight: 800, fontSize: '0.75rem', textTransform: 'uppercase' }}>{t("eventsTasks.placeholders.aiSuggestions")}</span>
        <h3 style={{ color: 'rgb(255, 246, 220)', margin: '0.5rem 0' }}>{t("eventsTasks.placeholders.aiTasksGenerated")}</h3>
        <p style={{ color: 'var(--color-ink-brown-1)', fontSize: '0.9rem' }}>{t("eventsTasks.placeholders.aiTasksHelp")}</p>
        <div className="ai-count-notice" style={{ background: 'rgba(212, 175, 55, 0.1)', border: '1px solid rgba(212, 175, 55, 0.2)', borderRadius: '12px', padding: '12px', marginTop: '1rem' }}>
          <div className="ai-count-notice-icon" style={{ color: 'var(--color-gold-metal)' }}>
            <span className="material-symbols-outlined">info</span>
          </div>
          <div className="ai-count-notice-body">
            <strong style={{ color: 'rgb(255, 246, 220)' }}>{t("eventsTasks.placeholders.aiStatus")}</strong>
            <div className="ai-count-notice-grid">
              <span><b style={{ color: 'var(--color-gold-metal)' }}>{currentAiTaskTarget}</b> {t("eventsTasks.placeholders.requested")}</span>
              <span><b style={{ color: 'var(--color-gold-metal)' }}>{aiTaskTotal}</b> {t("eventsTasks.placeholders.generated")}</span>
              <span><b style={{ color: 'var(--color-gold-metal)' }}>{selectedAiTaskCount}</b>/{aiTaskTotal || currentAiTaskTarget} {t("eventsTasks.placeholders.selected")}</span>
            </div>
          </div>
        </div>
      </div>
      <div className="ai-task-head-actions">
        <label className="ai-count-control">
          <span style={{ color: 'var(--color-ink-brown-1)' }}>{t("eventsTasks.placeholders.aiTaskCount")}</span>
          <input
            type="number"
            min="1"
            max="20"
            value={aiTaskCount}
            onChange={handleAiTaskCountChange}
            style={{ background: 'var(--color-white)', border: '1px solid rgb(215, 198, 170)', color: 'rgb(17, 24, 39)' }}
          />
          <small style={{ color: 'rgba(255,255,255,0.4)' }}>{t("eventsTasks.placeholders.aiMaxNotice")}</small>
        </label>
      </div>
    </div>
  );
}
