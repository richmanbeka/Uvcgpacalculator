"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { DEPARTMENTS, type Department, type Semester, type Stream } from "@/lib/departments";
import { combineCgpa, gpaOf, gradeFor, standingOf } from "@/lib/grades";

type SavedGrades = {
  selected: Record<string, boolean>;
  marks: Record<string, string>;
  previousEcts: string;
  previousCgpa: string;
  storageError: boolean;
};

type Calculation = {
  termKey: string;
  gpa: number;
  cgpa: number;
  ects: number;
  courses: number;
};

const STORAGE_KEY = "sect-course-grades-v1";
const EMPTY_GRADES: SavedGrades = {
  selected: {},
  marks: {},
  previousEcts: "",
  previousCgpa: "",
  storageError: false,
};
let gradesSnapshot: SavedGrades | undefined;
const gradesListeners = new Set<() => void>();

const inputCls =
  "rounded-lg border border-indigo-200/70 bg-white px-3 py-2 text-sm tabular-nums outline-none transition focus:border-purple-400 focus:ring-2 focus:ring-purple-200 disabled:cursor-not-allowed disabled:bg-indigo-50 disabled:text-indigo-300 dark:border-indigo-800 dark:bg-indigo-950/40 dark:focus:ring-purple-900 dark:disabled:bg-indigo-950/20";

function isStringRecord(value: unknown): value is Record<string, string> {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.values(value).every((item) => typeof item === "string")
  );
}

function isBooleanRecord(value: unknown): value is Record<string, boolean> {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.values(value).every((item) => typeof item === "boolean")
  );
}

function getGradesSnapshot(): SavedGrades {
  if (typeof window === "undefined") return EMPTY_GRADES;
  if (gradesSnapshot) return gradesSnapshot;

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        "selected" in parsed &&
        "marks" in parsed &&
        isBooleanRecord(parsed.selected) &&
        isStringRecord(parsed.marks)
      ) {
        gradesSnapshot = {
          selected: parsed.selected,
          marks: parsed.marks,
          previousEcts:
            "previousEcts" in parsed && typeof parsed.previousEcts === "string"
              ? parsed.previousEcts
              : "",
          previousCgpa:
            "previousCgpa" in parsed && typeof parsed.previousCgpa === "string"
              ? parsed.previousCgpa
              : "",
          storageError: false,
        };
        return gradesSnapshot;
      }
      console.warn("Saved grade data had an unexpected format and was ignored.");
    }
  } catch (cause) {
    console.error("Could not load saved course grades.", cause);
    gradesSnapshot = { ...EMPTY_GRADES, storageError: true };
    return gradesSnapshot;
  }

  gradesSnapshot = EMPTY_GRADES;
  return gradesSnapshot;
}

function subscribeToGrades(listener: () => void) {
  gradesListeners.add(listener);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      gradesSnapshot = undefined;
      gradesListeners.forEach((notify) => notify());
    }
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    gradesListeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function saveGrades(update: (current: SavedGrades) => SavedGrades) {
  const next = update(getGradesSnapshot());
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        selected: next.selected,
        marks: next.marks,
        previousEcts: next.previousEcts,
        previousCgpa: next.previousCgpa,
      })
    );
    gradesSnapshot = { ...next, storageError: false };
  } catch (cause) {
    console.error("Could not save course grades in this browser.", cause);
    gradesSnapshot = { ...next, storageError: true };
  }
  gradesListeners.forEach((notify) => notify());
}

function courseKey(
  department: Department,
  streamSlug: string,
  courseCode: string,
  year: number,
  semester: number
) {
  const curriculum = year <= 3 ? "core" : streamSlug;
  return `${department.slug}:${curriculum}:${year}:${semester}:${courseCode}`;
}

function semesterFor(
  department: Department,
  stream: Stream,
  year: number,
  semester: 1 | 2
): Semester | undefined {
  const semesters = year <= 3 ? department.coreSemesters : stream.semesters;
  return semesters.find(
    (item) => item.year === year && item.semester === semester
  );
}

