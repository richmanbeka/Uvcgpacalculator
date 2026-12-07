"use client";

import { useState } from "react";
import Link from "next/link";
import { DEPARTMENTS } from "@/lib/departments";

export default function Home() {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();
  const departments = DEPARTMENTS.filter((department) =>
    [
      department.name,
      department.description,
      ...department.streams.flatMap((stream) => [
        stream.name,
        stream.description,
      ]),
    ].some((value) => value.toLowerCase().includes(normalizedQuery))
  );

  return (
    <main className="gradient-bg min-h-screen">
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <header className="mb-12">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-2 text-xs font-semibold tracking-wide text-indigo-700 shadow-sm dark:bg-indigo-950/50 dark:text-indigo-200">
            <span aria-hidden="true">🇪🇹</span>
            STUDENT GPA CALCULATOR
          </p>
          <div className="grid gap-8 lg:grid-cols-[1.4fr_0.6fr] lg:items-end">
            <div>
              <h1 className="gradient-text max-w-3xl text-4xl font-extrabold tracking-tight sm:text-6xl">
                Your courses. Your progress. One clear picture.
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-7 text-indigo-950/65 dark:text-indigo-100/65">
                Choose your department to find your course list, enter your
                grades, and calculate your semester GPA on the Ethiopian 4.0
                scale.
              </p>
            </div>
            <div className="rounded-2xl border border-white/70 bg-white/55 p-5 dark:border-indigo-900 dark:bg-indigo-950/35">
              <p className="text-sm font-bold text-indigo-950 dark:text-indigo-100">
                Don&apos;t see your department?
              </p>
              <p className="mt-2 text-sm leading-6 text-indigo-950/60 dark:text-indigo-100/60">
                Calculate your GPA now by adding your own course names, credits,
                and marks.
              </p>
              <Link
                href="/manual-calculator"
                className="mt-4 inline-flex rounded-lg border border-indigo-200 bg-white/70 px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-white dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200"
              >
                Open manual calculator
              </Link>
            </div>
          </div>
        </header>

        <section aria-labelledby="departments-heading">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-500 dark:text-indigo-300">
                Find your program
              </p>
              <h2
                id="departments-heading"
                className="mt-1 text-2xl font-bold text-indigo-950 dark:text-indigo-100"
              >
                Departments
              </h2>
            </div>
            <label className="relative block w-full sm:max-w-sm">
              <span className="sr-only">Search departments</span>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-indigo-400"
              >
                ⌕
              </span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search departments or streams"
                className="w-full rounded-xl border border-indigo-200/70 bg-white/80 py-3 pl-10 pr-4 text-sm outline-none transition placeholder:text-indigo-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-200 dark:border-indigo-800 dark:bg-indigo-950/40 dark:placeholder:text-indigo-500 dark:focus:ring-indigo-900"
              />
            </label>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {departments.map((department) => (
              <article
                key={department.slug}
                className="group relative overflow-hidden rounded-3xl border border-indigo-200/70 bg-white/80 p-6 shadow-lg shadow-indigo-500/5 transition hover:-translate-y-1 hover:shadow-xl hover:shadow-indigo-500/10 dark:border-indigo-800 dark:bg-indigo-950/55 sm:p-8"
              >
                <div
                  aria-hidden="true"
                  className="absolute -right-12 -top-14 h-48 w-48 rounded-full bg-indigo-400/10 blur-2xl transition group-hover:bg-violet-400/20"
                />
                <div className="relative">
                  <div className="mb-7 flex items-start justify-between gap-4">
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-2xl text-white shadow-lg shadow-indigo-500/20">
                      🎓
                    </span>
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                      Available now
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-indigo-950 dark:text-indigo-100 sm:text-2xl">
                    {department.name}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-indigo-950/60 dark:text-indigo-100/60">
                    {department.description}
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    {department.streams.map((stream) => (
                      <span
                        key={stream.slug}
                        className="rounded-full border border-indigo-100 bg-indigo-50/80 px-3 py-1 text-xs font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200"
                      >
                        {stream.name}
                      </span>
                    ))}
                  </div>
                  <Link
                    href={`/${department.slug}`}
                    className="btn-gradient mt-8 inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold"
                  >
                    Open course calculator
                    <span aria-hidden="true" className="transition group-hover:translate-x-1">
                      →
                    </span>
                  </Link>
                </div>
              </article>
            ))}
            {departments.length === 0 && (
              <div className="rounded-3xl border border-dashed border-indigo-300/80 bg-white/35 p-8 text-center dark:border-indigo-800 dark:bg-indigo-950/20 md:col-span-2">
                <h3 className="text-lg font-bold text-indigo-900 dark:text-indigo-100">
                  No matching departments
                </h3>
                <p className="mt-2 text-sm text-indigo-900/55 dark:text-indigo-200/55">
                  Try another search, or calculate your GPA by entering courses
                  manually.
                </p>
                <Link
                  href="/manual-calculator"
                  className="btn-gradient mt-5 inline-flex rounded-xl px-5 py-3 text-sm font-bold"
                >
                  Use manual calculator
                </Link>
              </div>
            )}
          </div>
        </section>

        <footer className="mt-12 border-t border-indigo-200/50 pt-5 text-center text-xs text-indigo-900/45 dark:border-indigo-900/50 dark:text-indigo-200/45">
          GPA is calculated using the course ECTS credits and marks entered.
        </footer>
      </div>
    </main>
  );
}
