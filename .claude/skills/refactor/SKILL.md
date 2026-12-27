---
name: refactor
description: Use when asked to refactor, clean up, simplify or restructure existing code without changing what it does - long functions, duplication, unclear names, deep nesting, dead code, oversized classes.
---

# Refactor

Improve the structure and readability of existing code in small, tested steps, without changing its behavior.

## Rules

- Keep behavior: same inputs, outputs, side effects, errors and public API.
- Never mix refactoring with features or bug fixes. A bug found on the way: report it, fix it separately.
- Small steps; run the tests after each one.
- No tests for the code: write them first or ask the user.
- Find analogous elements (classes, functions, modules, files doing the same kind of job) and bring them to one shape: same structure, naming, order, signatures and patterns. Differences only where the job differs.
- Follow the project's conventions (CLAUDE.md, surrounding code) over the fixes below.
- Do not refactor without a purpose, code that will not change again, or beyond the scope the user asked for.

## Process

1. Read the code and its callers, tests and exports.
2. Run the tests and type-check; note the baseline.
3. Find the elements analogous to the refactored code and list where they differ without reason.
4. Name the smells and inconsistencies to fix and the fix for each.
5. Apply one fix, run the tests, repeat.
6. Update callers, tests and docs the change touched.
7. Run the full test suite and type-check; compare with the baseline.

## Smells and fixes

| Smell                                       | Fix                                                |
| ------------------------------------------- | -------------------------------------------------- |
| Long function                               | Extract functions, each doing one thing            |
| Duplicated code                             | Extract shared logic                               |
| Class doing many things                     | Split by responsibility                            |
| Long parameter list                         | Group related parameters into an object            |
| Method using another object's data          | Move it to the object that owns the data           |
| Primitives for domain concepts              | Domain type or value object                        |
| Magic numbers and strings                   | Named constants or enums                           |
| Deep nesting                                | Guard clauses, early returns                       |
| Dead code, unused imports, commented code   | Delete it                                          |
| Reaching deep into other objects            | Ask the owner object for the result                |
| Long `if`/`switch` on a type                | Polymorphism or a lookup map                       |
| Analogous elements built differently        | Align to one shape: structure, names, signatures   |
| Unclear names                               | Rename to what it does or holds                    |
| Long or redundant comments                  | Max 2 lines, only what the code hides, no why      |
| Missing or `any` types on public APIs       | Explicit types                                     |

Prefer the simplest fix; add a pattern (strategy, builder, chain) only when the simple fix does not remove the smell.

## Naming and file layout

### Backend (class-based)

| Element                                                | Folder                       | File name                                  | Example                  |
| ------------------------------------------------------ | ---------------------------- | ------------------------------------------ | ------------------------ |
| Class                                                  | its layer (`services/`, ...) | PascalCase, class name                     | `SettingService.ts`      |
| Utility class                                          | `utils/`                     | PascalCase, class name                     | `ConcurrencyQueue.ts`    |
| Helper: simple stateless function                      | `helpers/`                   | kebab-case                                 | `compare-scrapers.ts`    |
| Interface that classes implement                       | `interfaces/`                | PascalCase, interface name with suffix `I` | `AnomalyManagerI.ts`     |
| DTO: request/response body, create/update/select input | `dtos/`                      | PascalCase with suffix `Dtos`              | `CountryDtos.ts`         |
| Other plain type                                       | `types/`                     | kebab-case with suffix `.types.ts`         | `listing-price.types.ts` |

A DTO name ends with `Dto`; shapes nested in a DTO stay in its file, without the suffix.

When renaming or moving a file, update its imports and move its test file to the matching path.

## Done when

- All tests and type-check pass as in the baseline.
- No behavior change in the diff.
- Each change maps to a named smell.
- Analogous elements share one shape.
