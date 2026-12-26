import { useCallback } from "react";
import HometownInput from "../HometownInput";

function ProfileNameFields({ t, basicForm, setBasicForm, updateBasicField }) {
  const handleFullNameChange = useCallback((event) => {
    const fullNameValue = event.target.value;
    const parts = fullNameValue.trim().split(/\s+/);

    let surname = "";
    let middle_name = "";
    let first_name = "";

    if (parts.length === 1 && parts[0] !== "") {
      first_name = parts[0];
    } else if (parts.length === 2) {
      surname = parts[0];
      first_name = parts[1];
    } else if (parts.length >= 3) {
      surname = parts[0];
      first_name = parts[parts.length - 1];
      middle_name = parts.slice(1, parts.length - 1).join(" ");
    }

    setBasicForm((prev) => ({
      ...prev,
      display_name: fullNameValue,
      surname,
      middle_name,
      first_name,
    }));
  }, [setBasicForm]);

  return (
    <>
      <label className="profile-drawer-full">
        <span>{t("shared.profile.displayNameHint")}</span>
        <input
          name="display_name"
          value={basicForm.display_name}
          onChange={handleFullNameChange}
          placeholder={t("shared.profile.examples.fullName")}
        />
      </label>

      <label>
        <span>{t("shared.profile.surname")}</span>
        <input
          name="surname"
          value={basicForm.surname}
          onChange={updateBasicField}
          placeholder={t("shared.profile.examples.surname")}
        />
      </label>

      <label>
        <span>{t("shared.profile.middleName")}</span>
        <input
          name="middle_name"
          value={basicForm.middle_name}
          onChange={updateBasicField}
          placeholder={t("shared.profile.examples.middleName")}
        />
      </label>

      <label>
        <span>{t("common.firstName")}</span>
        <input
          name="first_name"
          value={basicForm.first_name}
          onChange={updateBasicField}
          placeholder={t("shared.profile.examples.firstName")}
        />
      </label>
    </>
  );
}

export default function ProfileBasicInfo({ t, basicForm, setBasicForm, loading, savingBasic, saveBasicInfo }) {
  const updateBasicField = useCallback((event) => {
    const { name, value } = event.target;
    setBasicForm((prev) => ({ ...prev, [name]: value }));
  }, [setBasicForm]);

  return (
    <section className="profile-drawer-card">
      <div className="profile-drawer-card-title">
        <span className="material-symbols-outlined">badge</span>
        <div>
          <h3>{t("shared.profile.basicInfo")}</h3>
          <p>{t("shared.profile.basicInfoHelp")}</p>
        </div>
      </div>

      <div className="profile-drawer-grid">
        <ProfileNameFields
          t={t} basicForm={basicForm} setBasicForm={setBasicForm} updateBasicField={updateBasicField}
        />

        <label>
          <span>{t("auth.login.emailPlaceholder")}</span>
          <input
            name="email"
            type="email"
            value={basicForm.email}
            onChange={updateBasicField}
            placeholder="email@example.com"
          />
        </label>

        <label>
          <span>{t("common.hometown")}</span>
          <HometownInput name="hometown" value={basicForm.hometown} onChange={updateBasicField} placeholder={t("shared.profile.examples.hometown")} />
        </label>

        <label>
          <span>{t("shared.profile.generation")}</span>
          <input
            name="generation"
            type="number"
            min="1"
            value={basicForm.generation}
            onChange={updateBasicField}
            placeholder={t("shared.profile.examples.generation")}
          />
        </label>
      </div>

      <button
        type="button"
        className="profile-drawer-primary"
        onClick={saveBasicInfo}
        disabled={loading || savingBasic}
      >
        <span className="material-symbols-outlined">save</span>
        {savingBasic ? t("shared.upload.saving") : t("shared.profile.saveBasic")}
      </button>
    </section>
  );
}
