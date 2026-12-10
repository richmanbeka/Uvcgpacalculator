# CGPA Calculator

A single-page Next.js calculator for entering course names, ECTS credits, and
marks, then calculating GPA and CGPA on the Ethiopian 4.0 scale.

## Use the calculator

1. Select **Add a course** and search the existing curriculum by course name
   or code. Select a result to fill its course name and ECTS, or choose
   **Add a custom course** to enter your own.
2. Enter each course mark out of 100 and ECTS credits. The matching grade
   appears automatically.

3. Select **Calculate GPA** to see your GPA, CGPA, ECTS, and grade
   points.
4. Use the reset icon to return to the four starter courses.

Four foundation courses are shown when you first open the calculator. All
courses from the available department streams can be found with search.
Course entries are saved in the current browser.
The grade scale is displayed in a compact, single-row layout.

| Mark interval | Grade | Grade points |
| --- | --- | ---: |
| 90–100 | A+ | 4.00 |
| 85–<90 | A | 4.00 |
| 80–<85 | A− | 3.75 |
| 75–<80 | B+ | 3.50 |
| 68–<75 | B | 3.00 |
| 65–<68 | B− | 2.75 |
| 60–<65 | C+ | 2.50 |
| 50–<60 | C | 2.00 |
| 45–<50 | C− | 1.75 |
| 40–<45 | D | 1.00 |
| <40 | F | 0.00 |

## Development

```bash
pnpm install
pnpm dev
```

Run `pnpm lint` and `pnpm build` to validate changes.
