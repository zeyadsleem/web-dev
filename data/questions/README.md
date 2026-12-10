# Authored question bank

One file per course. Each file replaces the questions of the lessons it lists, so the sync never appends generated clozes to those lessons.

## Format

```json
{
  "courseId": "css",
  "lessons": {
    "css/color": [
      {
        "sectionId": "color-spaces",
        "type": "multiple-choice",
        "prompt": "…",
        "options": ["…", "…", "…", "…"],
        "answer": ["0"],
        "explanation": "…",
        "hints": ["…"],
        "difficulty": 1
      }
    ]
  }
}
```

- `lessons` keys are lesson ids exactly as they appear in `data/curriculum.json`; `sectionId` must be a section id of that lesson. The applier fails loudly and lists every mismatch.
- `answer` holds indices into `options` as strings, the same convention as the rest of the app (`src/lib/scoring.ts`): exactly one index for `multiple-choice`, two or more for `multiple-select`.
- `explanation` teaches the idea rather than restating the key, and `hints` is never empty.
- An empty array for a lesson means the lesson carries no questions on purpose (welcome, conclusion and glossary pages that teach nothing to test).

## Applying

```sh
npm run questions:bank      # writes data/curriculum.json from this bank
npm run questions:validate
npm run curriculum:validate
npm run db:prepare          # rebuilds data/import.sql
```

`scripts/bank.ts` materializes each entry as `id = "<lessonId>:bank:<n>"`, `origin: "manual"`, `status: "validated"`, `sourceHash: <lesson hash>`, which is the same question shape the importer and the app already read.
