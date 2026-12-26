import LoadingState from "../../../shared/components/LoadingState";
import ErrorState from "../../../shared/components/ErrorState";
import { getReaderKey } from "../model/memoryForm.js";
import MemoryCapture from "./MemoryCapture.jsx";

function MemoryAccess({ t, form, visibilityOptions, updateField, choosingReaders, readers, toggleReader, privateQuota }) {
  return (
    <section className="memory-access-panel">
      <div className="memory-access-head">
        <div>
          <strong>{t("timeCapsule.postMemory.accessTitle")}</strong>
          <span>{t("timeCapsule.postMemory.accessDescription")}</span>
        </div>
      </div>

      <div className="memory-visibility-options" role="radiogroup" aria-label={t("timeCapsule.postMemory.accessTitle")}>
        {visibilityOptions.map((option) => (
          <button
            key={option.value}
            type="button"
            className={form.visibility === option.value ? "active" : ""}
            onClick={() => updateField("visibility", option.value)}
            aria-pressed={form.visibility === option.value}
          >
            <span className="material-symbols-outlined">{option.icon}</span>
            {option.label}
          </button>
        ))}
      </div>

      {form.visibility === "private" && (
        <div className="memory-reader-empty" role="note">
          {t("timeCapsule.privateQuota.note")}
          {privateQuota ? ` ${t("timeCapsule.privateQuota.usage", privateQuota)}` : ""}
        </div>
      )}

      {choosingReaders && readers.loading && <LoadingState count={2} />}
      {choosingReaders && readers.error && <ErrorState error={readers.error} onRetry={readers.reload} />}
      {choosingReaders && !readers.loading && !readers.error && (
        <div className="memory-reader-picker">
          {readers.data.length ? (
            readers.data.map((reader) => {
              const selected = (form.readers || []).some((item) => getReaderKey(item) === getReaderKey(reader));
              return (
                <label className={selected ? "memory-reader-option is-selected" : "memory-reader-option"} key={getReaderKey(reader)}>
                  <input type="checkbox" checked={selected} onChange={() => toggleReader(reader)} />
                  <span>
                    <strong>{reader.display_name || t("timeCapsule.defaultAuthor")}</strong>
                    <small>{[reader.generation ? t("timeCapsule.postMemory.readerGeneration", { generation: reader.generation }) : t("timeCapsule.postMemory.readerPersonId", { id: reader.person_id }), reader.email].filter(Boolean).join(" · ")}</small>
                  </span>
                </label>
              );
            })
          ) : (
            <div className="memory-reader-empty">{t("timeCapsule.postMemory.readerEmpty")}</div>
          )}
        </div>
      )}

      <label className="memory-schedule-field">
        <span>{t("timeCapsule.postMemory.scheduleLabel")}</span>
        <input
          type="datetime-local"
          value={form.scheduled_publish_at}
          onChange={(event) => updateField("scheduled_publish_at", event.target.value)}
        />
        <small>{t("timeCapsule.postMemory.scheduleHelp")}</small>
      </label>
    </section>
  );
}

export default function MemoryForm({
  t, isManager, readers, form, choosingReaders, submitting, privateQuota, visibilityOptions, updateField, toggleReader,
  resetForm, handleSubmit, filePreview, uploading, handleFileChange, removeAttachedMedia, capture,
}) {
  return (
    <form className="memory-form" onSubmit={handleSubmit}>
      <div className="memory-form-head">
        <div>
          <h3>{t("timeCapsule.postMemory.title")}</h3>
          <p>{isManager ? t("timeCapsule.postMemory.managerNotice") : t("timeCapsule.postMemory.memberNotice")}</p>
        </div>
        <span className="memory-form-badge">{t("timeCapsule.postMemory.mediaBadge")}</span>
      </div>

      <label className="memory-field">
        <span>{t("common.title")}</span>
        <input value={form.title} onChange={(event) => updateField("title", event.target.value)} placeholder={t("timeCapsule.postMemory.titlePlaceholder")} />
      </label>

      <label className="memory-field">
        <span>{t("common.content")}</span>
        <textarea rows={5} value={form.content} onChange={(event) => updateField("content", event.target.value)} placeholder={t("timeCapsule.postMemory.contentPlaceholder")} />
      </label>

      <MemoryAccess
        t={t} form={form} visibilityOptions={visibilityOptions} updateField={updateField}
        choosingReaders={choosingReaders} readers={readers} toggleReader={toggleReader} privateQuota={privateQuota}
      />

      <MemoryCapture
        t={t} capture={capture} uploading={uploading} submitting={submitting}
        handleFileChange={handleFileChange} filePreview={filePreview} removeAttachedMedia={removeAttachedMedia}
      />

      <div className="memory-actions">
        <button type="button" className="time-capsule-secondary" onClick={resetForm} disabled={submitting || uploading}>{t("timeCapsule.postMemory.clearForm")}</button>
        <button type="submit" className="time-capsule-primary" disabled={submitting || uploading}>{submitting ? t("common.submitting") : t("timeCapsule.postMemory.submit")}</button>
      </div>
    </form>
  );
}
