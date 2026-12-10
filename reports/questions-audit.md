# Quiz bank audit and rewrite

Scope: every question in `data/curriculum.json` at the commit this branch starts from, across all 12 courses: 237 lessons, 236 of them with questions, **844 questions** in total.

Every question was judged against the lesson it belongs to: whether it can be answered without reading the lesson, whether the options give the answer away, whether the wording is ambiguous, whether more than one option is defensible, whether the keyed answer is right, whether the explanation explains, and whether the lesson's main ideas are covered at all.

## Where the questions came from

| Source | Count | Share |
| --- | --- | --- |
| Machine clozes from `scripts/enrichment.ts` (`origin: generated`) | 490 | 58% |
| Course source questions, machine translated (`origin: source`) | 353 | 42% |
| Hand written (`origin: manual`) | 1 | 0% |

The clozes are produced at sync time for every lesson, so they are the bulk of the bank and the bulk of the defects. The source questions come from each course's `check_your_understanding` section and were translated mechanically.

## Defects found

| Defect | Count | Example |
| --- | --- | --- |
| Cloze that pastes the whole source paragraph into the prompt (up to 624 characters), blanks one term | 490 | `privacy/fingerprinting:recall:87d6cddb07f5` |
| Cloze whose "explanation" is the same paragraph text that is already in the prompt, so it explains nothing | 205 | `javascript/data-types:recall:7385c011de92` |
| Source question whose explanation is per-option answer-key text ("إجابة صحيحة" / "يُرجى إعادة المحاولة"), which both leaks the answer and teaches nothing | 178 | `html/overview:q:215bf392f60c` |
| Machine-translation artifacts: English tokens left inside Arabic prompts and options | 157 | `html/attributes:q:2d25e81e3004` (options `["خطأ", "True"]`) |
| Only two options, so the question is a coin flip dressed as a multiple choice | 87 | `html/semantic-html:q:ab4d8f07a896` (`["خطأ", "صحيح"]`) |
| Multiple-select where every option is correct | 4 | `performance/understanding-the-critical-path:q:642d56857258` |
| Options too short to be meaningful (`"c"` and similar) | 63 | — |
| Same answer repeated three or more times inside one lesson | 10 lessons | `html/links` (`href` x3), `css/spacing` (`margin` x3) |
| Duplicate prompt inside a lesson | 1 | `privacy/fingerprinting` |
| Marked `needs-review` in the data | 9 | `css/selectors` |

Coverage: of 1991 teachable content sections (introductions, resources, "check your understanding" and similar excluded), 399 had a question before and 470 now.

### Worst examples, in context

- `privacy/fingerprinting:recall:87d6cddb07f5` — a 624-character paragraph with one blank. A learner cannot answer it from the lesson without re-reading the exact paragraph, and after answering they learn nothing they did not just read.
- `html/attributes:q:2d25e81e3004` — prompt in Arabic, options `خطأ` and `True`. The English option is a translation artifact, and the pair is a true/false guess.
- `performance/web-worker-overview:q:c43ad0c049a2` — every option is a correct statement about what workers can access, so the question has three right answers and no way to pick one.
- `html/links`, `css/spacing`, `css/z-index`, `css/typography`, `javascript/functions/this`, `performance/resource-hints` — the same cloze answer three times each; answering once answers the rest.
- `css/selectors` — 9 questions still flagged `needs-review` in the shipped data.

## Findings by course

| Course | Before | After | Generated clozes | Answer-key explanations | Two-option | Translation artifacts | All-options-correct |
| --- | --- | --- | --- | --- | --- | --- | --- |
| html | 98 | 69 | 60 | 37 | 6 | 15 | 0 |
| css | 241 | 124 | 108 | 68 | 36 | 74 | 0 |
| javascript | 83 | 51 | 54 | 0 | 4 | 15 | 0 |
| performance | 63 | 29 | 30 | 33 | 22 | 19 | 2 |
| privacy | 8 | 20 | 8 | 0 | 0 | 0 | 0 |
| accessibility | 29 | 40 | 29 | 0 | 0 | 0 | 0 |
| images | 31 | 21 | 31 | 0 | 0 | 0 | 0 |
| design | 85 | 27 | 41 | 12 | 18 | 19 | 0 |
| forms | 83 | 41 | 52 | 26 | 1 | 11 | 2 |
| pwa | 49 | 47 | 49 | 0 | 0 | 0 | 0 |
| testing | 27 | 18 | 22 | 0 | 0 | 2 | 0 |
| ai | 47 | 24 | 6 | 2 | 0 | 2 | 0 |
| **Total** | **844** | **511** | **490** | **178** | **87** | **157** | **4** |

The count goes down in most courses because one 600-character cloze is not worth one question: several of them were replaced by a single question that tests the idea the paragraph was teaching. Privacy, accessibility, forms, pwa and ai gain questions because their lessons were thin or had no question on the ideas that carry the lesson.

## What changed

The whole bank is rewritten, not patched: 844 questions out, 511 in, all authored in Arabic at the level of their lesson.

- `data/questions/*.json` — one file per course, keyed by lesson id and section id. Every question has one correct answer (or 2+ for multiple-select), 3-4 plausible distractors, a `hints` entry and an explanation that teaches the idea instead of restating the key.
- `scripts/bank.ts` and `scripts/questions-bank.ts` — the authored bank replaces the questions of every lesson it covers, so the sync no longer appends machine clozes to those lessons. `npm run questions:bank` applies the bank to `data/curriculum.json`.
- `scripts/curriculum.ts` — during sync, a lesson covered by the bank takes its questions from the bank; lessons without a bank entry keep the old enrichment path.
- `scripts/import-db.ts` — before upserting, deletes banked-out questions that have no `question_attempts` rows, and marks any that do have attempts `needs-review` instead of deleting learner history.
- 12 landing, welcome, conclusion and glossary pages that previously carried a single machine cloze now carry no question, since they teach no idea to test. Lessons that do teach something kept or gained questions.

Questions per lesson are unchanged in shape: 2-3 per lesson on the ideas the lesson actually teaches, concentrated on the sections that carry the teaching rather than spread one per section.

## How to apply

```sh
npm run questions:bank      # apply data/questions/*.json to data/curriculum.json
npm run questions:validate  # structural validation of every published question
npm run curriculum:validate # curriculum integrity
npm run db:prepare          # build data/import.sql for D1
```

`data/import.sql` in this branch is the ready import file. Nothing was imported into D1.
