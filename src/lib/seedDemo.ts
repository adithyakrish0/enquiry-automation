import { createLeadsBulk, deleteDemoLeads, demoLeadCount, ensureDemoSession, type LeadInput } from "./db";
import { computeScore, priorityFromScore } from "./scoring";
import type { LeadSource, LeadStatus } from "./types";

const FIRST = [
  "Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Sai", "Reyansh", "Ayaan", "Krishna", "Ishaan",
  "Ananya", "Diya", "Saanvi", "Aadhya", "Pari", "Anika", "Navya", "Myra", "Aisha", "Riya",
  "Priya", "Sneha", "Meera", "Anjali", "Kavya", "Ishita", "Tanya", "Neha", "Pooja", "Shreya",
  "Rahul", "Karan", "Vikram", "Rohan", "Amit", "Suresh", "Nikhil", "Manish", "Deepak", "Sanjay",
  "Daniel", "James", "Oliver", "Noah", "Liam", "Emma", "Olivia", "Ava", "Sophia", "Mia",
];

const LAST = [
  "Sharma", "Verma", "Iyer", "Nair", "Reddy", "Mehta", "Singh", "Joshi", "Patel", "Kumar",
  "Gupta", "Rao", "Menon", "Kapoor", "Malhotra", "Chopra", "Bhat", "Desai", "Agarwal", "Jain",
  "Shah", "Khan", "Ahmed", "Smith", "Johnson", "Brown", "Williams", "Jones", "Garcia", "Miller",
];

const COUNTRIES: { name: string; weight: number }[] = [
  { name: "Canada", weight: 22 },
  { name: "UK", weight: 20 },
  { name: "Australia", weight: 18 },
  { name: "USA", weight: 16 },
  { name: "Germany", weight: 10 },
  { name: "Ireland", weight: 6 },
  { name: "New Zealand", weight: 5 },
  { name: "Singapore", weight: 3 },
];

const COURSES = [
  "MS Data Science", "MBA", "MS Computer Science", "MS Artificial Intelligence", "B.Tech",
  "MSc Engineering", "BBA", "MS Finance", "MS Business Analytics", "Nursing",
  "Pharmacy", "MS Cybersecurity", "BSc", "Diploma in Hospitality", "MA Economics",
];

const SOURCES: LeadSource[] = ["web_form", "whatsapp", "email", "phone", "walk_in"];
const SOURCE_WEIGHTS = [30, 34, 18, 14, 4];

const STATUSES: { status: LeadStatus; weight: number }[] = [
  { status: "new", weight: 22 },
  { status: "contacted", weight: 20 },
  { status: "qualified", weight: 16 },
  { status: "applied", weight: 13 },
  { status: "enrolled", weight: 7 },
  { status: "lost", weight: 22 },
];

const EDU = ["B.Tech CSE", "B.Sc Computer Science", "B.Com", "BBA", "B.Sc Nursing", "12th - Science", "B.Pharm", "MBA"];
const BUDGETS = ["8-12 Lakh INR", "12-18 Lakh INR", "18-25 Lakh INR", "25-35 Lakh INR", "35-50 Lakh INR", "Self-funded", "Education loan"];
const NOTES = [
  "Wants scholarship information",
  "Needs visa guidance",
  "Parent-funded, budget conscious",
  "Comparing three universities",
  "Interested in post-study work options",
  "Asking about January intake deadlines",
  "Has transcripts ready",
  "Looking for part-time work options",
  "",
];

const TESTS: { test: string; range: [number, number]; step: number }[] = [
  { test: "IELTS", range: [6.0, 8.5], step: 0.5 },
  { test: "IELTS", range: [6.0, 8.0], step: 0.5 },
  { test: "TOEFL", range: [80, 115], step: 1 },
  { test: "PTE", range: [55, 85], step: 1 },
  { test: "Duolingo", range: [95, 145], step: 5 },
];

function pickWeighted<T>(items: T[], weights: number[]): T {
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return items[i];
  }
  return items[items.length - 1];
}

