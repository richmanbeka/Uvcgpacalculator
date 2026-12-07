"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { combineCgpa, gpaOf, gradeFor, standingOf } from "@/lib/grades";

type ManualCourse = {
  id: string;
  name: string;
  ects: string;
  mark: string;
};

type ManualSnapshot = {
  courses: ManualCourse[];
  previousEcts: string;
  previousCgpa: string;
  storageError: boolean;
};

type ManualResult = {
  gpa: number;
  cgpa: number;
  ects: number;
  courses: number;
};

const STORAGE_KEY = "manual-course-grades-v1";
const EMPTY_SNAPSHOT: ManualSnapshot = {
  courses: [],
  previousEcts: "",
  previousCgpa: "",
  storageError: false,
};
let manualSnapshot: ManualSnapshot | undefined;
const listeners = new Set<() => void>();

const inputCls =
  "w-full rounded-lg border border-indigo-200/70 bg-white px-3 py-2.5 text-sm tabular-nums outline-none transition focus:border-purple-400 focus:ring-2 focus:ring-purple-200 dark:border-indigo-800 dark:bg-indigo-950/40 dark:focus:ring-purple-900";

function isManualCourse(value: unknown): value is ManualCourse {
  if (typeof value !== "object" || value === null) return false;
  return (
    "id" in value &&
    typeof value.id === "string" &&
    "name" in value &&
    typeof value.name === "string" &&
    "ects" in value &&
    typeof value.ects === "string" &&
    "mark" in value &&
    typeof value.mark === "string"
  );
}

function isManualCourseList(value: unknown): value is ManualCourse[] {
  return Array.isArray(value) && value.every(isManualCourse);
}

function isSavedManualData(
  value: unknown
): value is Pick<ManualSnapshot, "courses" | "previousEcts" | "previousCgpa"> {
  if (typeof value !== "object" || value === null) return false;
  return (
    "courses" in value &&
    isManualCourseList(value.courses) &&
    "previousEcts" in value &&
    typeof value.previousEcts === "string" &&
    "previousCgpa" in value &&
    typeof value.previousCgpa === "string"
  );
}

function getSnapshot(): ManualSnapshot {
  if (typeof window === "undefined") return EMPTY_SNAPSHOT;
  if (manualSnapshot) return manualSnapshot;

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (isManualCourseList(parsed)) {
        manualSnapshot = { ...EMPTY_SNAPSHOT, courses: parsed };
        return manualSnapshot;
      }
      if (isSavedManualData(parsed)) {
        manualSnapshot = { ...parsed, storageError: false };
        return manualSnapshot;
      }
      console.warn("Saved manual course data had an unexpected format and was ignored.");
    }
  } catch (cause) {
    console.error("Could not load saved manual course grades.", cause);
    manualSnapshot = { ...EMPTY_SNAPSHOT, storageError: true };
    return manualSnapshot;
  }

  manualSnapshot = EMPTY_SNAPSHOT;
  return manualSnapshot;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      manualSnapshot = undefined;
      listeners.forEach((notify) => notify());
    }
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function saveManualData(update: (current: ManualSnapshot) => ManualSnapshot) {
  const next = update(getSnapshot());
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        courses: next.courses,
        previousEcts: next.previousEcts,
        previousCgpa: next.previousCgpa,
      })
    );
    manualSnapshot = { ...next, storageError: false };
  } catch (cause) {
    console.error("Could not save manual course grades.", cause);
    manualSnapshot = { ...next, storageError: true };
  }
  listeners.forEach((notify) => notify());
}

function saveCourses(update: (current: ManualCourse[]) => ManualCourse[]) {
  saveManualData((current) => ({
    ...current,
    courses: update(current.courses),
  }));
}

function validMark(value: string) {
  if (value.trim() === "") return false;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 && number <= 100;
}

function nextCourseId(courses: ManualCourse[]) {
  const existingIds = new Set(courses.map((course) => course.id));
  let number = 1;
  while (existingIds.has(`manual-${number}`)) number += 1;
  return `manual-${number}`;
}

