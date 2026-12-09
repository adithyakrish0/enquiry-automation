import { describe, expect, it } from "vitest";
import { GEMINI_MODEL, extractLead, isUsableKey } from "@/lib/ai";

/**
 * Extraction eval — runs the REAL Gemini path (lib/ai.ts), not a heuristic and
 * not a mock. Fields are scored after deterministic normalisation:
 * name, email, phone, country, course, intake, english test, english score.
 * Education is reported for information but not scored (free-form wording).
 */

interface EvalCase {
  text: string;
  expect: {
    name: string;
    email: string;
    phone: string;
    country: string;
    course: string;
    intake: string;
    englishTest: string;
    englishScore: string;
    education?: string;
  };
}

const CASES: EvalCase[] = [
  {
    text: "Hi, I'm Priya Sharma. I want to do MS in Data Science in Canada from the Sep 2027 intake. B.Tech CSE 2024, 8.2 CGPA. IELTS 7.0. Budget 25 lakh. Email priya.sharma@gmail.com, phone +91 98765 43210.",
    expect: { name: "Priya Sharma", email: "priya.sharma@gmail.com", phone: "+91 98765 43210", country: "Canada", course: "Data Science", intake: "Sep 2027", englishTest: "IELTS", englishScore: "7.0", education: "B.Tech" },
  },
  {
    text: "This is Rahul Verma. Planning an MBA in the UK for Jan 2027. I finished B.Com in 2023 with 72%. I have not taken IELTS yet. Budget is around 20-25 lakh. rahul.verma@yahoo.com / +91 90000 11122.",
    expect: { name: "Rahul Verma", email: "rahul.verma@yahoo.com", phone: "+91 90000 11122", country: "UK", course: "MBA", intake: "Jan 2027", englishTest: "", englishScore: "", education: "B.Com" },
  },
  {
    text: "Ananya Iyer\nEmail: ananya@outlook.com\nMobile: +91 91234 56789\nDestination: Australia\nProgram: Master of Engineering\nIntake: February 2027\nBudget: 30 lakh\nPTE: 72\nCompleted B.Tech in 2024.",
    expect: { name: "Ananya Iyer", email: "ananya@outlook.com", phone: "+91 91234 56789", country: "Australia", course: "Engineering", intake: "Feb 2027", englishTest: "PTE", englishScore: "72", education: "B.Tech" },
  },
  {
    text: "Arjun Nair here. I want MS Computer Science in Germany, Oct 2027 intake. B.Tech IT 2023, 7.8 CGPA. IELTS 6.5. Self-funded. arjun.nair@gmail.com, +91 99887 76655.",
    expect: { name: "Arjun Nair", email: "arjun.nair@gmail.com", phone: "+91 99887 76655", country: "Germany", course: "Computer Science", intake: "Oct 2027", englishTest: "IELTS", englishScore: "6.5", education: "B.Tech" },
  },
  {
    text: "Sneha Reddy is interested in Nursing in Ireland for Sep 2027. BSc Nursing 2024. No IELTS. Budget 18 lakh. sneha.reddy@gmail.com +91 90000 12345.",
    expect: { name: "Sneha Reddy", email: "sneha.reddy@gmail.com", phone: "+91 90000 12345", country: "Ireland", course: "Nursing", intake: "Sep 2027", englishTest: "", englishScore: "", education: "BSc Nursing" },
  },
  {
    text: "Karan Mehta — MBA in the USA, Fall 2027. GRE 320, TOEFL 105. BBA 2022, 75%. Budget 40 lakh. karan.mehta@gmail.com +91 98111 22334.",
    expect: { name: "Karan Mehta", email: "karan.mehta@gmail.com", phone: "+91 98111 22334", country: "USA", course: "MBA", intake: "Fall 2027", englishTest: "TOEFL", englishScore: "105", education: "BBA" },
  },
  {
    text: "Vikram Singh wants a Diploma in Hospitality in Singapore, Jan 2027. Completed 12th with 65%. No English test yet. Budget 8 lakh. vikram.singh@hotmail.com, +91 98765 00011.",
    expect: { name: "Vikram Singh", email: "vikram.singh@hotmail.com", phone: "+91 98765 00011", country: "Singapore", course: "Hospitality", intake: "Jan 2027", englishTest: "", englishScore: "", education: "12th" },
  },
  {
    text: "Meera Joshi, Bachelor of Design in New Zealand, Feb 2027. 12th 88%. Budget 20 lakh. IELTS 6.5. meera.joshi@gmail.com +91 98123 45678.",
    expect: { name: "Meera Joshi", email: "meera.joshi@gmail.com", phone: "+91 98123 45678", country: "New Zealand", course: "Design", intake: "Feb 2027", englishTest: "IELTS", englishScore: "6.5", education: "12th" },
  },
  {
    text: "Hello, Daniel Okoye. MS Artificial Intelligence in Canada for Sep 2027. B.Sc Computer Science 2023, 3.8 GPA. IELTS 7.5. Budget 30 lakh. daniel.okoye@gmail.com, +234 801 234 5678.",
    expect: { name: "Daniel Okoye", email: "daniel.okoye@gmail.com", phone: "+234 801 234 5678", country: "Canada", course: "Artificial Intelligence", intake: "Sep 2027", englishTest: "IELTS", englishScore: "7.5", education: "B.Sc" },
  },
  {
    text: "Aisha Khan: MS Finance, UK, Sep 2027 intake. B.Com 2022 with 70%. IELTS 6.5. Budget 22 lakh. aisha.khan@gmail.com +91 90909 80808.",
    expect: { name: "Aisha Khan", email: "aisha.khan@gmail.com", phone: "+91 90909 80808", country: "UK", course: "Finance", intake: "Sep 2027", englishTest: "IELTS", englishScore: "6.5", education: "B.Com" },
  },
  {
    text: "Rohan Das looking for MS Cybersecurity in Australia, Jul 2027. B.Tech CSE 2024 8.4 CGPA. Duolingo 120. Budget 28 lakh. rohan.das@proton.me +91 88990 11223.",
    expect: { name: "Rohan Das", email: "rohan.das@proton.me", phone: "+91 88990 11223", country: "Australia", course: "Cybersecurity", intake: "Jul 2027", englishTest: "Duolingo", englishScore: "120", education: "B.Tech" },
  },
  {
    text: "Emily Tan wants BBA in Singapore from Jan 2028. 12th 88%. IELTS 7.0. Budget 45 lakh. emily.tan@gmail.com, +65 8123 4567.",
    expect: { name: "Emily Tan", email: "emily.tan@gmail.com", phone: "+65 8123 4567", country: "Singapore", course: "BBA", intake: "Jan 2028", englishTest: "IELTS", englishScore: "7.0", education: "12th" },
  },
  {
    text: "My name is Nisha Pillai and I'd like to pursue MS Business Analytics in Canada, Sep 2027. B.Com 2023, 8.6 CGPA. IELTS 7.5. Budget 35 lakh. nisha.pillai@gmail.com +91 97777 66554.",
    expect: { name: "Nisha Pillai", email: "nisha.pillai@gmail.com", phone: "+91 97777 66554", country: "Canada", course: "Business Analytics", intake: "Sep 2027", englishTest: "IELTS", englishScore: "7.5", education: "B.Com" },
  },
];

