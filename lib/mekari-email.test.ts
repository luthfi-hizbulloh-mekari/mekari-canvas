import { describe, expect, it } from "vitest";
import { mekariAddress } from "@/lib/mekari-email";

describe("mekariAddress", () => {
  it.each([
    ["someone", "someone@mekari.com"],
    ["  Some.One  ", "some.one@mekari.com"],
    ["Someone@Mekari.com", "someone@mekari.com"],
    ["first+tag", "first+tag@mekari.com"],
  ])("turns %j into %s", (typed, address) => {
    expect(mekariAddress(typed)).toBe(address);
  });

  it.each(["", "   ", "@mekari.com", "someone@gmail.com", "a@b@mekari.com", "some one"])(
    "rejects %j",
    (typed) => {
      expect(mekariAddress(typed)).toBeNull();
    }
  );
});
