"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { DEPARTMENTS, type Course } from "@/lib/departments";
import {
  gpaOf,
  gradeFor,
  SCALE,
  standingOf,
  type StandingColor,
} from "@/lib/grades";

type ManualCourse = {
  id: string;
  name: string;
  ects: string;
  mark: string;
  code?: string;
};

type ManualSnapshot = {
  courses: ManualCourse[];
  storageError: boolean;
};

type ManualResult = {
  gpa: number;
  cgpa: number;
  ects: number;
  gradePoints: number;
  courses: number;
};

const STORAGE_KEY = "manual-course-grades-v1";
let manualSnapshot: ManualSnapshot | undefined;
const listeners = new Set<() => void>();
const COURSE_CATALOG = Array.from(
  new Map<string, Course>(
    DEPARTMENTS.flatMap((department) => [
      ...department.coreSemesters,
      ...department.streams.flatMap((stream) => stream.semesters),
    ])
      .flatMap((semester) => semester.courses)
      .map(
        (course): [string, Course] => [
          `${course.code}:${course.name}:${course.ects}`,
          course,
        ]
      )
  ).values()
).sort((a, b) => a.name.localeCompare(b.name));
const BASIC_COURSES: ManualCourse[] = DEPARTMENTS.flatMap((department) =>
  department.coreSemesters.flatMap((semester) => semester.courses)
)
  .slice(0, 4)
  .map((course, index) => ({
    id: `manual-${index + 1}`,
    code: course.code,
    name: course.name,
    ects: course.ects === null ? "" : String(course.ects),
    mark: "",
  }));
const INITIAL_SNAPSHOT: ManualSnapshot = {
  courses: BASIC_COURSES,
  storageError: false,
};

const inputCls =
  "w-full rounded-lg border border-indigo-200/70 bg-white px-3 py-2.5 text-base tabular-nums outline-none transition focus:border-purple-400 focus:ring-2 focus:ring-purple-200 sm:text-sm dark:border-indigo-800 dark:bg-indigo-950/40 dark:focus:ring-purple-900";

const CGPA_INDICATOR_STYLES: Record<
  StandingColor | "neutral",
  { circle: string; score: string }
> = {
  green: {
    circle:
      "border-emerald-400/80 shadow-[0_0_30px_rgba(16,185,129,0.18)]",
    score: "text-emerald-500",
  },
  yellow: {
    circle: "border-amber-400/80 shadow-[0_0_30px_rgba(245,158,11,0.18)]",
    score: "text-amber-500",
  },
  red: {
    circle: "border-red-400/80 shadow-[0_0_30px_rgba(239,68,68,0.18)]",
    score: "text-red-500",
  },
  neutral: {
    circle: "border-slate-400/60 shadow-[0_0_30px_rgba(148,163,184,0.12)]",
    score: "text-indigo-500 dark:text-indigo-300",
  },
};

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
    typeof value.mark === "string" &&
    (!("code" in value) || typeof value.code === "string")
  );
}

function isManualCourseList(value: unknown): value is ManualCourse[] {
  return Array.isArray(value) && value.every(isManualCourse);
}

