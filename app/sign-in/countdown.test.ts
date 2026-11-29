import { describe, expect, it } from "vitest";
import { secondsLeft } from "@/app/sign-in/countdown";

describe("secondsLeft", () => {
  const until = 1_000_000;

  it("is 0 with no deadline", () => {
    expect(secondsLeft(null, until, 60)).toBe(0);
  });

  it("rounds a part second up, so it reads 1s until the deadline passes", () => {
    expect(secondsLeft(until, until - 59_001, 60)).toBe(60);
    expect(secondsLeft(until, until - 1, 60)).toBe(1);
    expect(secondsLeft(until, until, 60)).toBe(0);
  });

  it("never goes below 0 after the deadline", () => {
    expect(secondsLeft(until, until + 5_000, 60)).toBe(0);
  });

  it("never exceeds the lock, even when the clock lags the deadline's start", () => {
    // A stale `now` (e.g. read before the code was sent) must not show 61s or more.
    expect(secondsLeft(until, until - 60_999, 60)).toBe(60);
    expect(secondsLeft(until, until - 600_000, 60)).toBe(60);
  });
});
