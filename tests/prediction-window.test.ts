import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkRequest, predictionWindow, type WindowInput } from "../src/server/predictions/window";

const base: WindowInput = { matchStatus: "LIVE", currentInnings: 7, inningsCompleted: false, oversPerInnings: 5, lastBallOver: null };

describe("predictionWindow", () => {
  it("opens over 0 before any ball", () => {
    assert.deepEqual(predictionWindow(base), { open: true, innings: 7, over: 0 });
  });
  it("opens the next over while an over is in progress or just finished", () => {
    assert.deepEqual(predictionWindow({ ...base, lastBallOver: 0 }), { open: true, innings: 7, over: 1 });
    assert.deepEqual(predictionWindow({ ...base, lastBallOver: 3 }), { open: true, innings: 7, over: 4 });
  });
  it("closes when the last over has started", () => {
    assert.deepEqual(predictionWindow({ ...base, lastBallOver: 4 }), { open: false, innings: 7, reason: "NO_MORE_OVERS" });
  });
  it("closes when the match is not live", () => {
    assert.equal(predictionWindow({ ...base, matchStatus: "COMPLETED" }).open, false);
    assert.equal(predictionWindow({ ...base, matchStatus: "UPCOMING" }).open, false);
  });
  it("closes when the innings is complete", () => {
    const w = predictionWindow({ ...base, inningsCompleted: true, lastBallOver: 4 });
    assert.deepEqual(w, { open: false, innings: 7, reason: "INNINGS_COMPLETE" });
  });
});

describe("checkRequest", () => {
  const open = predictionWindow({ ...base, lastBallOver: 1 }); // over 2 is open
  it("accepts exactly the open over of the current innings", () => {
    assert.equal(checkRequest(open, { innings: 7, over: 2 }), null);
  });
  it("rejects an over that already started", () => {
    assert.equal(checkRequest(open, { innings: 7, over: 1 })?.reason, "OVER_LOCKED");
    assert.equal(checkRequest(open, { innings: 7, over: 0 })?.reason, "OVER_LOCKED");
  });
  it("rejects any future over beyond the next one", () => {
    assert.equal(checkRequest(open, { innings: 7, over: 3 })?.reason, "OVER_NOT_NEXT");
    assert.equal(checkRequest(open, { innings: 7, over: 99 })?.reason, "OVER_NOT_NEXT");
  });
  it("rejects a stale or future innings", () => {
    assert.equal(checkRequest(open, { innings: 6, over: 2 })?.reason, "STALE_INNINGS");
    assert.equal(checkRequest(open, { innings: 8, over: 2 })?.reason, "STALE_INNINGS");
  });
  it("passes a closed window's reason through", () => {
    const closed = predictionWindow({ ...base, lastBallOver: 4 });
    assert.equal(checkRequest(closed, { innings: 7, over: 5 })?.reason, "NO_MORE_OVERS");
  });
});