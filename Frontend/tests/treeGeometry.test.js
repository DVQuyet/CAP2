import test from "node:test";
import assert from "node:assert/strict";
import {
  averageOf, spreadOf, projectPointToEdge, roundedElbow,
} from "../src/features/tree/model/geometry.js";

test("bỏ tọa độ không hữu hạn khi tính trung bình và độ trải của nhóm thẻ", () => {
  const xs = [-50, 0, 20, NaN, Infinity];
  assert.equal(averageOf(xs), -10);
  assert.equal(spreadOf(xs), 70);
  assert.equal(averageOf([]), 0);
  assert.equal(spreadOf([NaN]), 0);
  assert.equal(spreadOf([42]), 0);
});

test("chiếu điểm trong ra mép gần nhất và điểm ngoài về cạnh hoặc góc", () => {
  const rect = { x: -20, y: 10, width: 100, height: 60 };
  assert.deepEqual(projectPointToEdge(rect, { x: 79, y: 40 }), { x: 80, y: 40 });
  assert.deepEqual(projectPointToEdge(rect, { x: 20, y: 11 }), { x: 20, y: 10 });
  assert.deepEqual(projectPointToEdge(rect, { x: 0, y: 200 }), { x: 0, y: 70 });
  assert.deepEqual(projectPointToEdge(rect, { x: -40, y: -10 }), { x: -20, y: 10 });
});

test("bo góc không vượt nửa cạnh ngắn, kể cả khi đi từ phải sang trái rồi lên", () => {
  const elbow = roundedElbow([{ x: 40, y: 30 }, { x: 0, y: 30 }, { x: 0, y: 20 }], 16);
  assert.equal(elbow, "M 40 30 L 5 30 Q 0 30 0 25 L 0 20");
});

test("đường thẳng và một điểm không có lệnh bo góc", () => {
  assert.equal(roundedElbow([{ x: 0.3, y: 1.8 }]), "M 0 2");
  const line = roundedElbow([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }]);
  assert.doesNotMatch(line, /Q/);
  assert.match(line, /L 20 0$/);
});
