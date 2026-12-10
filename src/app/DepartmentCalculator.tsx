"use client";

import {
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { DEPARTMENTS, type Department } from "@/lib/departments";
import { combineCgpa, gpaOf, gradeFor, standingOf } from "@/lib/grades";

type SavedGrades = {
  selected: Record<string, boolean>;
  marks: Record<string, string>;
  previousEcts: string;
  previousCgpa: string;
  storageError: boolean;
};

type Calculation = {
  curriculumKey: string;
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
  "rounded-lg border border-indigo-200/70 bg-white px-3 py-2 text-base tabular-nums outline-none transition focus:border-purple-400 focus:ring-2 focus:ring-purple-200 disabled:cursor-not-allowed disabled:bg-indigo-50 disabled:text-indigo-300 sm:text-sm dark:border-indigo-800 dark:bg-indigo-950/40 dark:focus:ring-purple-900 dark:disabled:bg-indigo-950/20";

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
  const { selected, marks, previousEcts, previousCgpa, storageError } =
    useSyncExternalStore(
      subscribeToGrades,
      getGradesSnapshot,
      () => EMPTY_GRADES
    );
  const [calculation, setCalculation] = useState<Calculation | null>(null);
  const [error, setError] = useState("");
  const firstSpecializationCourseRef = useRef<HTMLElement>(null);

  const semesterGroups = useMemo(
    () =>
      [...department.coreSemesters, ...stream.semesters].sort(
        (a, b) => a.year - b.year || a.semester - b.semester
      ),
    [department, stream]
  );

  const curriculumKey = `${department.slug}:${stream.slug}`;

  const courseEntries = useMemo(
    () =>
      semesterGroups.flatMap((group) =>
        group.courses.map((course) => ({
          course,
          key: courseKey(
            department,
            stream.slug,
            course.code,
            group.year,
            group.semester
          ),
        }))
      ),
    [department, semesterGroups, stream.slug]
  );
  const chosenCourses = courseEntries.filter((entry) => selected[entry.key]);
  const selectedEcts = chosenCourses.reduce(
    (total, entry) => total + (entry.course.ects ?? 0),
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
    setCalculation(null);
    setError("");
    window.requestAnimationFrame(() =>
      firstSpecializationCourseRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      })
    );
  };

  const calculate = () => {
    const creditCourses = chosenCourses.filter(
      (entry) => entry.course.ects !== null && entry.course.ects > 0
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

    const incomplete = creditCourses.filter((entry) => {
      const mark = marks[entry.key]?.trim();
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
          ? `Enter a mark from 0 to 100 for ${incomplete[0].course.name}.`
          : `Enter a valid mark from 0 to 100 for all selected courses (${incomplete.length} still need marks).`
      );
      setCalculation(null);
      return;
    }

    const gpa = gpaOf(
      creditCourses.map((entry) => ({
        credits: entry.course.ects ?? 0,
        mark: Number(marks[entry.key]),
      }))
    );

    if (gpa === null) {
      setError("There are no graded courses to calculate.");
      setCalculation(null);
      return;
    }

    setCalculation({
      curriculumKey,
      gpa,
      cgpa: combineCgpa(
        hasPreviousEcts ? completedEcts : 0,
        hasPreviousCgpa ? completedCgpa : 0,
        creditCourses.reduce(
          (total, entry) => total + (entry.course.ects ?? 0),
          0
        ),
        gpa
      ),
      ects: creditCourses.reduce(
        (total, entry) => total + (entry.course.ects ?? 0),
        0
      ),
      courses: creditCourses.length,
    });
    setError("");
  };

  const result =
    calculation?.curriculumKey === curriculumKey ? calculation : null;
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
          Select your program and stream, then add marks for the courses you
          want included in your GPA.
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
            <p
              role="status"
              aria-live="polite"
              className="rounded-xl border border-indigo-200/70 bg-white/70 px-3 py-2 text-xs font-medium text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200"
            >
              {stream.name} selected. Courses are shared through Year III and
              change from Year IV onward.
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
                  className={`min-h-11 rounded-2xl border p-4 text-left transition ${
                    isActive
                      ? "border-indigo-500 bg-indigo-100/80 shadow-lg shadow-indigo-500/15 ring-2 ring-indigo-300 dark:border-indigo-500 dark:bg-indigo-950/90 dark:ring-indigo-800"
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
                  <span
                    className={`mt-3 block text-xs font-semibold ${
                      isActive
                        ? "text-indigo-700 dark:text-indigo-200"
                        : "text-indigo-500 dark:text-indigo-300"
                    }`}
                  >
                    {isActive ? "Selected stream" : "Tap to select"}
                  </span>
                </button>
              );
            })}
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
              Enter your completed ECTS and CGPA from before these courses to
              include them. Leave both blank if there is no previous academic
              record.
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
          className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4"
        >
          <div className="card card-gpa">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-500 dark:text-indigo-300">
              Selected GPA
            </p>
            <p className="gradient-text mt-1 text-3xl font-extrabold tabular-nums sm:text-4xl">
              {result ? result.gpa.toFixed(2) : "—"}
            </p>
          </div>
          <div className="card card-cgpa">
            <p className="text-xs font-semibold uppercase tracking-wider text-pink-600 dark:text-pink-300">
              Cumulative CGPA
            </p>
            <p className="gradient-text mt-1 text-3xl font-extrabold tabular-nums sm:text-4xl">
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
            <p className="gradient-text mt-1 text-3xl font-extrabold tabular-nums sm:text-4xl">
              {result ? result.ects : selectedEcts}
            </p>
            <p className="mt-1 text-xs text-indigo-900/50 dark:text-indigo-200/50">
              {result
                ? `${result.courses} courses counted`
                : `${chosenCourses.length} selected course${chosenCourses.length === 1 ? "" : "s"}`}
            </p>
          </div>
          <div className="card card-standing">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
              Courses in calculation
            </p>
            <p className="mt-1 text-3xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300 sm:text-4xl">
              {result
                ? result.courses
                : chosenCourses.filter((item) => item.course.ects !== null).length}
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
                {stream.name} curriculum
              </p>
              <h2 className="mt-1 text-xl font-bold">All courses</h2>
              <p className="mt-1 text-sm text-indigo-900/55 dark:text-indigo-200/55">
                Select courses, enter their marks, then calculate. GPA and CGPA
                need a valid mark for every selected course with ECTS credits.
              </p>
            </div>
            <p className="text-sm text-indigo-900/60 dark:text-indigo-200/60">
              {courseEntries.length} courses ·{" "}
              <strong className="text-indigo-700 dark:text-indigo-200">
                {semesterGroups.reduce((total, group) => total + group.ectsTotal, 0)}{" "}
                ECTS
              </strong>
            </p>
          </div>

          <div className="sticky top-2 z-20 -mx-5 mb-4 flex items-center justify-between gap-3 border-y border-indigo-100 bg-white/95 px-5 py-3 shadow-sm backdrop-blur dark:border-indigo-900 dark:bg-indigo-950/95">
            <p className="min-w-0 text-xs font-medium text-indigo-800 dark:text-indigo-200">
              {chosenCourses.length} selected · {selectedEcts} ECTS
            </p>
            <button
              type="button"
              onClick={calculate}
              className="btn-gradient min-h-11 shrink-0 rounded-xl px-4 py-2 text-sm font-bold"
            >
              Calculate GPA
            </button>
          </div>

          <div className="space-y-8">
            {semesterGroups.map((group) => {
              const entries = group.courses.map((course) => ({
                course,
                key: courseKey(
                  department,
                  stream.slug,
                  course.code,
                  group.year,
                  group.semester
                ),
              }));
              const yearName = ["I", "II", "III", "IV", "V"][group.year - 1];
              const semesterName = group.semester === 1 ? "I" : "II";

              return (
                <section
                  key={`${group.year}-${group.semester}`}
                  ref={
                    group.year === 4 && group.semester === 1
                      ? firstSpecializationCourseRef
                      : undefined
                  }
                  aria-labelledby={`year-${group.year}-semester-${group.semester}`}
                  className="scroll-mt-4"
                >
                  <div className="mb-3 flex items-center justify-between gap-3 border-b border-indigo-100 pb-2 dark:border-indigo-900">
                    <h3
                      id={`year-${group.year}-semester-${group.semester}`}
                      className="font-bold"
                    >
                      Year {yearName} · Semester {semesterName}
                    </h3>
                    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-xs font-medium text-indigo-500 dark:text-indigo-300">
                      <span>
                        {group.year <= 3
                          ? "Shared foundation"
                          : `${stream.abbreviation} stream`}
                      </span>
                      <span className="shrink-0">{group.ectsTotal} ECTS</span>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <div className="md:min-w-[790px]">
                      <div className="mb-2 hidden grid-cols-[2.5rem_minmax(18rem,1fr)_4.5rem_11rem_6.5rem_4rem] gap-3 border-b border-indigo-100 px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-indigo-400 dark:border-indigo-900 dark:text-indigo-300/70 md:grid">
                        <span className="sr-only">Select</span>
                        <span>Course</span>
                        <span>ECTS</span>
                        <span>Contact hours</span>
                        <span>Mark / 100</span>
                        <span>Grade</span>
                      </div>
                      <div className="space-y-3 md:space-y-0 md:divide-y md:divide-indigo-100/70 dark:md:divide-indigo-900/70">
                        {entries.map(({ course, key }) => {
                          const isSelected = Boolean(selected[key]);
                          const markText = marks[key] ?? "";
                          const mark = markText.trim() ? Number(markText) : NaN;
                          const grade =
                            Number.isFinite(mark) && mark >= 0 && mark <= 100
                              ? gradeFor(mark)
                              : null;

                          return (
                            <div
                              key={key}
                              className={`grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-3 rounded-2xl border p-4 transition md:grid-cols-[2.5rem_minmax(18rem,1fr)_4.5rem_11rem_6.5rem_4rem] md:items-center md:gap-3 md:rounded-lg md:border-0 md:px-3 md:py-3 ${
                                isSelected
                                  ? "border-indigo-300 bg-indigo-50/80 dark:border-indigo-700 dark:bg-indigo-950/40 md:bg-indigo-50/80 dark:md:bg-indigo-950/40"
                                  : "border-indigo-100 bg-white/45 dark:border-indigo-900 dark:bg-indigo-950/20 md:bg-transparent md:hover:bg-indigo-50/40 dark:md:hover:bg-indigo-950/20"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(event) =>
                                  updateSelection(key, event.target.checked)
                                }
                                aria-label={`Include ${course.code} ${course.name} in GPA`}
                                className="mt-1 h-5 w-5 shrink-0 accent-indigo-600 md:mt-0 md:h-4 md:w-4"
                              />
                              <div className="min-w-0">
                                <p className="font-semibold leading-5 md:text-sm">
                                  {course.name}
                                </p>
                                <p className="mt-1 break-words text-xs text-indigo-500 dark:text-indigo-300 md:mt-0.5">
                                  {course.code}
                                  {course.ects === null && (
                                    <span className="ml-2 text-amber-600 dark:text-amber-400">
                                      no ECTS listed
                                    </span>
                                  )}
                                </p>
                                {isSelected && (
                                  <p className="mt-1 text-xs font-semibold text-indigo-700 dark:text-indigo-200 md:hidden">
                                    Included in GPA
                                  </p>
                                )}
                              </div>
                              <span className="justify-self-end rounded-lg bg-white/75 px-2.5 py-1 text-xs font-semibold tabular-nums text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-200 md:justify-self-start md:rounded-none md:bg-transparent md:px-0 md:py-0 md:text-sm md:font-normal md:text-indigo-900/75 dark:md:bg-transparent dark:md:text-indigo-100/75">
                                {course.ects ?? "—"}
                                <span className="ml-1 md:hidden">
                                  {course.ects === null ? "" : "ECTS"}
                                </span>
                              </span>
                              <span className="col-span-3 text-xs leading-5 text-indigo-900/55 dark:text-indigo-200/55 md:col-span-1">
                                Lecture {formatHours(course.lecture)} · Tutorial{" "}
                                {formatHours(course.tutorial)} · Lab{" "}
                                {formatHours(course.lab)}
                                {course.homeStudy !== undefined &&
                                  ` · Home study ${course.homeStudy}`}
                              </span>
                              <label className="col-span-2 text-xs font-medium text-indigo-700 dark:text-indigo-200 md:col-span-1 md:text-sm">
                                <span className="mb-1 block md:hidden">
                                  Mark / 100
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  step="0.01"
                                  inputMode="decimal"
                                  value={markText}
                                  onChange={(event) =>
                                    updateMark(key, event.target.value)
                                  }
                                  disabled={course.ects === null}
                                  aria-label={`Mark out of 100 for ${course.code}`}
                                  placeholder="Enter mark"
                                  className={`${inputCls} w-full`}
                                />
                                {course.ects !== null && !grade && (
                                  <span className="mt-1 block text-[11px] font-normal text-indigo-500 dark:text-indigo-300 md:hidden">
                                    {markText.trim()
                                      ? "Enter a mark from 0 to 100"
                                      : "Enter a mark to see the grade"}
                                  </span>
                                )}
                              </label>
                              <span
                                aria-label={
                                  grade ? `Grade ${grade.grade}` : "No grade yet"
                                }
                                className={`flex min-h-11 flex-col items-center justify-center text-center text-sm font-bold md:min-h-0 ${
                                  grade?.grade === "F"
                                    ? "text-red-500"
                                    : grade
                                      ? "gradient-text"
                                      : "text-indigo-300 dark:text-indigo-700"
                                }`}
                              >
                                <span className="text-[10px] font-medium uppercase tracking-wide text-indigo-400 dark:text-indigo-300 md:hidden">
                                  Grade
                                </span>
                                {grade?.grade ?? "—"}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>

          <div className="mt-6 flex flex-col gap-3 border-t border-indigo-100 pt-4 dark:border-indigo-900 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-5 text-indigo-900/55 dark:text-indigo-200/55">
              GPA is weighted by ECTS. Courses with no ECTS listed (such as
              Physical Fitness) are not included.
            </p>
            <button
              type="button"
              onClick={calculate}
              className="btn-gradient w-full rounded-xl px-6 py-3 text-sm font-bold sm:w-auto"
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
              Browser storage is unavailable. Your marks will remain only until
              you close or refresh this page.
            </p>
          )}
        </section>

        <footer className="mt-6 text-center text-xs leading-6 text-indigo-900/45 dark:text-indigo-200/45">
          Grade scale: A+ 90–100 (4.00) · A 85–&lt;90 (4.00) · A− 80–&lt;85
          (3.75) · B+ 75–&lt;80 (3.50) · B 68–&lt;75 (3.00) · B− 65–&lt;68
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