function formatHours(value: number | null) {
  return value === null ? "—" : value;
}

export default function DepartmentCalculator({
  initialDepartmentSlug,
}: {
  initialDepartmentSlug: string;
}) {
  const [departmentSlug, setDepartmentSlug] = useState(initialDepartmentSlug);
  const department =
    DEPARTMENTS.find((item) => item.slug === departmentSlug) ?? DEPARTMENTS[0];
  const [streamSlug, setStreamSlug] = useState(department.streams[0].slug);
  const stream =
    department.streams.find((item) => item.slug === streamSlug) ??
    department.streams[0];
  const [year, setYear] = useState(1);
  const [semesterNumber, setSemesterNumber] = useState<1 | 2>(1);
  const { selected, marks, previousEcts, previousCgpa, storageError } =
    useSyncExternalStore(
      subscribeToGrades,
      getGradesSnapshot,
      () => EMPTY_GRADES
    );
  const [calculation, setCalculation] = useState<Calculation | null>(null);
  const [error, setError] = useState("");

  const activeSemester = useMemo(
    () => semesterFor(department, stream, year, semesterNumber),
    [department, stream, year, semesterNumber]
  );

  const activeTermKey = `${department.slug}:${year}:${semesterNumber}:${
    year <= 3 ? "core" : stream.slug
  }`;

  const chosenCourses = activeSemester?.courses.filter((course) =>
    selected[
      courseKey(department, stream.slug, course.code, year, semesterNumber)
    ]
  ) ?? [];
  const selectedEcts = chosenCourses.reduce(
    (total, course) => total + (course.ects ?? 0),
    0
  );

  const updateSelection = (key: string, value: boolean) => {
    saveGrades((current) => ({
      ...current,
      selected: { ...current.selected, [key]: value },
    }));
    setCalculation(null);
    setError("");
  };

  const updateMark = (key: string, value: string) => {
    saveGrades((current) => ({
      ...current,
      selected: value.trim()
        ? { ...current.selected, [key]: true }
        : current.selected,
      marks: { ...current.marks, [key]: value },
    }));
    setCalculation(null);
    setError("");
  };

  const updatePreviousRecord = (
    field: "previousEcts" | "previousCgpa",
    value: string
  ) => {
    saveGrades((current) => ({ ...current, [field]: value }));
    setCalculation(null);
    setError("");
  };

  const chooseStream = (slug: string) => {
    setStreamSlug(slug);
    setYear(4);
    setSemesterNumber(1);
    setCalculation(null);
    setError("");
  };

  const calculate = () => {
    const creditCourses = chosenCourses.filter(
      (course) => course.ects !== null && course.ects > 0
    );
    if (creditCourses.length === 0) {
      setError("Select at least one course with ECTS credits to calculate your GPA.");
      setCalculation(null);
      return;
    }

    const hasPreviousEcts = previousEcts.trim() !== "";
    const hasPreviousCgpa = previousCgpa.trim() !== "";
    if (hasPreviousEcts !== hasPreviousCgpa) {
      setError("Enter both previous total ECTS and previous CGPA, or leave both blank.");
      setCalculation(null);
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
      setCalculation(null);
      return;
    }

    const incomplete = creditCourses.filter((course) => {
      const key = courseKey(
        department,
        stream.slug,
        course.code,
        year,
        semesterNumber
      );
      const mark = marks[key]?.trim();
      return (
        mark === undefined ||
        mark === "" ||
        !Number.isFinite(Number(mark)) ||
        Number(mark) < 0 ||
        Number(mark) > 100
      );
    });

    if (incomplete.length > 0) {
      setError(
        incomplete.length === 1
          ? `Enter a mark from 0 to 100 for ${incomplete[0].name}.`
          : `Enter a valid mark from 0 to 100 for all selected courses (${incomplete.length} still need marks).`
      );
      setCalculation(null);
      return;
    }

    const gpa = gpaOf(
      creditCourses.map((course) => ({
        credits: course.ects ?? 0,
        mark: Number(
          marks[
            courseKey(
              department,
              stream.slug,
              course.code,
              year,
              semesterNumber
            )
          ]
        ),
      }))
    );

    if (gpa === null) {
      setError("There are no graded courses to calculate.");
      setCalculation(null);
      return;
    }

    setCalculation({
      termKey: activeTermKey,
      gpa,
      cgpa: combineCgpa(
        hasPreviousEcts ? completedEcts : 0,
        hasPreviousCgpa ? completedCgpa : 0,
        creditCourses.reduce((total, course) => total + (course.ects ?? 0), 0),
        gpa
      ),
      ects: creditCourses.reduce(
        (total, course) => total + (course.ects ?? 0),
        0
      ),
      courses: creditCourses.length,
    });
    setError("");
  };

  const result =
    calculation?.termKey === activeTermKey ? calculation : null;
  const standing = result ? standingOf(result.cgpa) : null;

  return (
    <main className="gradient-bg min-h-screen">
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <header className="mb-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/"
                className="rounded-full border border-indigo-200/70 bg-white/70 px-4 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-white dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200 dark:hover:bg-indigo-950"
              >
                ← All departments
              </Link>
              <p className="inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-2 text-xs font-semibold tracking-wide text-indigo-700 shadow-sm dark:bg-indigo-950/50 dark:text-indigo-200">
                <span aria-hidden="true">🇪🇹</span>
                ETHIOPIAN 4.0 SCALE
              </p>
            </div>
            {DEPARTMENTS.length > 1 && (
              <label className="flex items-center gap-2 text-sm font-medium text-indigo-900 dark:text-indigo-100">
                Department
                <select
                  value={departmentSlug}
                  onChange={(event) => {
                    const nextDepartment = DEPARTMENTS.find(
                      (item) => item.slug === event.target.value
                    );
                    if (!nextDepartment) return;
                    setDepartmentSlug(nextDepartment.slug);
                    setStreamSlug(nextDepartment.streams[0].slug);
                    setYear(1);
                    setSemesterNumber(1);
                    setCalculation(null);
                    setError("");
                  }}
                  className={inputCls}
                >
                  {DEPARTMENTS.map((item) => (
                    <option key={item.slug} value={item.slug}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <h1 className="gradient-text text-4xl font-extrabold tracking-tight sm:text-5xl">
            Course Grade Calculator
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-indigo-950/65 dark:text-indigo-100/65 sm:text-base">
            Select your program, stream, and semester. Tick courses or enter a
            mark to include them, then calculate your GPA.
          </p>
          <p className="mt-2 text-xs font-medium text-indigo-700/70 dark:text-indigo-200/60">
            {department.name} · 5-year curriculum
          </p>
        </header>

        <section aria-labelledby="stream-heading" className="mb-6">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-500 dark:text-indigo-300">
                Specialization
              </p>
              <h2 id="stream-heading" className="mt-1 text-lg font-bold">
                Choose your stream
              </h2>
            </div>
            <p className="text-xs text-indigo-900/50 dark:text-indigo-200/50">
              Years I–III are shared foundation courses
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {department.streams.map((item) => {
              const isActive = item.slug === stream.slug;
              return (
                <button
                  key={item.slug}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => chooseStream(item.slug)}
                  className={`rounded-2xl border p-4 text-left transition ${
                    isActive
                      ? "border-indigo-400 bg-white shadow-lg shadow-indigo-500/10 ring-2 ring-indigo-200 dark:border-indigo-500 dark:bg-indigo-950/70 dark:ring-indigo-900"
                      : "border-white/70 bg-white/55 hover:border-indigo-200 hover:bg-white/85 dark:border-indigo-900 dark:bg-indigo-950/25 dark:hover:bg-indigo-950/50"
                  }`}
                >
                  <span className="flex items-center justify-between gap-3">
                    <span className="font-bold">{item.name}</span>
                    <span
                      className={`rounded-lg px-2 py-1 text-xs font-bold ${
                        isActive
                          ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-200"
                          : "bg-white/80 text-indigo-500 dark:bg-indigo-900/50 dark:text-indigo-300"
                      }`}
                    >
                      {item.abbreviation}
                    </span>
                  </span>
                  <span className="mt-2 block text-xs leading-5 text-indigo-950/55 dark:text-indigo-100/55">
                    {item.description}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section aria-label="Select academic year and semester" className="card mb-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-indigo-500 dark:text-indigo-300">
                Academic year
              </p>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5].map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={year === item}
                    onClick={() => {
                      setYear(item);
                      setCalculation(null);
                      setError("");
                    }}
                    className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                      year === item
                        ? "btn-gradient"
                        : "border border-indigo-200/70 bg-white/70 text-indigo-700 hover:bg-white dark:border-indigo-800 dark:bg-indigo-950/30 dark:text-indigo-200"
                    }`}
                  >
                    Year {["I", "II", "III", "IV", "V"][item - 1]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-indigo-500 dark:text-indigo-300">
                Semester
              </p>
              <div className="flex gap-2">
                {([1, 2] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={semesterNumber === item}
                    onClick={() => {
                      setSemesterNumber(item);
                      setCalculation(null);
                      setError("");
                    }}
                    className={`rounded-xl px-5 py-2 text-sm font-semibold transition ${
                      semesterNumber === item
                        ? "btn-gradient"
                        : "border border-indigo-200/70 bg-white/70 text-indigo-700 hover:bg-white dark:border-indigo-800 dark:bg-indigo-950/30 dark:text-indigo-200"
                    }`}
                  >
                    Semester {item === 1 ? "I" : "II"}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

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
                className={inputCls + " w-full"}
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
                className={inputCls + " w-full"}
              />
            </label>
          </div>
        </section>

        <section
          aria-label="Selected course GPA results"
          className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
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
              Selected ECTS
            </p>
            <p className="gradient-text mt-1 text-4xl font-extrabold tabular-nums">
              {result ? result.ects : selectedEcts}
            </p>
            <p className="mt-1 text-xs text-indigo-900/50 dark:text-indigo-200/50">
              {result
                ? `of ${activeSemester?.ectsTotal ?? 0} semester ECTS`
                : `${chosenCourses.length} selected course${chosenCourses.length === 1 ? "" : "s"}`}
            </p>
          </div>
          <div className="card card-standing">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
              Courses in calculation
            </p>
            <p className="mt-1 text-4xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
              {result ? result.courses : chosenCourses.filter((item) => item.ects !== null).length}
            </p>
            <p className="mt-1 text-xs text-indigo-900/50 dark:text-indigo-200/50">
              Only ticked courses with ECTS are counted
            </p>
          </div>
        </section>

        <section className="card">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-500 dark:text-indigo-300">
                {year <= 3 ? "Core / foundation courses" : `${stream.name} stream`}
              </p>
              <h2 className="mt-1 text-xl font-bold">
                Year {["I", "II", "III", "IV", "V"][year - 1]} · Semester{" "}
                {semesterNumber === 1 ? "I" : "II"}
              </h2>
            </div>
            {activeSemester && (
              <p className="text-sm text-indigo-900/60 dark:text-indigo-200/60">
                Catalog total:{" "}
                <strong className="text-indigo-700 dark:text-indigo-200">
                  {activeSemester.ectsTotal} ECTS
                </strong>
              </p>
            )}
          </div>

          {activeSemester ? (
            <>
              <div className="overflow-x-auto">
                <div className="min-w-[790px]">
                  <div className="grid grid-cols-[2.5rem_minmax(18rem,1fr)_4.5rem_11rem_6.5rem_4rem] gap-3 border-b border-indigo-100 px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-indigo-400 dark:border-indigo-900 dark:text-indigo-300/70">
                    <span className="sr-only">Select</span>
                    <span>Course</span>
                    <span>ECTS</span>
                    <span>Contact hours</span>
                    <span>Mark / 100</span>
                    <span>Grade</span>
                  </div>
                  <div className="divide-y divide-indigo-100/70 dark:divide-indigo-900/70">
                    {activeSemester.courses.map((course) => {
                      const key = courseKey(
                        department,
                        stream.slug,
                        course.code,
                        year,
                        semesterNumber
                      );
                      const isSelected = Boolean(selected[key]);
                      const markText = marks[key] ?? "";
                      const mark = markText.trim() ? Number(markText) : NaN;
                      const validMark =
                        Number.isFinite(mark) && mark >= 0 && mark <= 100;
                      const grade = validMark ? gradeFor(mark) : null;

                      return (
                        <div
                          key={`${key}:${course.name}`}
                          className={`grid grid-cols-[2.5rem_minmax(18rem,1fr)_4.5rem_11rem_6.5rem_4rem] items-center gap-3 rounded-lg px-3 py-3 transition ${
                            isSelected
                              ? "bg-indigo-50/80 dark:bg-indigo-950/40"
                              : "hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(event) =>
                              updateSelection(key, event.target.checked)
                            }
                            aria-label={`Include ${course.code} ${course.name} in GPA`}
                            className="h-4 w-4 accent-indigo-600"
                          />
                          <div>
                            <p className="text-sm font-semibold leading-5">
                              {course.name}
                            </p>
                            <p className="mt-0.5 text-xs text-indigo-500 dark:text-indigo-300">
                              {course.code}
                              {course.ects === null && (
                                <span className="ml-2 text-amber-600 dark:text-amber-400">
                                  no ECTS listed
                                </span>
                              )}
                            </p>
                          </div>
                          <span className="text-sm tabular-nums text-indigo-900/75 dark:text-indigo-100/75">
                            {course.ects ?? "—"}
                          </span>
                          <span className="text-xs leading-5 text-indigo-900/55 dark:text-indigo-200/55">
                            L {formatHours(course.lecture)} · T{" "}
                            {formatHours(course.tutorial)} · Lab{" "}
                            {formatHours(course.lab)}
                            {course.homeStudy !== undefined && (
                              <>
                                <br />
                                Home study {course.homeStudy}
                              </>
                            )}
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step="0.01"
                            inputMode="decimal"
                            value={markText}
                            onChange={(event) => updateMark(key, event.target.value)}
                            disabled={course.ects === null}
                            aria-label={`Mark out of 100 for ${course.code}`}
                            placeholder="Enter mark"
                            className={`${inputCls} w-full`}
                          />
                          <span
                            className={`text-center text-sm font-bold ${
                              grade?.grade === "F"
                                ? "text-red-500"
                                : grade
                                  ? "gradient-text"
                                  : "text-indigo-300 dark:text-indigo-700"
                            }`}
                          >
                            {grade?.grade ?? "—"}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-indigo-100 pt-4 dark:border-indigo-900">
                <p className="max-w-xl text-xs leading-5 text-indigo-900/55 dark:text-indigo-200/55">
                  GPA is weighted by ECTS. Courses with no ECTS listed (such as
                  Physical Fitness) are not included in the calculation.
                </p>
                <button
                  type="button"
                  onClick={calculate}
                  className="btn-gradient rounded-xl px-6 py-3 text-sm font-bold"
                >
                  Calculate GPA
                </button>
              </div>
            </>
          ) : (
            <p className="rounded-xl bg-indigo-50/70 px-4 py-8 text-center text-sm text-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-200/60">
              No courses are listed for this year and semester in the selected
              stream.
            </p>
          )}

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
              Browser storage is unavailable. Your marks will remain only until
              you close or refresh this page.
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
          <br />
          Your selections and marks are saved in this browser. Check your
          department&apos;s official grading policy for confirmation.
        </footer>
      </div>
    </main>
  );
}
