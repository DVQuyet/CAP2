export const formatMoney = (value, language = "vi") =>
  new Intl.NumberFormat(language?.startsWith("vi") ? "vi-VN" : "en-US", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

export const formatShortMoney = (value, t) => {
  const number = Number(value || 0);

  if (number >= 1000000) {
    return `${(number / 1000000).toFixed(number % 1000000 === 0 ? 0 : 1)}${t("manager.dashboard.charts.money.millionShort")}`;
  }

  if (number >= 1000) {
    return `${Math.round(number / 1000)}${t("manager.dashboard.charts.money.thousandShort")}`;
  }

  return `${number}`;
};

const normalizeGender = (gender) => {
  const value = String(gender ?? "").trim().toLowerCase();

  if (value === "1" || value === "male" || value === "nam") {
    return "male";
  }

  if (value === "2" || value === "female" || value === "nữ" || value === "nu") {
    return "female";
  }

  return "unknown";
};

export const getQuarterFromDate = (dateValue) => {
  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) {
    return {
      key: "unknown",
      year: 0,
      quarter: 0,
    };
  }

  const month = date.getMonth() + 1;
  const quarter = Math.ceil(month / 3);
  const year = date.getFullYear();

  return {
    key: `${year}-Q${quarter}`,
    year,
    quarter,
  };
};

const formatQuarterLabel = (item, t) =>
  item?.quarterNumber
    ? t("manager.dashboard.charts.quarterLabel", {
        quarter: item.quarterNumber,
        year: item.year,
      })
    : t("manager.dashboard.charts.unknownQuarter");

export const buildGenderData = (members = []) => {
  const map = new Map();

  members.forEach((member) => {
    const gender = normalizeGender(member.gender);
    map.set(gender, (map.get(gender) || 0) + 1);
  });

  return Array.from(map.entries()).map(([name, value]) => ({
    name,
    value,
  }));
};

const getFamilyDate = (family) =>
  family?.created_at ||
  family?.createdAt ||
  family?.marriage_date ||
  family?.marriageDate ||
  family?.updated_at ||
  family?.updatedAt ||
  family?.date;

const normalizeId = (value) => {
  const id = Number(value);
  return Number.isFinite(id) && id > 0 ? id : null;
};

const isMaleMember = (member) => normalizeGender(member?.gender) === "male";

export const buildFamilyQuarterData = (families = [], members = [], getCurrentQuarterInfo) => {
  const map = new Map();

  const memberById = new Map(
    members
      .map((member) => [normalizeId(member.id), member])
      .filter(([id]) => id !== null)
  );

  const addFamilyToQuarter = (dateValue) => {
    const quarterInfo = dateValue ? getQuarterFromDate(dateValue) : getCurrentQuarterInfo();

    const current = map.get(quarterInfo.key) || {
      total: 0,
      year: quarterInfo.year,
      quarterNumber: quarterInfo.quarter,
    };

    current.total += 1;
    map.set(quarterInfo.key, current);
  };

  if (families.length > 0) {
    families.forEach((family) => {
      const fatherId = normalizeId(family.father_id || family.fatherId);
      const motherId = normalizeId(family.mother_id || family.motherId);

      if (!fatherId || !motherId) return;

      const father = memberById.get(fatherId);
      if (father && !isMaleMember(father)) return;

      addFamilyToQuarter(getFamilyDate(family));
    });
  } else {
    const spousePairs = new Set();

    members.forEach((member) => {
      const memberId = normalizeId(member.id);
      const spouseId = normalizeId(
        member.spouse_id ||
          member.spouseId ||
          member.wife_id ||
          member.wifeId ||
          member.husband_id ||
          member.husbandId
      );

      if (!memberId || !spouseId || !isMaleMember(member)) return;

      const key = [memberId, spouseId].sort((a, b) => a - b).join(":");
      if (spousePairs.has(key)) return;

      spousePairs.add(key);

      addFamilyToQuarter(
        member.marriage_date ||
          member.marriageDate ||
          member.created_at ||
          member.createdAt ||
          member.updated_at ||
          member.updatedAt
      );
    });
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    return a.quarterNumber - b.quarterNumber;
  });
};

export const buildQuarterFinanceData = (transactions = []) => {
  const map = new Map();

  transactions.forEach((tx) => {
    const quarterInfo = getQuarterFromDate(tx.date || tx.created_at);

    const current = map.get(quarterInfo.key) || {
      income: 0,
      expense: 0,
      balance: 0,
      year: quarterInfo.year,
      quarterNumber: quarterInfo.quarter,
    };

    const amount = Number(tx.amount || 0);

    if (tx.type === "income") {
      current.income += amount;
    }

    if (tx.type === "expense") {
      current.expense += amount;
    }

    current.balance = current.income - current.expense;
    map.set(quarterInfo.key, current);
  });

  return Array.from(map.values()).sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    return a.quarterNumber - b.quarterNumber;
  });
};

export function localizeQuarters(data, t) {
  return data.map((item) => ({
    ...item,
    quarterLabel: formatQuarterLabel(item, t),
  }));
}

export function totalGenderCount(genderData) {
  return genderData.reduce((sum, item) => sum + item.value, 0);
}

export function genderPercent(value, totalMembersWithGender) {
  return totalMembersWithGender
    ? ((value / totalMembersWithGender) * 100).toFixed(1)
    : 0;
}
