import { useMemo } from "react";
import { useLanguage } from "../../../../i18n/LanguageContext";
import { todayIsoDate } from "../../../../shared/utils/dateFormat";
import { LIVING_STATUS, livingStatus } from "../../model/livingStatus.js";
import { familyCounts, personAge } from "../../model/personFacts.js";
import { KINSHIP_STATUS, kinshipGloss } from "../../model/viewerKinship.js";
import "./PersonFacts.css";

const LONG_LIFE_AGE = 60; // từ 60 tuổi mới gọi là "hưởng thọ"

function KinshipLine({ kinship, person }) {
  const { t } = useLanguage();
  const { status, label } = kinship;
  if (status === KINSHIP_STATUS.HIDDEN) return null;
  const gloss = status === KINSHIP_STATUS.FOUND ? kinshipGloss(kinship, person.gender, t) : "";
  return (
    <li className="fte-personFact is-kinship">
      <span className="material-symbols-outlined" aria-hidden="true">diversity_3</span>
      {status === KINSHIP_STATUS.FOUND ? (
        <span role="status">{t("tree.kinship.youCall")} <strong>{label}</strong>{gloss ? ` (${gloss})` : ""}</span>
      ) : (
        <span role="status">{t(`tree.kinship.${status}`)}</span>
      )}
    </li>
  );
}

function ageLine(person, t) {
  if (livingStatus(person) === LIVING_STATUS.UNKNOWN) return t("tree.card.livingUnknown");
  const result = personAge(person, todayIsoDate());
  if (!result) return "";
  const { age, approximate, deceased } = result;
  const text = age === 0 ? t("tree.personFacts.underOne") : t(approximate ? "tree.personFacts.ageAbout" : "tree.personFacts.age", { age });
  if (!deceased) return t("tree.personFacts.now", { age: text });
  return t(age >= LONG_LIFE_AGE ? "tree.personFacts.livedLong" : "tree.personFacts.diedAt", { age: text });
}

// Tóm tắt đầu bảng hồ sơ: cách xưng hô với người đang xem, tuổi, số con cháu. Dòng nào không đủ dữ liệu thì bỏ.
export default function PersonFacts({ person, people, families, childRows, kinship }) {
  const { t } = useLanguage();
  const counts = useMemo(() => familyCounts(person.id, people, families, childRows), [person.id, people, families, childRows]);
  const age = ageLine(person, t);
  const descendants = counts.children
    ? [
      t("tree.personFacts.children", { total: counts.children }),
      counts.descendants > counts.children ? t("tree.personFacts.descendants", { total: counts.descendants }) : "",
    ].filter(Boolean).join(" · ")
    : "";
  if (kinship.status === KINSHIP_STATUS.HIDDEN && !age && !descendants) return null;
  return (
    <ul className="fte-personFacts">
      <KinshipLine kinship={kinship} person={person} />
      {age ? (
        <li className="fte-personFact">
          <span className="material-symbols-outlined" aria-hidden="true">event</span>
          <span>{age}</span>
        </li>
      ) : null}
      {descendants ? (
        <li className="fte-personFact">
          <span className="material-symbols-outlined" aria-hidden="true">account_tree</span>
          <span>{descendants}</span>
        </li>
      ) : null}
    </ul>
  );
}
