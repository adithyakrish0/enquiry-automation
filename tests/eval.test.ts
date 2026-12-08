import { describe, it, expect } from "vitest";
import { heuristicExtract } from "@/lib/ai";

// 10-message extraction eval
const CASES = [
  { text: "Hi I'm Priya Sharma. MS Data Science in Canada. B.Tech CSE 2024, 8.2 CGPA. IELTS 7.0. Budget 25 lakh. Sep 2026. priya@gmail.com +91 98765 43210", exp: { name: "Priya Sharma", country: "Canada", course: "Data Science" } },
  { text: "Rahul Verma here. MBA in UK. B.Com 2023 72%. IELTS not taken. Budget 20-25 lakh. Jan 2026. rahul@yahoo.com", exp: { name: "Rahul Verma", country: "UK", course: "MBA" } },
  { text: "Ananya Iyer\nEmail: ananya@outlook.com\nCountry: Australia\nCourse: Master of Engineering\nIntake: Feb 2026\nBudget: 30 lakh\nIELTS: 7.5", exp: { name: "Ananya Iyer", country: "Australia", course: "Engineering" } },
  { text: "Arjun Nair wants MS Computer Science in Germany. B.Tech IT 2023 7.8 CGPA. IELTS 6.5. Self-funded. Oct 2026. arjun@gmail.com", exp: { name: "Arjun Nair", country: "Germany", course: "Computer Science" } },
  { text: "Sneha Reddy interested in Nursing in Ireland. BSc Nursing 2024. No IELTS. Budget 18 lakh. Sep 2026. +91 90000 11122", exp: { name: "Sneha Reddy", country: "Ireland", course: "Nursing" } },
  { text: "Karan Mehta MBA USA. GRE 320 TOEFL 105. BBA 2022 75%. Budget 40 lakh. Fall 2025. karan@gmail.com", exp: { name: "Karan Mehta", country: "USA", course: "MBA" } },
  { text: "Vikram Singh Diploma Hotel Management Singapore. 12th 65%. Budget 8 lakh. Jan 2026. vikram@gmail.com", exp: { name: "Vikram Singh", country: "Singapore", course: "Hotel Management" } },
  { text: "Meera Joshi Bachelor Design New Zealand. 12th 88%. Budget 20 lakh. Feb 2026. +91 98123 45678", exp: { name: "Meera Joshi", country: "New Zealand", course: "Design" } },
  { text: "Daniel Okoye MS Artificial Intelligence Canada. B.Sc CS 2023 3.8 GPA. IELTS 7.5. 30 lakh. Fall 2026. daniel@gmail.com", exp: { name: "Daniel Okoye", country: "Canada", course: "Artificial Intelligence" } },
  { text: "Aisha Khan MS Finance UK. B.Com 2022 70%. IELTS 6.5. 22 lakh. Sep 2026. aisha@gmail.com", exp: { name: "Aisha Khan", country: "UK", course: "Finance" } },
];

describe("extraction eval (heuristic)", () => {
  it("prints accuracy table", () => {
    let correct = 0; const total = CASES.length * 3;
    const rows: string[] = [];
    for (const c of CASES) {
      const r = heuristicExtract(c.text, "whatsapp");
      const nameOk = r.name === c.exp.name;
      const countryOk = r.countryInterested === c.exp.country;
      const courseOk = r.courseInterested === c.exp.course;
      const score = (nameOk ? 1 : 0) + (countryOk ? 1 : 0) + (courseOk ? 1 : 0);
      correct += score;
      rows.push(`${c.exp.name.padEnd(16)} name=${nameOk} country=${countryOk} course=${courseOk}`);
    }
    console.log("\n=== Extraction Eval (heuristic) ===");
    rows.forEach((r) => console.log(r));
    console.log(`Accuracy: ${correct}/${total} = ${Math.round((correct / total) * 100)}%`);
    expect(correct).toBeGreaterThanOrEqual(Math.floor(total * 0.7));
  });
});