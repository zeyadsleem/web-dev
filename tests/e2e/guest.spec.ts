import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Lesson, Question } from '../../src/lib/model';

const data = JSON.parse(readFileSync('data/curriculum.json', 'utf8')) as {
  lessons: Lesson[];
};

const lesson = (id: string) => {
  const found = data.lessons.find((item) => item.id === id);
  if (!found) throw new Error(`missing lesson ${id}`);
  return found;
};

const choice = ['multiple-choice', 'multiple-select', 'true-false', 'find-bug'];

function card(page: Page, question: Question) {
  return page.locator(`[id="question-${question.id}"]`);
}

// The layout marks the document on mount, so this waits for hydration before a
// click: an unhydrated click would post the form natively and skip the device.
async function open(page: Page, path: string) {
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!document.documentElement.dataset.theme);
}

async function answer(page: Page, question: Question, correct: boolean) {
  const target = card(page, question);
  if (choice.includes(question.type)) {
    const picks = correct
      ? question.answer
      : question.options
          .map((_, index) => String(index))
          .filter((index) => !question.answer.includes(index))
          .slice(0, 1);
    for (const pick of picks)
      await target.locator(`input[value="${pick}"]`).check();
  } else if (question.options.length) {
    await target
      .locator('input[name="answer"]')
      .fill(correct ? question.answer.join(',') : '0');
  } else {
    await target
      .locator('textarea')
      .fill(
        correct
          ? question.validator
            ? '<H1 class="ok"><span>Hello, web.</span></H1>'
            : question.answer[0]
          : 'إجابة غير صحيحة',
      );
  }
  await target.getByRole('button', { name: 'تحقق من الإجابة' }).click();
  return target;
}

test('answers a quiz, sees the score, and keeps it after a reload with no account', async ({
  page,
}) => {
  const target = lesson('css/box-model');
  await open(page, '/lessons/css/box-model');
  await expect(page.locator('header a[href="/auth/github"]')).toHaveCount(0);
  await expect(page.locator('.question a[href="/auth/github"]')).toHaveCount(0);
  await expect(page.locator('.completion a[href="/auth/github"]')).toHaveCount(
    0,
  );
  await expect(
    page.locator('.question').first().getByRole('button', {
      name: 'تحقق من الإجابة',
    }),
  ).toBeVisible();

  const wrong = await answer(page, target.questions[0], false);
  await expect(wrong.getByRole('status')).toContainText('الإجابة غير صحيحة');

  for (const question of target.questions) {
    const answered = await answer(page, question, true);
    await expect(answered.getByRole('status')).toContainText('إجابة صحيحة');
  }

  await expect(page.locator('.completion')).toContainText(
    `${target.questions.length} من ${target.questions.length} سؤالًا`,
  );
  await page.getByRole('button', { name: 'أكمل الدرس واحفظ التقدم ✓' }).click();
  await expect(
    page.getByRole('heading', { name: 'أكملت الدرس. أحسنت!' }),
  ).toBeVisible();

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(
    page.getByRole('heading', { name: 'أكملت الدرس. أحسنت!' }),
  ).toBeVisible();
  const remembered = card(page, target.questions[0]);
  await expect(remembered.getByRole('status')).toContainText('إجابة صحيحة');
  await expect(remembered.locator('input:checked')).toHaveCount(1);

  await open(page, '/courses/css');
  await expect(page.locator('.course-summary')).toContainText('1 مكتمل');
  await open(page, '/');
  await expect(page.locator('.progress-seal')).toContainText('اكتملت 1 من');
});

test('covers every question type across courses without a session', async ({
  page,
}) => {
  for (const id of ['html/overview', 'javascript/introduction']) {
    const target = lesson(id);
    await open(page, `/lessons/${id}`);
    for (const question of target.questions) {
      const answered = await answer(page, question, true);
      await expect(answered.getByRole('status')).toContainText('إجابة صحيحة');
    }
    await expect(page.locator('.completion')).toContainText(
      `${target.questions.length} من ${target.questions.length} سؤالًا`,
    );
  }
});

test('lists guest mistakes for review until they are answered correctly', async ({
  page,
}) => {
  const target = lesson('javascript/introduction');
  const question = target.questions[0];
  await open(page, '/lessons/javascript/introduction');
  const wrong = await answer(page, question, false);
  await expect(wrong.getByRole('status')).toContainText('الإجابة غير صحيحة');

  await open(page, '/review');
  await expect(
    page.getByRole('heading', { name: question.prompt, exact: true }),
  ).toBeVisible();

  await open(page, '/lessons/javascript/introduction');
  const right = await answer(page, question, true);
  await expect(right.getByRole('status')).toContainText('إجابة صحيحة');

  await open(page, '/review');
  await expect(
    page.getByRole('heading', { name: 'لا توجد أسئلة للمراجعة حاليًا.' }),
  ).toBeVisible();
});

test('submits the course assessment and shows the score with no account', async ({
  page,
}) => {
  await open(page, '/courses/html/assessment');
  await expect(page.locator('form a[href="/auth/github"]')).toHaveCount(0);
  const fields = page.locator('textarea');
  for (let index = 0; index < (await fields.count()); index += 1)
    await fields.nth(index).fill('إجابة');
  await page.getByRole('button', { name: 'سلّم اختبار الكورس' }).click();
  await expect(page.getByRole('status').first()).toContainText('نتيجتك');

  await open(page, '/review');
  await expect(page.locator('.review-row').first()).toBeVisible();
});
