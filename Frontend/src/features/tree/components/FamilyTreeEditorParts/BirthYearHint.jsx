import { useLanguage } from "../../../../i18n/LanguageContext";
import { describeLunarYear, lunarBirthYear } from "../../../../shared/utils/canChi.js";
import { isoFromDateField } from "../../utils/tree-editor/historicalDates";

const ELEMENT_KEYS = { Kim: "kim", Mộc: "moc", Thủy: "thuy", Hỏa: "hoa", Thổ: "tho" };
const MIN_YEAR = 1000; // đang gõ dở "198" thì chưa hiện

// Năm âm lịch của ngày sinh trên form. Ngày nhập theo âm lịch thì lấy thẳng năm đã nhập.
function birthYearOf(form) {
  const { iso, precision } = isoFromDateField(form, "birth");
  if (!iso) return null;
  const dated = precision === "exact" || precision === "month";
  if (dated && form.birth_calendar === "lunar") return { year: Number(String(form.birth_date).trim().slice(-4)), certain: true };
  const found = lunarBirthYear(iso, precision);
  return found && { ...found, approximate: precision === "approximate" };
}

// "Giáp Tý (1984) · mệnh Kim – Hải Trung Kim" dưới ô ngày sinh; chưa rõ sinh trước hay sau Tết thì nói rõ.
export default function BirthYearHint({ form }) {
  const { t } = useLanguage();
  const birth = birthYearOf(form);
  if (!birth || !(birth.year >= MIN_YEAR)) return null;
  const textOf = (year) => {
    const { name, napAm, hanh } = describeLunarYear(year);
    return t("tree.birthYear.text", { name, year, element: t(`tree.birthYear.elements.${ELEMENT_KEYS[hanh]}`), napAm });
  };
  const note = birth.approximate
    ? t("tree.birthYear.approximate")
    : birth.certain ? "" : t("tree.birthYear.beforeTet", { year: birth.year, other: textOf(birth.year - 1) });
  return (
    <small className="fte-yearHint">
      {textOf(birth.year)}
      {note ? <span>{note}</span> : null}
    </small>
  );
}
