import { readFile, writeFile } from 'node:fs/promises';
import { validateQuestion } from '../src/lib/scoring';
import { bankFor, loadBank } from './bank';
import { validate } from './curriculum';
import type { Course, Lesson } from '../src/lib/model';
/** Apply the authored question bank in data/questions/ to data/curriculum.json. No network, no D1. */
const path = 'data/curriculum.json';
const data: { syncedAt: string; courses: Course[]; lessons: Lesson[] } =
  JSON.parse(await readFile(path, 'utf8'));
const bank = loadBank();
const unknown = [...bank.keys()].filter(
  (id) => !data.lessons.some((l) => l.id === id),
);
if (unknown.length)
  throw Error('Bank names unknown lessons: ' + unknown.join(', '));
let replaced = 0,
  authored = 0,
  before = 0;
const errors: string[] = [];
for (const l of data.lessons) {
  const questions = bankFor(bank, l);
  if (!questions) continue;
  before += l.questions.length;
  for (const q of questions) {
    if (!l.sections.some((s) => s.id === q.sectionId))
      errors.push(q.id + ': section ' + q.sectionId + ' not in lesson');
    if (q.type !== 'write-code' && q.type !== 'dom-css')
      for (const e of validateQuestion(q)) errors.push(q.id + ': ' + e);
    if (
      ['multiple-choice', 'multiple-select'].includes(q.type) &&
      q.answer.some((a) => !/^\d+$/.test(a) || Number(a) >= q.options.length)
    )
      errors.push(q.id + ': answer index out of range');
    if (new Set(q.options).size !== q.options.length)
      errors.push(q.id + ': duplicate options');
    if (q.options.some((o) => !o.trim())) errors.push(q.id + ': empty option');
    if (!q.explanation.trim() || q.explanation.length < 20)
      errors.push(q.id + ': explanation too thin');
    if (!q.hints.length) errors.push(q.id + ': missing hint');
  }
  l.questions = questions;
  replaced++;
  authored += questions.length;
}
if (errors.length) throw Error(errors.join('\n'));
const validation = validate(data.courses, data.lessons);
if (validation.length) throw Error(validation.join('\n'));
await writeFile(path, JSON.stringify(data, null, 2));
const courses = new Set([...bank.keys()].map((id) => id.split('/')[0]));
console.log(
  `Authored bank applied: ${authored} questions across ${replaced} lessons in ${courses.size} courses (replaced ${before}).`,
);
