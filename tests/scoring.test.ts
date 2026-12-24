import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  bucketForRuns,
  scorePrediction,
} from "../src/server/predictions/scoring";

describe("bucketForRuns", () => {
  it("maps run totals to buckets at the boundaries", () => {
    assert.equal(bucketForRuns(0), "0-5");
    assert.equal(bucketForRuns(5), "0-5");
    assert.equal(bucketForRuns(6), "6-10");
    assert.equal(bucketForRuns(10), "6-10");
    assert.equal(bucketForRuns(11), "11+");
    assert.equal(bucketForRuns(36), "11+");
  });
});

describe("scorePrediction", () => {
  it("gives 10 for the exact bucket", () => {
    assert.equal(scorePrediction("0-5", 3), 10);
    assert.equal(scorePrediction("6-10", 8), 10);
    assert.equal(scorePrediction("11+", 11), 10);
  });
  it("gives 3 for an adjacent bucket, in either direction", () => {
    assert.equal(scorePrediction("6-10", 2), 3);
    assert.equal(scorePrediction("6-10", 14), 3);
    assert.equal(scorePrediction("0-5", 7), 3);
    assert.equal(scorePrediction("11+", 10), 3);
  });
  it("gives 0 for two buckets away", () => {
    assert.equal(scorePrediction("0-5", 12), 0);
    assert.equal(scorePrediction("11+", 4), 0);
  });
});
