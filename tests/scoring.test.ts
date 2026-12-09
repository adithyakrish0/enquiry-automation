import { describe, expect, it } from "vitest";
import { computeScore, followUpDate, followUpDays, isOverdue, priorityFromScore, scoreBreakdown, scoringFor } from "@/lib/scoring";

const complete = {
  name: "Priya Sharma",
  email: "priya@example.com",
  phone: "+91 98765 43210",
  countryInterested: "Canada",
  courseInterested: "MS Data Science",
  intake: "Sep 2027",
  budget: "25 lakh",
  englishTest: "IELTS",
  englishScore: "7.5",
  educationLevel: "B.Tech CSE 2024",
  gpa: "8.2",
  rawText: "I need to apply as soon as possible and want scholarship details",
};

const NOW = new Date("2026-06-01T00:00:00Z");

describe("scoring", () => {
  it("gives a fully specified, urgent lead a top score and hot priority", () => {
    const score = computeScore({ ...complete, intake: "Sep 2026" }, NOW);
    expect(score).toBeGreaterThanOrEqual(90);
    expect(score).toBeLessThanOrEqual(100);
    expect(priorityFromScore(score)).toBe("hot");
  });

  it("caps the score at 100 even with every signal", () => {
    expect(computeScore({ ...complete, intake: "Sep 2026", gpa: "9.2", rawText: "urgent scholarship loan asap" }, NOW)).toBe(100);
  });

  it("keeps a bare message cold", () => {
    const score = computeScore({ rawText: "hi" }, NOW);
    expect(score).toBe(0);
    expect(priorityFromScore(score)).toBe("cold");
  });

  it("scores a partially complete enquiry as warm, not hot", () => {
    const score = computeScore(
      { name: "Priya", email: "p@x.com", phone: "+91 90000 00000", countryInterested: "Canada", courseInterested: "MS", intake: "Sep 2027", budget: "20 lakh" },
      NOW,
    );
    expect(score).toBeGreaterThanOrEqual(50);
    expect(score).toBeLessThan(80);
    expect(priorityFromScore(score)).toBe("warm");
  });

  it("scores a name-and-country-only enquiry cold", () => {
    const score = computeScore({ name: "Priya", countryInterested: "Canada", rawText: "hi" }, NOW);
    expect(score).toBe(17);
    expect(priorityFromScore(score)).toBe("cold");
  });

  it("has a breakdown that sums to the score", () => {
    const fields = { name: "A", email: "a@b.co", countryInterested: "UK" };
    const sum = scoreBreakdown(fields, NOW).reduce((total, part) => total + part.points, 0);
    expect(computeScore(fields, NOW)).toBe(sum);
  });

  it("maps priority thresholds", () => {
    expect(priorityFromScore(80)).toBe("hot");
    expect(priorityFromScore(79)).toBe("warm");
    expect(priorityFromScore(50)).toBe("warm");
    expect(priorityFromScore(49)).toBe("cold");
  });

  it("computes follow-up days from priority", () => {
    expect(followUpDays("hot")).toBe(2);
    expect(followUpDays("warm")).toBe(5);
    expect(followUpDays("cold")).toBe(10);
  });

  it("computes follow-up dates in UTC", () => {
    expect(followUpDate(new Date("2026-01-01T00:00:00Z"), 5)).toBe("2026-01-06");
  });

  it("derives score, priority and follow-up date together", () => {
    const result = scoringFor({ name: "Priya", email: "p@x.com", countryInterested: "Canada" }, new Date("2026-03-01T00:00:00Z"));
    expect(result.score).toBe(27);
    expect(result.priority).toBe("cold");
    expect(result.followUpDate).toBe("2026-03-11");
    expect(result.breakdown.length).toBeGreaterThan(1);
  });

  it("treats only active leads with past dates as overdue", () => {
    expect(isOverdue("2026-01-01", "new", "2026-01-10")).toBe(true);
    expect(isOverdue("2026-01-01", "enrolled", "2026-01-10")).toBe(false);
    expect(isOverdue("2026-02-01", "new", "2026-01-10")).toBe(false);
    expect(isOverdue("", "new", "2026-01-10")).toBe(false);
  });
});
