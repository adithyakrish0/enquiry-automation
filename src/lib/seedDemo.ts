import { createLead } from "./db";

const FIRST = ["Aarav","Vivaan","Aditya","Vihaan","Arjun","Sai","Reyansh","Ayaan","Krishna","Ishaan","Shaurya","Atharv","Advik","Pranav","Advaith","Kabir","Ritvik","Anirudh","Dhruv","Kian","Ananya","Diya","Saanvi","Aadhya","Pari","Anika","Navya","Myra","Aisha","Riya","Priya","Sneha","Meera","Anjali","Kavya","Ishita","Tanya","Neha","Pooja","Shreya","Rahul","Karan","Vikram","Rohan","Amit","Suresh","Nikhil","Manish","Deepak","Sanjay","Daniel","James","Oliver","Noah","Liam","Emma","Olivia","Ava","Sophia","Mia","Isabella","Charlotte","Amelia","Harper","Evelyn"];
const LAST = ["Sharma","Verma","Iyer","Nair","Reddy","Mehta","Singh","Joshi","Patel","Kumar","Gupta","Rao","Menon","Kapoor","Malhotra","Chopra","Bhat","Desai","Agarwal","Jain","Shah","Khan","Ahmed","Ali","Smith","Johnson","Brown","Williams","Jones","Garcia","Miller","Davis","Wilson","Anderson","Thomas","Taylor","Moore","Jackson","Martin","Lee","Chen","Wang","Kim","Park","Tanaka","Sato","Müller","Schmidt","Fischer"];
const COUNTRIES = ["Canada","UK","Australia","USA","Germany","Ireland","New Zealand","Singapore"];
const COUNTRY_W = [22,20,18,16,10,6,5,3];
const COURSES = ["MS Data Science","MBA","MS Computer Science","MS Artificial Intelligence","B.Tech","MSc Engineering","BBA","MS Finance","MS Business Analytics","Pharmacy","Nursing","MBA (HR)","MS Cybersecurity","BSc","Diploma"];
const SOURCES = ["web_form","whatsapp","email","phone"];
const STATUSES = ["new","contacted","qualified","applied","enrolled","lost"];
const STATUS_W = [25,20,15,15,10,15];
const INTAKES = ["Jan 2026","Feb 2026","May 2026","Jul 2026","Sep 2026","Oct 2026","Jan 2027","Sep 2027"];
const BUDGETS = ["8-12 Lakh INR","12-18 Lakh INR","18-25 Lakh INR","25-35 Lakh INR","35-50 Lakh INR","Self-funded","Loan + savings"];
const TESTS = ["IELTS","TOEFL","PTE","Duolingo","Not taken",""];

function pickWeighted(items: string[], weights: number[]): string {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) { r -= weights[i]; if (r <= 0) return items[i]; }
  return items[items.length - 1];
}
function rnd(min: number, max: number) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function pick<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }

export async function seedDemoLeads() {
  // check if demo leads exist via listLeads? We'll just attempt; use a flag in memory via count
  // Simple: always check by listing
  const { listLeads } = await import("./db");
  // We need sessionId; demo leads use "demo" session. Check any lead with isDemo.
  // listLeads requires sessionId; use a dummy to get demo leads? listLeads ors demo. Use "demo".
  const existing = await listLeads("demo");
  const demoCount = existing.filter((l: any) => (l as any).isDemo).length;
  if (demoCount > 0) return { seeded: false, count: demoCount };

  const now = Date.now();
  for (let i = 0; i < 150; i++) {
    const name = `${pick(FIRST)} ${pick(LAST)}`;
    const country = pickWeighted(COUNTRIES, COUNTRY_W);
    const course = pick(COURSES);
    const status = pickWeighted(STATUSES, STATUS_W);
    const score = status === "enrolled" ? rnd(80, 98) : status === "applied" ? rnd(70, 90) : status === "qualified" ? rnd(60, 80) : status === "contacted" ? rnd(45, 70) : status === "lost" ? rnd(20, 55) : rnd(30, 75);
    const priority = score >= 75 ? "hot" : score >= 45 ? "warm" : "cold";
    const daysAgo = rnd(0, 60);
    const created = new Date(now - daysAgo * 86400000);
    const followDays = priority === "hot" ? 2 : priority === "warm" ? 5 : 10;
    const followUp = new Date(created.getTime() + followDays * 86400000);
    const test = pick(TESTS);
    await createLead({
      sessionId: "demo",
      source: pick(SOURCES),
      rawText: `Demo lead ${i + 1}`,
      name,
      email: `${name.toLowerCase().replace(/\s+/g, ".")}@example.com`,
      phone: `+91 ${rnd(70000, 99999)} ${rnd(10000, 99999)}`,
      countryInterested: country,
      courseInterested: course,
      intake: pick(INTAKES),
      budget: pick(BUDGETS),
      englishTest: test === "Not taken" || test === "" ? "" : test,
      englishScore: test && test !== "Not taken" ? (Math.random() * 2 + 6).toFixed(1) : "",
      educationLevel: pick(["B.Tech","B.Sc","B.Com","BBA","12th","MBA","M.Tech"]),
      gpa: (Math.random() * 3 + 6).toFixed(1),
      notes: pick(["Wants scholarship info","Needs visa guidance","Budget conscious","Parent-funded","Urgent intake","Comparing universities","PR pathway interest",""]),
      score,
      priority,
      status,
      draftedReply: `Dear ${name.split(" ")[0]},\n\nThank you for reaching out to Northstar Overseas Education...`,
      followUpDate: followUp.toISOString().slice(0, 10),
      isDemo: true,
      createdAt: created.toISOString(),
    });
  }
  return { seeded: true, count: 150 };
}