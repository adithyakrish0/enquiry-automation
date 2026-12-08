import { describe, it, expect } from "vitest";
import { isOverdue } from "@/lib/scoring";

describe("follow-up", () => {
  it("overdue when past date and active", () => {
    expect(isOverdue("2026-01-01", "new", "2026-01-10")).toBe(true);
  });
  it("not overdue when enrolled", () => {
    expect(isOverdue("2026-01-01", "enrolled", "2026-01-10")).toBe(false);
  });
  it("not overdue when future", () => {
    expect(isOverdue("2026-02-01", "new", "2026-01-10")).toBe(false);
  });
  it("not overdue when no date", () => {
    expect(isOverdue("", "new", "2026-01-10")).toBe(false);
  });
});