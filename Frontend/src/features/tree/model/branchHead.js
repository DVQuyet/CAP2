// Người đứng đầu nhánh của một cặp vợ chồng: người có cha mẹ trên cây (con cháu trong họ), không phải dâu/rể.
// Cả hai cùng có hoặc cùng không thì lấy người chồng.
export function branchHeadOf(couple, childRows = []) {
  const { husband, wife } = couple;
  const hasParents = (person) => childRows.some((row) => Number(row.person_id) === Number(person?.id));
  return !husband || (wife && hasParents(wife) && !hasParents(husband)) ? wife : husband;
}
