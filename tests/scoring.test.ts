import { describe, it, expect } from "vitest";
import { computeScore, priorityFromScore, followUpDays, followUpDate } from "@/lib/scoring";

describe("scoring", () => {
  it("gives high score for complete lead", () => {
    const s = computeScore({ name: "Priya", email: "p@x.com", phone: "+91", countryInterested: "Canada", courseInterested: "MS", intake: "Sep 2026", budget: "25L", englishTest: "IELTS", educationLevel: "B.Tech", rawText: "urgent scholarship" });
    expect(s).toBeGreaterThanOrEqual(90);
    expect(priorityFromScore(s)).toBe("hot");
  });
  it("gives low score for sparse lead", () => {
    const s = computeScore({ rawText: "hi" });
    expect(s).toBeLessThan(45);
    expect(priorityFromScore(s)).toBe("cold");
  });
  it("followUpDays by priority", () => {
    expect(followUpDays("hot")).toBe(2);
    expect(followUpDays("warm")).toBe(5);
    expect(followUpDays("cold")).toBe(10);
  });
  it("followUpDate adds days", () => {
    const d = followUpDate(new Date("2026-01-01T00:00:00Z"), 5);
    expect(d).toBe("2026-01-06");
  });
});