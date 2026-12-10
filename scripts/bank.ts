import { existsSync, readFileSync, readdirSync } from 'node:fs';
import type { Lesson, Question } from '../src/lib/model';
/** Authored questions, one file per course in data/questions/. Reviewed by hand against each lesson. */
type Authored = Pick<
  Question,
  | 'sectionId'
  | 'type'
  | 'prompt'
  | 'options'
  | 'answer'
  | 'explanation'
  | 'hints'
  | 'difficulty'
> & { validator?: Question['validator']; starter?: string };
type BankFile = { courseId: string; lessons: Record<string, Authored[]> };
export type Bank = Map<string, Authored[]>;
export function loadBank(dir = 'data/questions'): Bank {
  const bank: Bank = new Map();
  if (!existsSync(dir)) return bank;
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()) {
    const parsed: BankFile = JSON.parse(readFileSync(`${dir}/${file}`, 'utf8'));
    for (const [lessonId, questions] of Object.entries(parsed.lessons))
      bank.set(lessonId, questions);
  }
  return bank;
}
/** Materialize authored questions for a lesson, or null when the lesson has no authored bank. */
export function bankFor(bank: Bank, lesson: Lesson): Question[] | null {
  const authored = bank.get(lesson.id);
  if (!authored) return null;
  return authored.map((q, i) => ({
    ...q,
    id: `${lesson.id}:bank:${i + 1}`,
    lessonId: lesson.id,
    origin: 'manual' as const,
    status: 'validated' as const,
    sourceHash: lesson.hash,
  }));
}
