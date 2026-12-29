import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { formatDue, fromInputs, nextHour, toInputs } from "./time.ts";

const originalTz = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "America/Chicago";
});
afterAll(() => {
  if (originalTz === undefined) delete process.env.TZ;
  else process.env.TZ = originalTz;
});

describe("date inputs", () => {
  it("reads inputs as local time", () => {
    expect(fromInputs("2026-12-28", "15:00")).toBe(Date.parse("2026-12-28T21:00:00Z"));
  });

  it("round-trips", () => {
    expect(toInputs(fromInputs("2027-01-05", "09:05"))).toEqual({
      date: "2027-01-05",
      time: "09:05",
    });
  });

  it("returns NaN for incomplete input", () => {
    expect(fromInputs("", "09:00")).toBeNaN();
    expect(fromInputs("2027-01-05", "")).toBeNaN();
  });

  it("moves a time skipped by daylight saving forward an hour", () => {
    expect(toInputs(fromInputs("2027-03-14", "02:30")).time).toBe("03:30");
  });
});

describe("nextHour", () => {
  it("rolls over midnight", () => {
    expect(toInputs(nextHour(fromInputs("2026-12-31", "23:20")))).toEqual({
      date: "2027-01-01",
      time: "00:00",
    });
  });
});

describe("formatDue", () => {
  const now = fromInputs("2027-03-13", "23:30");

  it("uses calendar days, including across a daylight saving change", () => {
    expect(formatDue(fromInputs("2027-03-13", "08:00"), now)).toMatch(/^Today, /);
    expect(formatDue(fromInputs("2027-03-14", "23:45"), now)).toMatch(/^Tomorrow, /);
    expect(formatDue(fromInputs("2027-03-12", "23:59"), now)).toMatch(/^Yesterday, /);
  });

  it("shows the year only when it differs", () => {
    expect(formatDue(fromInputs("2027-06-01", "08:00"), now)).not.toContain("2027");
    expect(formatDue(fromInputs("2028-06-01", "08:00"), now)).toContain("2028");
  });
});
