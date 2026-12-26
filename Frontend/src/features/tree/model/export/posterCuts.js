// Chọn vị trí cắt theo một chiều khi chia cây ra nhiều tờ. Hàm thuần.
//
// Cách làm: các vị trí có thể cắt gồm hai mép (cộng khe hở) của từng thẻ và một lưới đều phòng khi thẻ nằm kín.
// Quy hoạch động chọn dãy điểm cắt sao cho mỗi đoạn vừa một tờ, theo thứ tự ưu tiên: ít thẻ bị cắt đôi nhất,
// rồi ít tờ nhất, rồi các tờ đều nhau. Mỗi đoạn dùng ít nhất MIN_FILL bề của tờ, để không tốn quá nhiều giấy chỉ vì tránh một thẻ.
export const CUT_CLEARANCE = 10;
const MIN_FILL = 0.55;
const GRID_STEPS = 24;
const CROSSING_COST = 10000;
const EVEN_COST = 0.001;

// Đếm số thẻ mà một đường cắt tại x đi xuyên qua.
function crossingCounter(spans) {
  const collect = (key) => spans.map((span) => [span[key], span.weight ?? 1]).sort((a, b) => a[0] - b[0]);
  const starts = collect("from");
  const ends = collect("to");
  const prefix = (list) => {
    const sums = [0];
    list.forEach(([, weight]) => sums.push(sums[sums.length - 1] + weight));
    return sums;
  };
  const startSums = prefix(starts);
  const endSums = prefix(ends);
  const countBelow = (list, value, inclusive) => {
    let low = 0;
    let high = list.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (list[middle][0] < value || (inclusive && list[middle][0] === value)) low = middle + 1;
      else high = middle;
    }
    return low;
  };
  return (x) => startSums[countBelow(starts, x, false)] - endSums[countBelow(ends, x, true)];
}

function candidatePositions(start, end, reach, spans) {
  const positions = new Set();
  spans.forEach(({ from, to }) => {
    positions.add(from - CUT_CLEARANCE);
    positions.add(to + CUT_CLEARANCE);
  });
  for (let x = start + reach / GRID_STEPS; x < end; x += reach / GRID_STEPS) positions.add(x);
  return [start, ...[...positions].filter((x) => x > start && x < end).sort((a, b) => a - b), end];
}

// start/end: hai đầu cây; reach: bề dài tối đa của một tờ (đã trừ mép chồng), lastReach: của tờ cuối (không cần mép chồng).
// spans: [{ from, to, weight }] là bề chiếm chỗ của các thẻ trên chiều này.
// Trả { cuts: [start, …, end], crossed: tổng số thẻ bị cắt }.
export function chooseCuts({ start, end, reach, lastReach = reach, spans = [] }) {
  if (end - start <= lastReach) return { cuts: [start, end], crossed: 0 };
  const crossings = crossingCounter(spans);
  const xs = candidatePositions(start, end, reach, spans);
  const last = xs.length - 1;
  const ideal = (end - start) / Math.ceil((end - start) / reach);
  const best = new Array(xs.length).fill(Infinity);
  const previous = new Array(xs.length).fill(-1);
  best[0] = 0;
  let first = 0;
  for (let index = 1; index <= last; index += 1) {
    const isLast = index === last;
    const longest = isLast ? lastReach : reach;
    while (xs[index] - xs[first] > longest + 0.001) first += 1;
    const own = 1 + (isLast ? 0 : crossings(xs[index]) * CROSSING_COST);
    for (let from = first; from < index; from += 1) {
      const length = xs[index] - xs[from];
      if (!isLast && length < reach * MIN_FILL) break;
      const cost = best[from] + own + EVEN_COST * ((length - ideal) / reach) ** 2;
      if (cost < best[index]) {
        best[index] = cost;
        previous[index] = from;
      }
    }
  }
  const cuts = [];
  for (let index = last; index >= 0; index = previous[index]) cuts.unshift(xs[index]);
  return { cuts, crossed: Math.floor(best[last] / CROSSING_COST + 0.0001) };
}
