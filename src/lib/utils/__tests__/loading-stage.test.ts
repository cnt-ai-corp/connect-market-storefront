import { describe, expect, it } from "vitest";
import { stageAt } from "../loading-stage";

describe("stageAt", () => {
  it.each([
    [0, "quiet"],
    [999, "quiet"],
    [1000, "skeleton"],
    [5999, "skeleton"],
    [6000, "slow"],
    [14999, "slow"],
    [15000, "late"],
  ])("is %s ms into the wait: %s", (elapsedMs, stage) => {
    expect(stageAt(elapsedMs)).toBe(stage);
  });
});
