// Can chi và nạp âm ("mệnh") của một năm ÂM LỊCH, và năm âm lịch của một ngày sinh ghi trong gia phả. Hàm thuần.
import { NAP_AM } from "../data/napAm.js";
import { convertSolar2Lunar, getLunarInfoFromSolar } from "./lunarCalendar.js";

const STEMS = ["Giáp", "Ất", "Bính", "Đinh", "Mậu", "Kỷ", "Canh", "Tân", "Nhâm", "Quý"];
const BRANCHES = ["Tý", "Sửu", "Dần", "Mão", "Thìn", "Tỵ", "Ngọ", "Mùi", "Thân", "Dậu", "Tuất", "Hợi"];
const LAST_TET_MONTH = 2; // Tết luôn rơi vào tháng 1 hoặc tháng 2 dương lịch

const cycleIndex = (lunarYear) => (((lunarYear - 4) % 60) + 60) % 60;

export function canChiName(lunarYear) {
  const index = cycleIndex(lunarYear);
  return `${STEMS[index % 10]} ${BRANCHES[index % 12]}`;
}

export const napAmOf = (lunarYear) => NAP_AM[Math.floor(cycleIndex(lunarYear) / 2)];

// 1984 -> { year: 1984, name: "Giáp Tý", napAm: "Hải Trung Kim", hanh: "Kim" }
export function describeLunarYear(lunarYear) {
  const { napAm, hanh } = napAmOf(lunarYear);
  return { year: lunarYear, name: canChiName(lunarYear), napAm, hanh };
}

// Năm âm lịch khi cả tháng dương nằm một bên Tết, không thì null. Cùng cách với Backend chatbot/lunarBirthYear.js:
// tháng 1/1984 còn trước Tết nên là 1983; tháng 1/1985 có Tết nên không chắc.
function lunarYearOfMonth(year, month) {
  if (month > LAST_TET_MONTH) return year;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const [first, last] = [1, lastDay].map((day) => convertSolar2Lunar(day, month, year).year);
  return first === last ? first : null;
}

// Năm âm lịch của ngày sinh dương lịch (ISO). certain = false khi chưa biết sinh trước hay sau Tết.
// Trả null khi chưa có ngày sinh.
export function lunarBirthYear(iso, precision = "exact") {
  const match = /^(\d{4})-(\d{2})-\d{2}/.exec(String(iso || ""));
  if (!match || precision === "unknown") return null;
  const year = Number(match[1]);
  if (precision === "exact") {
    const lunar = getLunarInfoFromSolar(match[0]);
    return lunar ? { year: lunar.year, certain: true } : null;
  }
  const known = precision === "month" ? lunarYearOfMonth(year, Number(match[2])) : null;
  return { year: known ?? year, certain: known !== null };
}