function getSnapshot(): ManualSnapshot {
  if (typeof window === "undefined") return INITIAL_SNAPSHOT;
  if (manualSnapshot) return manualSnapshot;

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (isManualCourseList(parsed)) {
        manualSnapshot = {
          ...INITIAL_SNAPSHOT,
          courses: parsed.length > 0 ? parsed : BASIC_COURSES,
        };
        return manualSnapshot;
      }
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        "courses" in parsed &&
        isManualCourseList(parsed.courses)
      ) {
        manualSnapshot = {
          ...INITIAL_SNAPSHOT,
          courses: parsed.courses.length > 0 ? parsed.courses : BASIC_COURSES,
        };
        return manualSnapshot;
      }
      console.warn("Saved manual course data had an unexpected format and was ignored.");
    }
  } catch (cause) {
    console.error("Could not load saved manual course grades.", cause);
    manualSnapshot = { ...INITIAL_SNAPSHOT, storageError: true };
    return manualSnapshot;
  }

  manualSnapshot = INITIAL_SNAPSHOT;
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
  const { courses, storageError } = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => INITIAL_SNAPSHOT
  );
  const [result, setResult] = useState<ManualResult | null>(null);
  const [error, setError] = useState("");
  const [coursePickerOpen, setCoursePickerOpen] = useState(false);
  const [courseSearch, setCourseSearch] = useState("");
  const coursePickerTriggerRef = useRef<HTMLButtonElement>(null);
  const coursePickerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!coursePickerOpen) return;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        coursePickerTriggerRef.current?.contains(target) ||
        coursePickerRef.current?.contains(target)
      ) {
        return;
      }
      setCoursePickerOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCoursePickerOpen(false);
    };

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [coursePickerOpen]);

  const matchingCatalogCourses = useMemo(() => {
    const query = courseSearch.trim().toLowerCase();
    return COURSE_CATALOG.filter(
      (course) =>
        !query ||
        course.name.toLowerCase().includes(query) ||
        course.code.toLowerCase().includes(query)
    );
  }, [courseSearch]);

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
    setCoursePickerOpen(false);
    setResult(null);
    setError("");
  };

  const addCatalogCourse = (course: Course) => {
    saveCourses((current) => [
      ...current,
      {
        id: nextCourseId(current),
        code: course.code,
        name: course.name,
        ects: course.ects === null ? "" : String(course.ects),
        mark: "",
      },
    ]);
    setCoursePickerOpen(false);
    setCourseSearch("");
    setResult(null);
    setError("");
  };

  const removeCourse = (id: string) => {
    saveCourses((current) => current.filter((course) => course.id !== id));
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

    const ects = gradedCourses.reduce(
      (total, course) => total + course.credits,
      0
    );
    const gradePoints = gradedCourses.reduce(
      (total, course) =>
        total + course.credits * gradeFor(course.mark).points,
      0
    );

    setResult({
      gpa,
      cgpa: gpa,
      ects,
      gradePoints,
      courses: gradedCourses.length,
    });
    setError("");
  };

  const reset = () => {
    if (
      !window.confirm(
        "Reset the course list to the 4 basic courses?"
      )
    ) {
      return;
    }

    saveManualData(() => INITIAL_SNAPSHOT);
    setResult(null);
    setError("");
  };

  const standing = result ? standingOf(result.cgpa) : null;
  const cgpaIndicatorStyle =
    CGPA_INDICATOR_STYLES[standing?.color ?? "neutral"];

  return (
    <main className="gradient-bg min-h-screen lg:h-dvh lg:min-h-0 lg:overflow-hidden">
      <div className="mx-auto w-full max-w-7xl px-3 py-4 sm:px-6 sm:py-6 lg:flex lg:h-full lg:flex-col lg:py-3">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3 lg:mb-3 lg:shrink-0">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-500 dark:text-indigo-300">
              Ethiopian 4.0 scale
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
              CGPA Calculator
            </h1>
            <p className="mt-1 text-sm text-indigo-950/60 dark:text-indigo-100/60">
              Add courses, marks, and ECTS credits to calculate your academic
              performance.
            </p>
          </div>
          <div className="hidden flex-wrap items-center justify-end gap-2 sm:flex">
            <button
              type="button"
              onClick={calculate}
              className="btn-gradient min-h-10 rounded-xl px-4 py-2 text-sm font-bold"
            >
              Calculate GPA
            </button>
            <button
              type="button"
              onClick={reset}
              aria-label="Reset to basic courses"
              title="Reset to basic courses"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-200 bg-white/70 text-indigo-700 transition hover:bg-white dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                className="h-5 w-5"
              >
                <path
                  d="M4 7v5h5M5.2 12a7 7 0 1 0 2-5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 items-start gap-4 lg:min-h-0 lg:flex-1 lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1.65fr)_minmax(18rem,0.8fr)] lg:items-stretch">
          <div className="contents lg:flex lg:min-h-0 lg:flex-col lg:gap-4">
            <section
              aria-labelledby="courses-heading"
              className="relative order-1 min-w-0 card p-3 sm:p-5 lg:order-none lg:flex lg:min-h-0 lg:flex-1 lg:flex-col"
            >
              <div className="relative z-20 -mx-3 mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-indigo-100 bg-white/95 px-3 pb-3 pt-1.5 backdrop-blur dark:border-indigo-900 dark:bg-indigo-950/95 sm:-mx-5 sm:px-5 lg:shrink-0">
                <div>
                  <h2 id="courses-heading" className="text-lg font-bold">
                    Enter your courses
                  </h2>
                  <p className="mt-1 text-xs text-indigo-900/55 dark:text-indigo-200/55">
                    Add each course, then enter its mark out of 100 and ECTS
                    credits.
                  </p>
                </div>
                <div className="flex shrink-0 flex-nowrap items-center gap-2">
                  <button
                    type="button"
                    ref={coursePickerTriggerRef}
                    aria-expanded={coursePickerOpen}
                    aria-controls={
                      coursePickerOpen ? "course-catalog-picker" : undefined
                    }
                    onClick={() => {
                      setCourseSearch("");
                      setCoursePickerOpen((open) => !open);
                    }}
                    className="min-h-10 rounded-lg border border-indigo-300 bg-white/70 px-2 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-white dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200 sm:px-3 sm:text-sm"
                  >
                    <span className="sm:hidden">+ Add course</span>
                    <span className="hidden sm:inline">+ Add a course</span>
                  </button>
                  <div className="flex items-center gap-2 sm:hidden">
                    <button
                      type="button"
                      onClick={calculate}
                      className="btn-gradient min-h-10 rounded-xl px-2 py-2 text-xs font-bold"
                    >
                      Calculate GPA
                    </button>
                    <button
                      type="button"
                      onClick={reset}
                      aria-label="Reset to basic courses"
                      title="Reset to basic courses"
                      className="flex h-10 w-9 items-center justify-center rounded-xl border border-indigo-200 bg-white/70 text-indigo-700 transition hover:bg-white dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        fill="none"
                        className="h-5 w-5"
                      >
                        <path
                          d="M4 7v5h5M5.2 12a7 7 0 1 0 2-5"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>

              {coursePickerOpen && (
                <section
                  id="course-catalog-picker"
                  ref={coursePickerRef}
                  aria-label="Course catalog"
                  className="absolute left-3 right-3 top-[5.25rem] z-30 max-h-[calc(100%-6.25rem)] overflow-y-auto rounded-xl border border-indigo-200 bg-indigo-50/95 p-3 shadow-xl backdrop-blur dark:border-indigo-800 dark:bg-indigo-950/95 sm:left-5 sm:right-5"
                >
                  <label className="block text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                    Search the course list
                    <input
                      type="search"
                      autoFocus
                      value={courseSearch}
                      onChange={(event) => setCourseSearch(event.target.value)}
                      placeholder="Search by course name or code"
                      aria-label="Search courses"
                      autoComplete="off"
                      className={inputCls + " mt-1 w-full"}
                    />
                  </label>
                  <p
                    aria-live="polite"
                    className="mb-2 mt-2 text-[11px] text-indigo-700/70 dark:text-indigo-200/70"
                  >
                    {matchingCatalogCourses.length} courses found. Select one
                    to add it, or add your own course below.
                  </p>
                  <div className="max-h-60 space-y-1 overflow-y-auto overscroll-contain">
                    {matchingCatalogCourses.length > 0 ? (
                      matchingCatalogCourses.map((course) => {
                        const added = courses.some(
                          (selected) =>
                            selected.code === course.code &&
                            selected.name === course.name &&
                            selected.ects ===
                              (course.ects === null ? "" : String(course.ects))
                        );
                        return (
                          <button
                            key={`${course.code}-${course.name}-${course.ects}`}
                            type="button"
                            disabled={added}
                            onClick={() => addCatalogCourse(course)}
                            className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg bg-white/75 px-3 py-2 text-left text-xs transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/70"
                          >
                            <span className="min-w-0">
                              <span className="block truncate font-semibold">
                                {course.name}
                              </span>
                              <span className="block text-[10px] text-indigo-500 dark:text-indigo-300">
                                {course.code}
                              </span>
                            </span>
                            <span className="shrink-0 font-semibold text-indigo-700 dark:text-indigo-200">
                              {added
                                ? "Added"
                                : course.ects === null
                                  ? "ECTS not listed"
                                  : `${course.ects} ECTS`}
                            </span>
                          </button>
                        );
                      })
                    ) : (
                      <p className="rounded-lg bg-white/60 px-3 py-4 text-center text-xs text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-200">
                        No matching courses. Add it as a custom course instead.
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={addCourse}
                    className="mt-2 min-h-10 w-full rounded-lg border border-indigo-300 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-white/70 dark:border-indigo-800 dark:text-indigo-200 dark:hover:bg-indigo-950/60"
                  >
                    + Add a custom course
                  </button>
                </section>
              )}

              <div className="mb-2 grid grid-cols-[minmax(0,1fr)_3.25rem_1.9rem_2.5rem_1.75rem] gap-1 border-b border-indigo-100 px-1 pb-2 text-[8px] font-bold uppercase tracking-wide text-indigo-400 dark:border-indigo-900 dark:text-indigo-300/70 sm:grid-cols-[minmax(0,1fr)_6.5rem_4.5rem_5.5rem_2.75rem] sm:gap-2 sm:px-2 sm:text-[10px] sm:tracking-wider lg:shrink-0">
                <span>Course</span>
                <span className="text-center">Mark</span>
                <span className="text-center">Grade</span>
                <span className="text-center">ECTS</span>
                <span />
              </div>

              {courses.length > 0 ? (
                <div className="space-y-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                  {courses.map((course, index) => {
                    const grade = validMark(course.mark)
                      ? gradeFor(Number(course.mark))
                      : null;
                    return (
                      <div
                        key={course.id}
                        className="grid min-w-0 grid-cols-[minmax(0,1fr)_3.25rem_1.9rem_2.5rem_1.75rem] items-center gap-1 rounded-xl border border-indigo-100 bg-white/45 p-1 dark:border-indigo-900 dark:bg-indigo-950/20 sm:grid-cols-[minmax(0,1fr)_6.5rem_4.5rem_5.5rem_2.75rem] sm:items-start sm:gap-2 sm:rounded-none sm:border-0 sm:border-b sm:border-indigo-100/70 sm:bg-transparent sm:px-2 sm:pb-2 sm:pt-1 dark:sm:border-indigo-900/70 sm:last:border-b-0"
                      >
                        <label className="min-w-0 text-xs font-medium text-indigo-700 dark:text-indigo-200">
                          <input
                            type="text"
                            value={course.name}
                            onChange={(event) =>
                              updateCourse(course.id, {
                                name: event.target.value,
                              })
                            }
                            placeholder="e.g. Mathematics I"
                            aria-label={`Course ${index + 1} name`}
                            className={
                              inputCls +
                              " min-w-0 w-full px-1.5 py-2 text-xs sm:px-3 sm:py-2.5 sm:text-sm"
                            }
                          />
                          {course.code && (
                            <span className="mt-1 hidden text-[10px] text-indigo-500 dark:text-indigo-300 sm:block">
                              {course.code}
                            </span>
                          )}
                        </label>
                        <label className="min-w-0 text-xs font-medium text-indigo-700 dark:text-indigo-200">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step="0.01"
                            inputMode="decimal"
                            value={course.mark}
                            onChange={(event) =>
                              updateCourse(course.id, {
                                mark: event.target.value,
                              })
                            }
                            placeholder="e.g. 85"
                            aria-label={`Mark out of 100 for course ${index + 1}`}
                            className={
                              inputCls +
                              " min-w-0 w-full px-1.5 py-2 text-xs sm:px-3 sm:py-2.5 sm:text-sm"
                            }
                          />
                        </label>
                        <div className="flex min-w-0 flex-col items-center justify-center rounded-lg bg-indigo-50/70 px-1 py-1.5 dark:bg-indigo-950/40 sm:min-h-11 sm:bg-transparent sm:px-2 sm:py-0 dark:sm:bg-transparent">
                          <span
                            aria-label={
                              grade ? `Grade ${grade.grade}` : "No grade yet"
                            }
                            className={`text-sm font-bold ${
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
                        <label className="min-w-0 text-xs font-medium text-indigo-700 dark:text-indigo-200">
                          <input
                            type="number"
                            min="0.1"
                            step="0.1"
                            inputMode="decimal"
                            value={course.ects}
                            onChange={(event) =>
                              updateCourse(course.id, {
                                ects: event.target.value,
                              })
                            }
                            placeholder="e.g. 5"
                            aria-label={`ECTS credits for course ${index + 1}`}
                            className={
                              inputCls +
                              " min-w-0 w-full px-1.5 py-2 text-xs sm:px-3 sm:py-2.5 sm:text-sm"
                            }
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => removeCourse(course.id)}
                          aria-label={`Remove course ${index + 1}`}
                          className="flex h-10 min-w-0 items-center justify-center rounded-lg border border-red-200/70 px-1 py-2 text-red-500 transition-colors hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2 dark:border-red-900/50 dark:hover:bg-red-950/50 dark:focus-visible:ring-offset-indigo-950 sm:h-11 sm:px-2"
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 24 24"
                            fill="none"
                            className="h-4 w-4"
                          >
                            <path
                              d="M4 7h16M10 11v6m4-6v6M5 7l1 13h12l1-13M9 7V4h6v3"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                          <span className="sr-only">
                            Remove course {index + 1}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-xl bg-indigo-50/70 px-4 py-8 text-center text-sm text-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-200/60">
                  No courses yet. Select <strong>Add a course</strong> to start.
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
                  Browser storage is unavailable. Courses will remain only
                  until you close or refresh this page.
                </p>
              )}
            </section>

            <section
              aria-labelledby="grade-scale-heading"
              className="order-3 min-w-0 card lg:order-none lg:shrink-0"
            >
              <h2 id="grade-scale-heading" className="mb-3 text-base font-bold">
                Grade scale
              </h2>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-11">
                {SCALE.map((tier, index) => {
                  const range =
                    index === 0
                      ? `${tier.min}–100`
                      : tier.min === 0
                        ? `<${SCALE[index - 1].min}`
                        : `${tier.min}–<${SCALE[index - 1].min}`;
                  return (
                    <div
                      key={tier.grade}
                      aria-label={`${range}: ${tier.grade}, ${tier.points.toFixed(2)} points`}
                      className="min-w-0 rounded-md border border-indigo-100 bg-white/50 px-1 py-1.5 text-center dark:border-indigo-900 dark:bg-indigo-950/30 lg:px-0"
                    >
                      <p className="text-[10px] font-bold leading-4 text-indigo-800 dark:text-indigo-100 sm:text-xs lg:text-[10px]">
                        {tier.grade}
                      </p>
                      <p className="text-[9px] font-semibold leading-4 tabular-nums text-indigo-500 dark:text-indigo-300 lg:text-[8px]">
                        {tier.points.toFixed(2)}
                      </p>
                      <p className="mt-0.5 text-[8px] leading-3 tabular-nums text-indigo-900/45 dark:text-indigo-200/45 lg:hidden">
                        {range}
                      </p>
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] text-indigo-900/45 dark:text-indigo-200/45">
                Grade scales may vary by institution.
              </p>
            </section>
          </div>

          <aside className="order-2 min-w-0 space-y-4 lg:order-none lg:space-y-3">
            <section
              aria-labelledby="cgpa-heading"
              className="card card-standing text-center"
            >
              <h2 id="cgpa-heading" className="text-base font-bold">
                Your CGPA
              </h2>
              <div
                className={`mx-auto mt-3 flex h-32 w-32 flex-col items-center justify-center rounded-full border-[6px] bg-white/40 dark:bg-slate-950/30 sm:mt-4 sm:h-40 sm:w-40 lg:mt-2 lg:h-28 lg:w-28 ${cgpaIndicatorStyle.circle}`}
              >
                <p
                  className={`text-3xl font-extrabold tabular-nums sm:text-4xl ${cgpaIndicatorStyle.score}`}
                >
                  {result ? result.cgpa.toFixed(2) : "—"}
                </p>
                <p className="text-sm text-indigo-900/55 dark:text-indigo-200/55">
                  / 4.00
                </p>
              </div>
              <p
                aria-live="polite"
                className={`mt-3 text-sm font-semibold ${
                  standing?.tone ?? "text-indigo-500 dark:text-indigo-300"
                }`}
              >
                {standing?.label ?? "Calculate to see your standing"}
              </p>
              <p className="mt-1 text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                GPA {result ? result.gpa.toFixed(2) : "—"}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2 text-left lg:mt-2">
                <div className="rounded-lg bg-white/50 p-3 dark:bg-indigo-950/30 lg:p-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-indigo-500 dark:text-indigo-300">
                    Total ECTS
                  </p>
                  <p className="mt-1 text-lg font-bold tabular-nums">
                    {result?.ects ?? 0}
                  </p>
                </div>
                <div className="rounded-lg bg-white/50 p-3 dark:bg-indigo-950/30 lg:p-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-indigo-500 dark:text-indigo-300">
                    Grade points
                  </p>
                  <p className="mt-1 text-lg font-bold tabular-nums">
                    {result ? result.gradePoints.toFixed(2) : "0.00"}
                  </p>
                </div>
              </div>
              <p className="mt-2 text-xs text-indigo-900/50 dark:text-indigo-200/50">
                {result
                  ? `${result.courses} courses counted`
                  : `${courses.length} courses entered`}
              </p>
            </section>

            <section className="card">
              <h2 className="text-sm font-bold">About CGPA</h2>
              <p className="mt-1 text-xs leading-5 text-indigo-900/60 dark:text-indigo-200/60">
                CGPA is the credit-weighted average of your course grade points.
                Enter every course and credit accurately for the best result.
              </p>
            </section>

          </aside>
        </div>

        <footer className="mt-5 text-center text-xs text-indigo-900/45 dark:text-indigo-200/45 lg:mt-3 lg:shrink-0">
          <span className="block">
            GPA and CGPA use the Ethiopian 4.0 grade scale shown above.
          </span>
          <span className="mt-1 block">
            Built by{" "}
            <a
              href="https://richmanbeka.github.io/Portfolio/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-indigo-700/70 underline-offset-2 transition hover:text-indigo-700 hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 dark:text-indigo-200/70 dark:hover:text-indigo-100"
            >
              richmanbeka
            </a>
          </span>
        </footer>
      </div>
    </main>
  );
}
