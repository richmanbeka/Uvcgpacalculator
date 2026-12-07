# Course Grade Calculator

A Next.js grade calculator for the Software Engineering and Computing Technology
five-year curriculum. It includes the shared foundation courses and the Software
Engineering, Information Technology, Artificial Intelligence, and Cyber Security
streams.

The home page (`/`) is a searchable department directory. Department records
added to `DEPARTMENTS` automatically appear in search and use the matching
`/<department-slug>` calculator route. The manual calculator is available at
`/manual-calculator` for students who want to enter their own courses.

## Use the calculator

For a listed department:

1. Choose a specialization stream and the year and semester.
2. Tick courses or enter marks out of 100 directly.
3. Optionally enter your previous total ECTS and CGPA.
4. Select **Calculate GPA**. The semester GPA is weighted by each course's
   ECTS value; CGPA combines that GPA with your previous record, weighted by
   completed ECTS.

For manual entry, open **Manual GPA Calculator**, add a row for each course,
enter its name, ECTS credits, and mark out of 100, then calculate. It also
supports previous ECTS and CGPA for cumulative results.

Course selections and marks are saved in the current browser. Courses without
an ECTS value in the supplied curriculum are displayed but excluded from GPA.

| Mark interval | Grade | Grade points |
| --- | --- | ---: |
| 90–100 | A+ | 4.00 |
| 85–<90 | A | 4.00 |
| 80–<85 | A− | 3.75 |
| 75–<80 | B+ | 3.50 |
| 70–<75 | B | 3.00 |
| 65–<70 | B− | 2.75 |
| 60–<65 | C+ | 2.50 |
| 50–<60 | C | 2.00 |
| 45–<50 | C− | 1.75 |
| 40–<45 | D | 1.00 |
| <40 | F | 0.00 |

Curriculum data lives in `src/lib/departments.ts`. To add a department, add its
courses, terms, and streams to `DEPARTMENTS`; the selector and calculator use
the same data model.

## Development

```bash
pnpm install
pnpm dev
```

Run `pnpm lint` and `pnpm build` to validate changes.
