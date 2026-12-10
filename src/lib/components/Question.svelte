<script lang="ts">
  import { enhance } from '$app/forms';
  import type { Question } from '$lib/model';
  import { recordAnswer, type StoredAnswer } from '$lib/local-progress';
  let {
    question,
    lessonId,
    lessonTitle = '',
    signedIn = false,
    result,
    passed = false,
    stored,
  }: {
    question: Omit<Question, 'answer' | 'explanation'>;
    lessonId: string;
    lessonTitle?: string;
    signedIn?: boolean;
    result?: {
      questionId?: string;
      correct?: boolean;
      explanation?: string;
      message?: string;
    } | null;
    passed?: boolean;
    stored?: StoredAnswer;
  } = $props();
  let hint = $state(false);
  let busy = $state(false);
  // What the reader picked lives in state, never in a one-way attribute, so a
  // re-render after an answer cannot wipe their choice.
  let single = $state('');
  let picks = $state<string[]>([]);
  let typed = $state('');
  let applied = $state(false);
  const choice = $derived(
    ['multiple-choice', 'multiple-select', 'true-false', 'find-bug'].includes(
      question.type,
    ),
  );
  // A saved answer only counts while it belongs to this revision of the question.
  const saved = $derived(
    stored && (!stored.sourceHash || stored.sourceHash === question.sourceHash)
      ? stored
      : null,
  );
  $effect(() => {
    if (applied || !saved) return;
    applied = true;
    if (question.type === 'multiple-select') picks = [...saved.answer];
    else single = saved.answer[0] ?? '';
    typed = saved.answer[0] ?? '';
  });
  const fresh = $derived(result?.questionId === question.id ? result : null);
  const feedback = $derived(
    fresh
      ? {
          correct: !!fresh.correct,
          message: fresh.message || '',
          explanation: fresh.explanation || '',
        }
      : saved
        ? {
            correct: saved.correct,
            message: saved.correct
              ? 'إجابة صحيحة. إجابتك محفوظة على هذا الجهاز.'
              : 'الإجابة غير صحيحة. أُضيف السؤال إلى قائمة المراجعة.',
            explanation: saved.explanation,
          }
        : null,
  );
</script>

<div class="question" id={'question-' + question.id}>
  <p class="eyebrow">
    اختبر فهمك · {question.origin === 'source' ? 'سؤال من المصدر' : 'تدريب'}
    {passed ? ' · ✓ إجابة صحيحة' : ''}
  </p>
  <h3>{question.prompt}</h3>
  <form
    method="POST"
    action="?/answer"
    use:enhance={({ formData }) => {
      busy = true;
      const submitted = formData.getAll('answer').map(String);
      return async ({ result: outcome, update }) => {
        if (outcome.type === 'success' && !signedIn) {
          const data = outcome.data as {
            questionId?: string;
            correct?: boolean;
            explanation?: string;
          };
          if (
            data.questionId === question.id &&
            typeof data.correct === 'boolean'
          )
            recordAnswer(lessonId, question.id, {
              correct: data.correct,
              answer: submitted,
              explanation: data.explanation,
              prompt: question.prompt,
              lessonTitle,
              sourceHash: question.sourceHash,
            });
        }
        await update({ reset: false });
        busy = false;
      };
    }}
  >
    <input
      type="hidden"
      name="questionId"
      value={question.id}
    />{#if choice}<fieldset>
        <legend class="sr-only"
          >{question.type === 'multiple-select'
            ? 'اختر كل الإجابات الصحيحة'
            : 'اختر إجابة واحدة'}</legend
        >{#if question.type === 'multiple-select'}<p class="muted">
            اختر كل الإجابات الصحيحة.
          </p>
          {#each question.options as option, i}<label class="answer-option"
              ><input
                type="checkbox"
                name="answer"
                value={String(i)}
                bind:group={picks}
              /><span>{option}</span></label
            >{/each}{:else}{#each question.options as option, i}<label
              class="answer-option"
              ><input
                type="radio"
                name="answer"
                value={String(i)}
                bind:group={single}
                required
              /><span>{option}</span></label
            >{/each}{/if}
      </fieldset>{:else if question.type === 'reorder' || question.type === 'match'}<p
      >
        اكتب أرقام الاختيارات {question.type === 'reorder'
          ? 'بالترتيب الصحيح'
          : 'حسب ترتيب المطابقة'}، وافصل بينها بفواصل.
      </p>
      <ol>
        {#each question.options as option}<li>{option}</li>{/each}
      </ol>
      <label>إجابتك<input name="answer" required bind:value={typed} /></label
      >{:else}<label
        >إجابتك<textarea name="answer" required bind:value={typed}
        ></textarea></label
      >{/if}
    <div class="actions">
      <button disabled={busy}
        >{busy ? 'جارٍ التحقق…' : 'تحقق من الإجابة'}</button
      ><button type="button" class="subtle" onclick={() => (hint = !hint)}
        >تلميح</button
      >
    </div>
  </form>
  {#if hint}<p class="hint">
      {question.hints.join(' ')}
    </p>{/if}{#if feedback}<div
      class:correct={feedback.correct}
      class="feedback"
      role="status"
    >
      <strong>{feedback.message}</strong>
      {#if feedback.explanation}<p>{feedback.explanation}</p>{/if}
    </div>{/if}
</div>
