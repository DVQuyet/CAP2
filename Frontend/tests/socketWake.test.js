import test from "node:test";
import assert from "node:assert/strict";
import { RECONNECT_OPTIONS, reconnectNow, watchWake } from "../src/services/socketWake.js";

const fakeSocket = (connected) => ({ connected, calls: [], connect() { this.calls.push("connect"); }, disconnect() { this.calls.push("disconnect"); } });

function setup(connected, canReconnect = () => true) {
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const win = new EventTarget();
  const socket = fakeSocket(connected);
  return { doc, win, socket, stop: watchWake(socket, canReconnect, { doc, win }) };
}

test("thử nối lại không giới hạn, có trần thời gian chờ", () => {
  assert.equal(RECONNECT_OPTIONS.reconnectionAttempts, Infinity);
  assert.ok(RECONNECT_OPTIONS.reconnectionDelayMax <= 30000);
});

test("đang nối thì không động tới, mất kết nối thì bỏ lượt chờ và nối ngay", () => {
  const live = fakeSocket(true);
  reconnectNow(live);
  assert.deepEqual(live.calls, []);
  const dead = fakeSocket(false);
  reconnectNow(dead);
  assert.deepEqual(dead.calls, ["disconnect", "connect"]);
});

test("tab hiện lại hoặc có mạng lại thì nối; tab ẩn thì không", () => {
  const { doc, win, socket } = setup(false);
  doc.visibilityState = "hidden";
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(socket.calls.length, 0);
  doc.visibilityState = "visible";
  doc.dispatchEvent(new Event("visibilitychange"));
  win.dispatchEvent(new Event("online"));
  assert.equal(socket.calls.filter((call) => call === "connect").length, 2);
});

test("đã đăng xuất hoặc đã gỡ listener thì không nối nữa", () => {
  const out = setup(false, () => false);
  out.win.dispatchEvent(new Event("online"));
  assert.deepEqual(out.socket.calls, []);
  const { doc, win, socket, stop } = setup(false);
  stop();
  doc.dispatchEvent(new Event("visibilitychange"));
  win.dispatchEvent(new Event("online"));
  assert.deepEqual(socket.calls, []);
});
