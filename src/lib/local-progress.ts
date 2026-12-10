import { get, writable } from 'svelte/store';

// Progress for readers without an account. Everything lives on the device so a
// quiz can be answered, graded and reviewed with no session at all. Every read
// and write is defensive: a blocked, full or missing localStorage must never
// stop a lesson from working, and a damaged payload must never crash a page.
export const STORAGE_KEY = 'learnlab.progress.v1';

export type StoredAnswer = {
  correct: boolean;
  answer: string[];
  explanation: string;
  prompt: string;
  lessonTitle: string;
  sourceHash: string;
  failures: number;
  at: number;
};

export type LessonRecord = {
  answers: Record<string, StoredAnswer>;
  completedAt: number | null;
  sectionId: string | null;
  offset: number;
  updatedAt: number;
};

export type ProgressState = { lessons: Record<string, LessonRecord> };

export type AnswerInput = {
  correct: boolean;
  answer: string[];
  explanation?: string;
  prompt?: string;
  lessonTitle?: string;
  sourceHash?: string;
};

export type ReviewItem = {
  lessonId: string;
  lessonTitle: string;
  id: string;
  prompt: string;
  failures: number;
  at: number;
};

const blank = (): ProgressState => ({ lessons: {} });

const text = (value: unknown, limit = 4000) =>
  typeof value === 'string' ? value.slice(0, limit) : '';

const count = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

const plain = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

function readAnswer(raw: unknown): StoredAnswer | null {
  const value = plain(raw);
  if (!value || typeof value.correct !== 'boolean') return null;
  return {
    correct: value.correct,
    answer: Array.isArray(value.answer)
      ? value.answer.filter((item) => typeof item === 'string').map(String)
      : [],
    explanation: text(value.explanation),
    prompt: text(value.prompt),
    lessonTitle: text(value.lessonTitle, 300),
    sourceHash: text(value.sourceHash, 200),
    failures: Math.max(0, Math.round(count(value.failures))),
    at: count(value.at),
  };
}

// Turns anything found in storage into the shape the pages rely on, dropping
// entries that do not look like progress instead of trusting them.
export function normalizeState(raw: unknown): ProgressState {
  const state = blank();
  const lessons = plain(raw)?.lessons;
  if (!plain(lessons)) return state;
  for (const [lessonId, rawLesson] of Object.entries(lessons as object)) {
    const value = plain(rawLesson);
    if (!lessonId || !value) continue;
    const answers: Record<string, StoredAnswer> = {};
    const rawAnswers = plain(value.answers);
    if (rawAnswers)
      for (const [questionId, rawAnswer] of Object.entries(rawAnswers)) {
        const answer = readAnswer(rawAnswer);
        if (questionId && answer) answers[questionId] = answer;
      }
    const completedAt = count(value.completedAt);
    state.lessons[lessonId] = {
      answers,
      completedAt: completedAt > 0 ? completedAt : null,
      sectionId: typeof value.sectionId === 'string' ? value.sectionId : null,
      offset: Math.max(0, count(value.offset)),
      updatedAt: count(value.updatedAt),
    };
  }
  return state;
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    // Access can throw when storage is blocked by the browser.
    return null;
  }
}

export function readProgress(): ProgressState {
  const store = storage();
  if (!store) return blank();
  try {
    const raw = store.getItem(STORAGE_KEY);
    return raw ? normalizeState(JSON.parse(raw)) : blank();
  } catch {
    return blank();
  }
}

export const localProgress = writable<ProgressState>(blank());

export const progressSnapshot = () => get(localProgress);

let started = false;

export function initProgress() {
  if (started || typeof window === 'undefined') return;
  started = true;
  localProgress.set(readProgress());
}

function persist(state: ProgressState) {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked: the in-memory copy keeps this visit working.
  }
}

function update(mutate: (state: ProgressState) => void) {
  if (typeof window === 'undefined') return;
  const next = structuredClone(get(localProgress));
  mutate(next);
  localProgress.set(next);
  persist(next);
}

function lessonRecord(state: ProgressState, lessonId: string) {
  const existing = state.lessons[lessonId];
  if (existing) return existing;
  const created: LessonRecord = {
    answers: {},
    completedAt: null,
    sectionId: null,
    offset: 0,
    updatedAt: 0,
  };
  state.lessons[lessonId] = created;
  return created;
}

export function recordAnswer(
  lessonId: string,
  questionId: string,
  input: AnswerInput,
) {
  update((state) => {
    const record = lessonRecord(state, lessonId);
    const previous = record.answers[questionId];
    const sameQuestion =
      !input.sourceHash ||
      !previous ||
      !previous.sourceHash ||
      previous.sourceHash === input.sourceHash;
    const failures = input.correct
      ? 0
      : Math.max(1, (sameQuestion ? previous?.failures || 0 : 0) + 1);
    record.answers[questionId] = {
      correct: input.correct,
      answer: input.answer.map((item) => String(item).slice(0, 20000)),
      explanation: text(input.explanation),
      prompt: text(input.prompt),
      lessonTitle: text(input.lessonTitle, 300),
      sourceHash: text(input.sourceHash, 200),
      failures,
      at: Date.now(),
    };
    record.updatedAt = Date.now();
  });
}

export function recordAttempts(
  entries: (AnswerInput & { lessonId: string; questionId: string })[],
) {
  for (const { lessonId, questionId, ...input } of entries)
    recordAnswer(lessonId, questionId, input);
}

export function markCompleted(lessonId: string) {
  update((state) => {
    const record = lessonRecord(state, lessonId);
    record.completedAt = Date.now();
    record.updatedAt = Date.now();
  });
}

export function savePosition(
  lessonId: string,
  sectionId: string,
  offset: number,
) {
  update((state) => {
    const record = lessonRecord(state, lessonId);
    record.sectionId = sectionId;
    record.offset = Math.max(0, Math.min(100000, Math.round(offset)));
    record.updatedAt = Date.now();
  });
}

export function passedIds(
  state: ProgressState,
  lessonId: string,
  hashes: Record<string, string> = {},
) {
  const passed = new Set<string>();
  const record = state.lessons[lessonId];
  if (!record) return passed;
  for (const [questionId, answer] of Object.entries(record.answers)) {
    const hash = hashes[questionId];
    const current = !hash || !answer.sourceHash || answer.sourceHash === hash;
    if (answer.correct && current) passed.add(questionId);
  }
  return passed;
}

export function completedLessonIds(state: ProgressState) {
  return new Set(
    Object.entries(state.lessons)
      .filter(([, record]) => record.completedAt)
      .map(([lessonId]) => lessonId),
  );
}

export function answerStats(state: ProgressState) {
  let answered = 0,
    correct = 0;
  for (const record of Object.values(state.lessons))
    for (const answer of Object.values(record.answers)) {
      answered += 1;
      if (answer.correct) correct += 1;
    }
  return { answered, correct };
}

export function reviewItems(state: ProgressState): ReviewItem[] {
  const items: ReviewItem[] = [];
  for (const [lessonId, record] of Object.entries(state.lessons))
    for (const [questionId, answer] of Object.entries(record.answers))
      if (!answer.correct && answer.prompt)
        items.push({
          lessonId,
          lessonTitle: answer.lessonTitle || lessonId,
          id: questionId,
          prompt: answer.prompt,
          failures: answer.failures || 1,
          at: answer.at,
        });
  return items.sort((a, b) => b.failures - a.failures || b.at - a.at);
}
