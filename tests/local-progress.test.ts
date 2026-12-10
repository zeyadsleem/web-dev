import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProgressState } from '../src/lib/local-progress';

function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    clear: () => map.clear(),
    key: (index: number) => [...map.keys()][index] ?? null,
    get length() {
      return map.size;
    },
    dump: () => Object.fromEntries(map),
  };
}

// A fresh module per test so the one-time storage read is exercised each time.
async function load(storage?: unknown) {
  vi.resetModules();
  if (storage !== undefined) vi.stubGlobal('window', { localStorage: storage });
  return import('../src/lib/local-progress');
}

const empty = (): ProgressState => ({ lessons: {} });

describe('device progress for readers without an account', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('answers a question, then reads the same answer back after a reload', async () => {
    const storage = fakeStorage();
    const first = await load(storage);
    first.initProgress();
    first.recordAnswer('css/box-model', 'css/box-model:q:1', {
      correct: true,
      answer: ['1'],
      explanation: 'لأن الحشو يضاف إلى العرض.',
      prompt: 'ما عرض الصندوق؟',
      lessonTitle: 'نموذج الصندوق',
      sourceHash: 'hash-a',
    });

    const saved = JSON.parse(storage.dump()[first.STORAGE_KEY]);
    expect(
      saved.lessons['css/box-model'].answers['css/box-model:q:1'].correct,
    ).toBe(true);

    const reloaded = await load(storage);
    reloaded.initProgress();
    const record = reloaded.readProgress().lessons['css/box-model'];
    expect(record.answers['css/box-model:q:1'].answer).toEqual(['1']);
    expect(record.answers['css/box-model:q:1'].explanation).toBe(
      'لأن الحشو يضاف إلى العرض.',
    );
    expect(reloaded.reviewItems(reloaded.readProgress())).toEqual([]);
  });

  it('counts a wrong answer for review and clears it once answered correctly', async () => {
    const storage = fakeStorage();
    const store = await load(storage);
    store.initProgress();
    const answer = { answer: ['x'], prompt: 'سؤال', lessonTitle: 'درس' };
    store.recordAnswer('javascript/introduction', 'q1', {
      ...answer,
      correct: false,
    });
    store.recordAnswer('javascript/introduction', 'q1', {
      ...answer,
      correct: false,
    });
    const failed = store.reviewItems(store.readProgress());
    expect(failed).toHaveLength(1);
    expect(failed[0].failures).toBe(2);
    expect(failed[0].lessonTitle).toBe('درس');

    store.recordAnswer('javascript/introduction', 'q1', {
      ...answer,
      correct: true,
    });
    expect(store.reviewItems(store.readProgress())).toEqual([]);
    expect(store.answerStats(store.readProgress())).toEqual({
      answered: 1,
      correct: 1,
    });
  });

  it('ignores a saved answer from an older revision of the question', async () => {
    const store = await load(fakeStorage());
    store.initProgress();
    store.recordAnswer('html/overview', 'q1', {
      correct: true,
      answer: ['0'],
      sourceHash: 'old',
    });
    expect(
      store.passedIds(store.readProgress(), 'html/overview', { q1: 'new' })
        .size,
    ).toBe(0);
    expect(
      store
        .passedIds(store.readProgress(), 'html/overview', { q1: 'old' })
        .has('q1'),
    ).toBe(true);
  });

  it('keeps working when storage is blocked, full or damaged', async () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    const store = await load(broken);
    store.initProgress();
    expect(store.readProgress()).toEqual(empty());
    expect(() =>
      store.recordAnswer('css/welcome', 'q1', { correct: true, answer: ['a'] }),
    ).not.toThrow();
    expect(
      store.passedIds(store.progressSnapshot(), 'css/welcome').has('q1'),
    ).toBe(true);

    const damaged = await load(
      fakeStorage({ 'learnlab.progress.v1': '{not json' }),
    );
    damaged.initProgress();
    expect(damaged.readProgress()).toEqual(empty());

    const server = await load();
    expect(server.readProgress()).toEqual(empty());
    expect(() =>
      server.recordAnswer('css/welcome', 'q1', {
        correct: true,
        answer: ['a'],
      }),
    ).not.toThrow();
  });

  it('drops progress entries that do not look like progress', async () => {
    const store = await load();
    const normalized = store.normalizeState({
      lessons: {
        'css/welcome': {
          answers: {
            ok: { correct: false, answer: ['2'], prompt: 'سؤال', failures: 3 },
            junk: { correct: 'yes' },
            worse: null,
          },
          completedAt: 'yesterday',
          sectionId: 7,
          offset: -50,
        },
        broken: 'nope',
      },
    });
    expect(Object.keys(normalized.lessons)).toEqual(['css/welcome']);
    expect(Object.keys(normalized.lessons['css/welcome'].answers)).toEqual([
      'ok',
    ]);
    expect(normalized.lessons['css/welcome'].completedAt).toBeNull();
    expect(normalized.lessons['css/welcome'].sectionId).toBeNull();
    expect(normalized.lessons['css/welcome'].offset).toBe(0);
    expect(store.normalizeState(null)).toEqual(empty());
    expect(store.normalizeState({ lessons: 'x' })).toEqual(empty());
  });

  it('remembers completion and reading position per lesson', async () => {
    const storage = fakeStorage();
    const store = await load(storage);
    store.initProgress();
    store.markCompleted('css/box-model');
    store.savePosition('css/box-model', 'the-box-model', 420);
    store.markCompleted('css/selectors');

    const state = store.readProgress();
    expect([...store.completedLessonIds(state)]).toEqual([
      'css/box-model',
      'css/selectors',
    ]);
    expect(state.lessons['css/box-model'].sectionId).toBe('the-box-model');
    expect(state.lessons['css/box-model'].offset).toBe(420);
    expect(state.lessons['css/selectors'].sectionId).toBeNull();
  });
});