const HAS_KEY = isUsableKey(process.env.GEMINI_API_KEY);

function loose(actual: string, expected: string): boolean {
  const a = actual.toLowerCase().replace(/[^a-z0-9]/g, "");
  const b = expected.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!a || !b) return a === b;
  return a === b || a.includes(b) || b.includes(a);
}

function digits(value: string): string {
  return value.replace(/\D/g, "");
}

describe("extraction eval — real Gemini", () => {
  if (!HAS_KEY) {
    // eslint-disable-next-line no-console
    console.warn(
      "\n=== Extraction eval SKIPPED ===\n" +
        "No usable GEMINI_API_KEY found (the value in .env.local is a placeholder).\n" +
        "The eval only runs against the real Gemini path, so there is no accuracy number to report.\n" +
        "Add a real key and run `npm run eval`.\n",
    );
  }

  it.skipIf(!HAS_KEY)(
    `extracts 8 scored fields across ${CASES.length} enquiries (${GEMINI_MODEL})`,
    async () => {
      const fields = ["name", "email", "phone", "country", "course", "intake", "englishTest", "englishScore"] as const;
      const rows: string[] = [];
      let correct = 0;

      for (const testCase of CASES) {
        const result = await extractLead(testCase.text, "whatsapp");
        // Guard: the model must not be able to set score/priority.
        expect(result).not.toHaveProperty("score");
        expect(result).not.toHaveProperty("priority");

        const checks: Record<string, boolean> = {
          name: loose(result.name, testCase.expect.name),
          email: result.email.toLowerCase() === testCase.expect.email.toLowerCase(),
          phone: digits(result.phone) === digits(testCase.expect.phone),
          country: loose(result.countryInterested, testCase.expect.country),
          course: loose(result.courseInterested, testCase.expect.course),
          intake: loose(result.intake, testCase.expect.intake),
          englishTest: result.englishTest.toLowerCase() === testCase.expect.englishTest.toLowerCase(),
          englishScore: (result.englishScore.match(/\d+(?:\.\d+)?/)?.[0] ?? "") === (testCase.expect.englishScore || ""),
        };
        const passed = fields.filter((field) => checks[field]).length;
        correct += passed;
        const marks = fields.map((field) => `${field}=${checks[field] ? "✓" : "✗(" + String(result[field as keyof typeof result]) + ")"}`).join(" ");
        rows.push(`${testCase.expect.name.padEnd(15)} ${passed}/${fields.length} ${marks}`);
      }

      const total = CASES.length * fields.length;
      const accuracy = Math.round((correct / total) * 100);
      // eslint-disable-next-line no-console
      console.log(
        `\n=== Extraction Eval — real Gemini (${GEMINI_MODEL}) ===\n` +
          rows.join("\n") +
          `\n\nAccuracy: ${correct}/${total} = ${accuracy}%\n` +
          "Path: lib/ai.ts extractLead → Gemini JSON → Zod → normalizeExtraction (no heuristic, no mock)\n",
      );

      expect(accuracy).toBeGreaterThanOrEqual(80);
    },
    300_000,
  );
});
