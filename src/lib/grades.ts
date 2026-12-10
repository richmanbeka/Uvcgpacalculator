// Marks out of 100 mapped to letter grades and 4.0-scale grade points.
export const SCALE: { min: number; grade: string; points: number }[] = [
  { min: 90, grade: "A+", points: 4.0 },
  { min: 85, grade: "A", points: 4.0 },
  { min: 80, grade: "A-", points: 3.75 },
  { min: 75, grade: "B+", points: 3.5 },
  { min: 68, grade: "B", points: 3.0 },
  { min: 65, grade: "B-", points: 2.75 },
  { min: 60, grade: "C+", points: 2.5 },
  { min: 50, grade: "C", points: 2.0 },
  { min: 45, grade: "C-", points: 1.75 },
  { min: 40, grade: "D", points: 1.0 },
  { min: 0, grade: "F", points: 0.0 },
];

// Letter grades and points for calculations that start from a letter grade.
export const LETTER_GRADES: { grade: string; points: number }[] = [
  { grade: "A+", points: 4.0 },
  { grade: "A", points: 4.0 },
  { grade: "A-", points: 3.75 },
  { grade: "B+", points: 3.5 },
  { grade: "B", points: 3.0 },
  { grade: "B-", points: 2.75 },
  { grade: "C+", points: 2.5 },
  { grade: "C", points: 2.0 },
  { grade: "C-", points: 1.75 },
  { grade: "D", points: 1.0 },
  { grade: "F", points: 0.0 },
];

export function gradeFor(mark: number): { grade: string; points: number } {
  const tier = SCALE.find((t) => mark >= t.min) ?? SCALE[SCALE.length - 1];
  return { grade: tier.grade, points: tier.points };
}

type MarkCourse = { credits: number; mark: number | null };

export function gpaOf(courses: MarkCourse[]): number | null {
  const valid = courses.filter(
    (c) => c.credits > 0 && c.mark !== null && c.mark >= 0
  );
  if (valid.length === 0) return null;
  const totalCredits = valid.reduce((s, c) => s + c.credits, 0);
  const points = valid.reduce(
    (s, c) => s + c.credits * gradeFor(c.mark as number).points,
    0
  );
  return points / totalCredits;
}

type LetterCourse = { credits: number; grade: string };

export function letterGpaOf(courses: LetterCourse[]): number | null {
  const valid = courses.filter(
    (c) => c.credits > 0 && LETTER_GRADES.some((l) => l.grade === c.grade)
  );
  if (valid.length === 0) return null;
  const totalCredits = valid.reduce((s, c) => s + c.credits, 0);
  const points = valid.reduce((s, c) => {
    const l = LETTER_GRADES.find((x) => x.grade === c.grade);
    return s + (l ? c.credits * l.points : 0);
  }, 0);
  return points / totalCredits;
}

export function cgpaOf(
  prevCredits: number,
  prevCgpa: number,
  semGpa: number | null
): number | null {
  if (semGpa === null && prevCredits <= 0) return null;
  if (semGpa === null) return prevCgpa;
  if (prevCredits <= 0) return semGpa;
  // needs semester credits supplied by caller
  return null;
}

export function combineCgpa(
  prevCredits: number,
  prevCgpa: number,
  semCredits: number,
  semGpa: number
): number {
  const totalPoints = prevCredits * prevCgpa + semCredits * semGpa;
  return totalPoints / (prevCredits + semCredits);
}

export type StandingColor = "green" | "yellow" | "red";

export function standingOf(cgpa: number): {
  label: string;
  tone: string;
  color: StandingColor;
} {
  if (cgpa >= 3.75) {
    return { label: "Great Distinction", tone: "text-emerald-600", color: "green" };
  }
  if (cgpa >= 3.25) {
    return { label: "Distinction", tone: "text-emerald-600", color: "green" };
  }
  if (cgpa >= 2.75) {
    return { label: "Very Good", tone: "text-amber-600", color: "yellow" };
  }
  if (cgpa >= 2.0) {
    return { label: "Good", tone: "text-amber-600", color: "yellow" };
  }
  return { label: "Academic Warning", tone: "text-red-600", color: "red" };
}
