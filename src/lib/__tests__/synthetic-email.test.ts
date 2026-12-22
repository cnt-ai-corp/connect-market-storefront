import { afterEach, describe, expect, it } from "vitest";
import { guestEmail, isSyntheticEmail } from "@/lib/synthetic-email";

describe("isSyntheticEmail", () => {
  it.each([
    "guest-1f2e3d4c@no-email.id.cnt.me",
    "someone@phone.id.cnt.me",
    "1234567@cnt.me",
    "  Guest@NO-EMAIL.id.cnt.me  ",
  ])("recognises %s", (email) => {
    expect(isSyntheticEmail(email)).toBe(true);
  });

  it.each(["ada@cnt.me", "123@cnt.me", "", "   ", null, undefined])(
    "does not flag %p",
    (email) => {
      expect(isSyntheticEmail(email)).toBe(false);
    },
  );
});

describe("guestEmail", () => {
  const originalRandomUUID = crypto.randomUUID;

  afterEach(() => {
    Object.defineProperty(crypto, "randomUUID", {
      value: originalRandomUUID,
      configurable: true,
      writable: true,
    });
  });

  it("builds a unique placeholder on the no-email domain", () => {
    const first = guestEmail();
    expect(first).toMatch(/^guest-.+@no-email\.id\.cnt\.me$/);
    expect(isSyntheticEmail(first)).toBe(true);
    expect(guestEmail()).not.toBe(first);
  });

  it("falls back to random bytes where randomUUID is missing", () => {
    Object.defineProperty(crypto, "randomUUID", {
      value: undefined,
      configurable: true,
      writable: true,
    });
    expect(guestEmail()).toMatch(/^guest-[0-9a-f]{32}@no-email\.id\.cnt\.me$/);
  });
});