export default function ManualCalculator() {
  const { courses, previousEcts, previousCgpa, storageError } =
    useSyncExternalStore(subscribe, getSnapshot, () => EMPTY_SNAPSHOT);
  const [result, setResult] = useState<ManualResult | null>(null);
  const [error, setError] = useState("");

  const updateCourse = (id: string, patch: Partial<ManualCourse>) => {
    saveCourses((current) =>
      current.map((course) =>
        course.id === id ? { ...course, ...patch } : course
      )
    );
    setResult(null);
    setError("");
  };

  const addCourse = () => {
    saveCourses((current) => [
      ...current,
      { id: nextCourseId(current), name: "", ects: "", mark: "" },
    ]);
    setResult(null);
    setError("");
  };

  const removeCourse = (id: string) => {
    saveCourses((current) => current.filter((course) => course.id !== id));
    setResult(null);
    setError("");
  };

  const updatePreviousRecord = (
    field: "previousEcts" | "previousCgpa",
    value: string
  ) => {
    saveManualData((current) => ({ ...current, [field]: value }));
    setResult(null);
    setError("");
  };

  const calculate = () => {
    const entered = courses.filter(
      (course) =>
        course.name.trim() !== "" ||
        course.ects.trim() !== "" ||
        course.mark.trim() !== ""
    );

    if (entered.length === 0) {
      setError("Add at least one course before calculating your GPA.");
      setResult(null);
      return;
    }

    const hasPreviousEcts = previousEcts.trim() !== "";
    const hasPreviousCgpa = previousCgpa.trim() !== "";
    if (hasPreviousEcts !== hasPreviousCgpa) {
      setError("Enter both previous total ECTS and previous CGPA, or leave both blank.");
      setResult(null);
      return;
    }

    const completedEcts = Number(previousEcts);
    const completedCgpa = Number(previousCgpa);
    if (
      hasPreviousEcts &&
      (!Number.isFinite(completedEcts) ||
        completedEcts <= 0 ||
        !Number.isFinite(completedCgpa) ||
        completedCgpa < 0 ||
        completedCgpa > 4)
    ) {
      setError("Previous ECTS must be greater than zero and previous CGPA must be between 0 and 4.");
      setResult(null);
      return;
    }

    const incomplete = entered.find((course) => {
      const ects = Number(course.ects);
      return (
        course.name.trim() === "" ||
        course.ects.trim() === "" ||
        !Number.isFinite(ects) ||
        ects <= 0 ||
        !validMark(course.mark)
      );
    });

    if (incomplete) {
      setError(
        "Complete each course name, enter ECTS credits greater than zero, and add a mark from 0 to 100."
      );
      setResult(null);
      return;
    }

    const gradedCourses = entered.map((course) => ({
      credits: Number(course.ects),
      mark: Number(course.mark),
    }));
    const gpa = gpaOf(gradedCourses);

    if (gpa === null) {
      setError("There are no graded courses to calculate.");
      setResult(null);
      return;
    }

    setResult({
      gpa,
      cgpa: combineCgpa(
        hasPreviousEcts ? completedEcts : 0,
        hasPreviousCgpa ? completedCgpa : 0,
        gradedCourses.reduce((total, course) => total + course.credits, 0),
        gpa
      ),
      ects: gradedCourses.reduce((total, course) => total + course.credits, 0),
      courses: gradedCourses.length,
    });
    setError("");
  };

  const standing = result ? standingOf(result.cgpa) : null;

  return (
    <main className="gradient-bg min-h-screen">
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <header className="mb-8">
          <Link
            href="/"
            className="mb-6 inline-flex rounded-full border border-indigo-200/70 bg-white/70 px-4 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-white dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200"
          >
            ← All departments
          </Link>
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-indigo-500 dark:text-indigo-300">
            Any department · Your own course list
          </p>
          <h1 className="gradient-text text-4xl font-extrabold tracking-tight sm:text-5xl">
            Manual GPA Calculator
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-indigo-950/65 dark:text-indigo-100/65">
            Add your courses, ECTS credits, and marks. Your GPA is weighted by
            course credits and saved in this browser.
          </p>
        </header>

        <section aria-labelledby="previous-record-heading" className="card mb-6">
          <div className="mb-4">
            <h2 id="previous-record-heading" className="text-sm font-semibold">
              Previous academic record{" "}
              <span className="font-normal text-indigo-900/50 dark:text-indigo-300/50">
                (optional)
              </span>
            </h2>
            <p className="mt-1 text-xs leading-5 text-indigo-900/55 dark:text-indigo-200/55">
              Enter your completed ECTS and CGPA before this semester to include
              them. Leave both blank if this is your first semester.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              <span className="mb-1 block text-indigo-900/60 dark:text-indigo-300/60">
                Previous total ECTS
              </span>
              <input
                type="number"
                min="0.1"
                step="0.1"
                value={previousEcts}
                onChange={(event) =>
                  updatePreviousRecord("previousEcts", event.target.value)
                }
                placeholder="e.g. 30"
                className={inputCls}
              />
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-indigo-900/60 dark:text-indigo-300/60">
                Previous CGPA (0–4)
              </span>
              <input
                type="number"
                min={0}
                max={4}
                step="0.01"
                value={previousCgpa}
                onChange={(event) =>
                  updatePreviousRecord("previousCgpa", event.target.value)
                }
                placeholder="e.g. 3.25"
                className={inputCls}
              />
            </label>
          </div>
        </section>

        <section className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="card card-gpa">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-500 dark:text-indigo-300">
              Semester GPA
            </p>
            <p className="gradient-text mt-1 text-4xl font-extrabold tabular-nums">
              {result ? result.gpa.toFixed(2) : "—"}
            </p>
          </div>
          <div className="card card-cgpa">
            <p className="text-xs font-semibold uppercase tracking-wider text-pink-600 dark:text-pink-300">
              Cumulative CGPA
            </p>
            <p className="gradient-text mt-1 text-4xl font-extrabold tabular-nums">
              {result ? result.cgpa.toFixed(2) : "—"}
            </p>
            {standing && (
              <p className={`mt-1 text-sm font-semibold ${standing.tone}`}>
                {standing.label}
              </p>
            )}
          </div>
          <div className="card card-cgpa">
            <p className="text-xs font-semibold uppercase tracking-wider text-pink-600 dark:text-pink-300">
              Total ECTS
            </p>
            <p className="gradient-text mt-1 text-4xl font-extrabold tabular-nums">
              {result?.ects ?? 0}
            </p>
          </div>
          <div className="card card-standing">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
              Courses counted
            </p>
            <p className="mt-1 text-4xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
              {result?.courses ?? 0}
            </p>
          </div>
        </section>

        <section className="card">
          <div className="mb-5">
            <h2 className="text-xl font-bold">Your courses</h2>
            <p className="mt-1 text-sm text-indigo-900/55 dark:text-indigo-200/55">
              Enter one row for each course you want included.
            </p>
          </div>

          <div className="hidden grid-cols-[minmax(12rem,1fr)_8rem_8rem_4rem_2.5rem] gap-3 px-2 pb-2 text-xs font-semibold uppercase tracking-wide text-indigo-400 dark:text-indigo-300/70 sm:grid">
            <span>Course name</span>
            <span>ECTS credits</span>
            <span>Mark / 100</span>
            <span>Grade</span>
            <span />
          </div>

          {courses.length > 0 ? (
            <div className="space-y-3">
              {courses.map((course, index) => {
                const mark = validMark(course.mark)
                  ? gradeFor(Number(course.mark))
                  : null;
                return (
                  <div
                    key={course.id}
                    className="grid gap-3 rounded-xl border border-indigo-100 bg-white/45 p-3 dark:border-indigo-900 dark:bg-indigo-950/20 sm:grid-cols-[minmax(12rem,1fr)_8rem_8rem_4rem_2.5rem] sm:items-center sm:border-0 sm:bg-transparent sm:p-0"
                  >
                    <label className="text-xs font-medium text-indigo-700 dark:text-indigo-200 sm:text-sm">
                      <span className="mb-1 block sm:hidden">
                        Course {index + 1} name
                      </span>
                      <input
                        type="text"
                        value={course.name}
                        onChange={(event) =>
                          updateCourse(course.id, { name: event.target.value })
                        }
                        placeholder="e.g. Mathematics I"
                        aria-label={`Course ${index + 1} name`}
                        className={inputCls}
                      />
                    </label>
                    <label className="text-xs font-medium text-indigo-700 dark:text-indigo-200 sm:text-sm">
                      <span className="mb-1 block sm:hidden">ECTS credits</span>
                      <input
                        type="number"
                        min="0.1"
                        step="0.1"
                        value={course.ects}
                        onChange={(event) =>
                          updateCourse(course.id, { ects: event.target.value })
                        }
                        placeholder="e.g. 5"
                        aria-label={`ECTS credits for course ${index + 1}`}
                        className={inputCls}
                      />
                    </label>
                    <label className="text-xs font-medium text-indigo-700 dark:text-indigo-200 sm:text-sm">
                      <span className="mb-1 block sm:hidden">Mark / 100</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        inputMode="decimal"
                        value={course.mark}
                        onChange={(event) =>
                          updateCourse(course.id, { mark: event.target.value })
                        }
                        placeholder="e.g. 85"
                        aria-label={`Mark out of 100 for course ${index + 1}`}
                        className={inputCls}
                      />
                    </label>
                    <span
                      aria-label={mark ? `Grade ${mark.grade}` : "No grade yet"}
                      className={`text-center text-sm font-bold ${
                        mark?.grade === "F"
                          ? "text-red-500"
                          : mark
                            ? "gradient-text"
                            : "text-indigo-300 dark:text-indigo-700"
                      }`}
                    >
                      {mark?.grade ?? "—"}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeCourse(course.id)}
                      aria-label={`Remove course ${index + 1}`}
                      className="rounded-lg border border-red-200/70 px-2 py-2 text-sm text-red-500 transition hover:bg-red-50 dark:border-red-900/50 dark:hover:bg-red-950/50"
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="rounded-xl bg-indigo-50/70 px-4 py-8 text-center text-sm text-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-200/60">
              No courses added yet. Select <strong>Add course</strong> to start.
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-indigo-100 pt-4 dark:border-indigo-900">
            <button
              type="button"
              onClick={addCourse}
              className="rounded-xl border border-indigo-300 bg-white/70 px-5 py-2.5 text-sm font-semibold text-indigo-700 transition hover:bg-white dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200"
            >
              + Add course
            </button>
            <button
              type="button"
              onClick={calculate}
              className="btn-gradient rounded-xl px-6 py-3 text-sm font-bold"
            >
              Calculate GPA
            </button>
          </div>

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </p>
          )}
          {storageError && (
            <p
              role="status"
              className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
            >
              Browser storage is unavailable. Manual courses will remain only
              until you close or refresh this page.
            </p>
          )}
        </section>

        <footer className="mt-6 text-center text-xs leading-6 text-indigo-900/45 dark:text-indigo-200/45">
          Grade scale: A+ 90–100 (4.00) · A 85–&lt;90 (4.00) · A− 80–&lt;85
          (3.75) · B+ 75–&lt;80 (3.50) · B 70–&lt;75 (3.00) · B− 65–&lt;70
          (2.75)
          <br />
          C+ 60–&lt;65 (2.50) · C 50–&lt;60 (2.00) · C− 45–&lt;50 (1.75) · D
          40–&lt;45 (1.00) · F &lt; 40 (0.00)
        </footer>
      </div>
    </main>
  );
}