function rnd(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/** Upcoming intakes relative to today, so demo data never looks stale or dated. */
function upcomingIntakes(now: Date): string[] {
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return [1, 5, 7, 9, 13, 17].map((offset) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
    return `${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
  });
}

function draftReply(name: string, country: string, course: string, intake: string): string {
  const first = name.split(" ")[0];
  return [
    `Dear ${first},`,
    "",
    `Thank you for contacting Northstar Overseas Education about ${course || "your studies"} in ${country || "your preferred destination"}.`,
    `${intake ? `We still have counselling slots for the ${intake} intake, and ` : ""}our team can help you shortlist universities, check entry requirements, plan finances and prepare your visa application.`,
    "",
    "So we can give you accurate advice, could you share your latest transcripts, your English test score and your budget range?",
    "",
    "Would a free 30-minute call this week suit you? Reply with two time slots and we will confirm.",
    "",
    "Warm regards,",
    "Student Counselling Team",
    "Northstar Overseas Education",
  ].join("\n");
}

export interface SeedResult {
  seeded: boolean;
  count: number;
}

function generateLeads(now = new Date()): LeadInput[] {
  const intakes = upcomingIntakes(now);
  const usedEmails = new Set<string>();
  const rows: LeadInput[] = [];

  // Exact pipeline mix: 11/150 enrolled (~7%), a realistic lost rate, and a
  // healthy spread across active stages.
  const statusPool: LeadStatus[] = [
    ...Array<LeadStatus>(33).fill("new"),
    ...Array<LeadStatus>(30).fill("contacted"),
    ...Array<LeadStatus>(24).fill("qualified"),
    ...Array<LeadStatus>(19).fill("applied"),
    ...Array<LeadStatus>(11).fill("enrolled"),
    ...Array<LeadStatus>(33).fill("lost"),
  ];
  for (let i = statusPool.length - 1; i > 0; i--) {
    const j = rnd(0, i);
    [statusPool[i], statusPool[j]] = [statusPool[j], statusPool[i]];
  }

  for (let i = 0; i < 150; i++) {
    const first = pick(FIRST);
    const last = pick(LAST);
    const name = `${first} ${last}`;
    const country = pickWeighted(COUNTRIES, COUNTRIES.map((c) => c.weight)).name;
    const status = statusPool[i];
    const source = pickWeighted(SOURCES, SOURCE_WEIGHTS);
    const daysAgo = rnd(0, 89);
    const created = new Date(now.getTime() - daysAgo * 86400000);
    const notes = pick(NOTES);

    // Real enquiries arrive incomplete: vary which details are missing so the
    // demo pipeline has a believable score spread instead of 150 hot leads.
    const missing = new Set<string>();
    if (Math.random() < 0.2) missing.add("test");
    if (Math.random() < 0.16) missing.add("budget");
    if (Math.random() < 0.12) missing.add("intake");
    if (Math.random() < 0.1) missing.add("education");
    if (Math.random() < 0.1) missing.add("gpa");
    if (Math.random() < 0.07) missing.add("phone");
    if (Math.random() < 0.05) missing.add("email");
    if (Math.random() < 0.1) missing.add("course");
    // ~14% are thin WhatsApp-style enquiries with only a name and a destination.
    if (Math.random() < 0.14) {
      for (const field of ["test", "budget", "intake", "education", "gpa", "phone", "email"]) missing.add(field);
    }

    const course = missing.has("course") ? "" : pick(COURSES);
    const intake = missing.has("intake") ? "" : pick(intakes);
    const educationLevel = missing.has("education") ? "" : pick(EDU);
    const gpa = !educationLevel || missing.has("gpa") ? "" : educationLevel.startsWith("12th") ? `${rnd(60, 92)}%` : (rnd(60, 90) / 10).toFixed(1);
    const test = missing.has("test") ? null : Math.random() < 0.85 ? pick(TESTS) : null;
    const englishTest = test?.test ?? "";
    const englishScore = test ? (rnd(test.range[0] / test.step, test.range[1] / test.step) * test.step).toFixed(test.step < 1 ? 1 : 0) : "";
    const budget = missing.has("budget") ? "" : pick(BUDGETS);
    const urgency = Math.random() < 0.28 ? "I would like to start as soon as possible." : "";
    const funding = Math.random() < 0.3 ? "Please share scholarship and education loan options." : "";

    let email = `${first}.${last}${Math.random() < 0.3 ? rnd(1, 99) : ""}@example.com`.toLowerCase();
    while (usedEmails.has(email)) email = `${first}.${last}${rnd(100, 999)}@example.com`.toLowerCase();
    usedEmails.add(email);
    const phone = `+91 ${rnd(70, 99)}${rnd(100, 999)} ${rnd(10000, 99999)}`;
    const contactEmail = missing.has("email") ? "" : email;
    const contactPhone = missing.has("phone") ? "" : phone;

    const rawText = [
      `Hi, I'm ${name}.`,
      course ? `I want to study ${course} in ${country}${intake ? ` for the ${intake} intake` : ""}.` : `I am interested in studying in ${country}.`,
      educationLevel ? `Latest qualification: ${educationLevel}${gpa ? `, ${gpa}${educationLevel.startsWith("12th") ? "" : " CGPA"}` : ""}.` : "",
      englishTest ? `${englishTest}: ${englishScore}.` : "I have not taken an English test yet.",
      budget ? `Budget: ${budget}.` : "",
      notes ? `${notes}.` : "",
      funding,
      urgency,
      contactEmail || contactPhone ? `Contact: ${[contactEmail, contactPhone].filter(Boolean).join(", ")}.` : "Please call me for details.",
    ]
      .filter(Boolean)
      .join(" ");

    const score = computeScore({
      name,
      email: contactEmail,
      phone: contactPhone,
      countryInterested: country,
      courseInterested: course,
      intake,
      budget,
      englishTest,
      englishScore,
      educationLevel,
      gpa,
      rawText,
    });
    const priority = priorityFromScore(score);
    // Active leads are a realistic mix of overdue, due-today and upcoming.
    const followUp = new Date(now.getTime() + rnd(-10, 14) * 86400000).toISOString().slice(0, 10);

    rows.push({
      sessionId: "demo",
      source,
      rawText,
      name,
      email: contactEmail,
      phone: contactPhone,
      countryInterested: country,
      courseInterested: course,
      intake,
      budget,
      englishTest,
      englishScore,
      educationLevel,
      gpa,
      notes,
      score,
      priority,
      status,
      draftedReply: draftReply(name, country, course, intake),
      followUpDate: status === "enrolled" || status === "lost" ? "" : followUp,
      isDemo: true,
      createdAt: created.toISOString(),
    });
  }
  return rows;
}

let seedPromise: Promise<SeedResult> | null = null;

/**
 * Idempotent demo seeding. Runs at most once per process at a time, and only
 * when the demo set is empty, so a first visit is never seeded twice.
 */
export async function seedDemoLeads(force = false): Promise<SeedResult> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    const existing = await demoLeadCount();
    if (existing > 0 && !force) return { seeded: false, count: existing };
    if (force) await deleteDemoLeads();
    await ensureDemoSession();
    const rows = generateLeads();
    const inserted = await createLeadsBulk(rows);
    return { seeded: true, count: inserted };
  })()
    .catch((error) => {
      console.error("[seedDemo]", error);
      throw error;
    })
    .finally(() => {
      seedPromise = null;
    });
  return seedPromise;
}

export { generateLeads };
