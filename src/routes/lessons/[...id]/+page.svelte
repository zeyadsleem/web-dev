<script lang="ts">
  import { statusLabel, arabicSource } from '$lib/arabic';
  import { enhance } from '$app/forms';
  import { onMount } from 'svelte';
  import { get } from 'svelte/store';
  import { afterNavigate, disableScrollHandling } from '$app/navigation';
  import Blocks from '$lib/components/Blocks.svelte';
  import Question from '$lib/components/Question.svelte';
  import {
    initProgress,
    markCompleted,
    localProgress,
    savePosition,
    passedIds,
  } from '$lib/local-progress';
  let { data, form } = $props();
  let mounted = $state(false);
  let completeMessage = $state('');
  const local = $derived($localProgress.lessons[data.lesson.id]);
  const hashes = $derived(
    Object.fromEntries(
      data.lesson.questions.map((q) => [q.id, q.sourceHash] as const),
    ),
  );
  const localPassed = $derived(
    passedIds($localProgress, data.lesson.id, hashes),
  );
  const passedCount = $derived(
    data.user ? data.passed.length : localPassed.size,
  );
  const completed = $derived(
    data.progress?.status === 'completed' ||
      (!data.user && !!local?.completedAt),
  );
  onMount(() => {
    mounted = true;
    initProgress();
    if (data.user || location.hash) return;
    // A returning reader picks up where the device remembers, with no session.
    const saved = get(localProgress).lessons[data.lesson.id];
    const element = saved?.sectionId
      ? document.getElementById(saved.sectionId)
      : null;
    if (!element) return;
    disableScrollHandling();
    requestAnimationFrame(() =>
      window.scrollTo(
        0,
        element.getBoundingClientRect().top + window.scrollY + saved.offset,
      ),
    );
  });
  function completeLesson() {
    const graded = data.lesson.questions;
    if (localPassed.size < graded.length) {
      completeMessage = `أجب عن كل أسئلة الاختبار بشكل صحيح قبل إكمال الدرس (${localPassed.size}/${graded.length}).`;
      return;
    }
    markCompleted(data.lesson.id);
    completeMessage = 'اكتمل الدرس. التقدم محفوظ على هذا الجهاز.';
  }
  let playground =
    $state<typeof import('$lib/components/Playground.svelte').default>();
  const index = $derived(
    data.siblings.findIndex((l) => l.id === data.lesson.id),
  );
  const next = $derived(data.siblings[index + 1]);
  const code = $derived(
    data.lesson.sections.flatMap((s) => s.blocks).find((b) => b.type === 'code')
      ?.text,
  );
  let saveStatus = $state('');
  afterNavigate(({ type }) => {
    if (type === 'popstate') return;
    if (!location.hash && data.progress?.section_id) {
      const element = document.getElementById(data.progress.section_id);
      if (element) {
        disableScrollHandling();
        requestAnimationFrame(() =>
          window.scrollTo(
            0,
            element.getBoundingClientRect().top +
              window.scrollY +
              (data.progress?.scroll_offset || 0),
          ),
        );
      }
    }
  });
  $effect(() => {
    const lessonId = data.lesson.id,
      signedIn = !!data.user;
    let timer: ReturnType<typeof setTimeout>;
    const payload = () => {
      const sections = [
        ...document.querySelectorAll<HTMLElement>('.learning-section'),
      ];
      const section =
        sections.filter((s) => s.getBoundingClientRect().top < 150).at(-1) ||
        sections[0];
      return section
        ? JSON.stringify({
            lessonId,
            sectionId: section.id,
            offset: Math.max(0, -section.getBoundingClientRect().top),
          })
        : null;
    };
    const remember = (body: string) => {
      const position = JSON.parse(body) as {
        sectionId: string;
        offset: number;
      };
      savePosition(lessonId, position.sectionId, position.offset);
    };
    const save = async () => {
      const body = payload();
      if (!body) return;
      if (!signedIn) {
        remember(body);
        saveStatus = 'تم حفظ مكان القراءة على هذا الجهاز';
        return;
      }
      try {
        const response = await fetch('/api/position', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          keepalive: true,
          body,
        });
        saveStatus = response.ok
          ? 'تم حفظ مكان القراءة'
          : 'تعذر حفظ مكان القراءة. تحقق من الاتصال.';
      } catch {
        saveStatus = 'الاتصال مقطوع. لم يتم حفظ آخر مكان للقراءة.';
      }
    };
    const scroll = () => {
      clearTimeout(timer);
      timer = setTimeout(save, 1500);
    };
    const leave = () => {
      const body = payload();
      if (!body) return;
      if (signedIn) navigator.sendBeacon('/api/position', body);
      else remember(body);
    };
    timer = setTimeout(save, 1500);
    window.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('pagehide', leave);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('scroll', scroll);
      window.removeEventListener('pagehide', leave);
    };
  });
</script>

<svelte:head><title>{data.lesson.title} · معمل التعلّم</title></svelte:head>
<div class="lesson-layout">
  <aside class="lesson-nav">
    <a class="back" href={'/courses/' + data.lesson.course_id}
      >← نظرة عامة على الكورس</a
    >
    <p class="eyebrow">
      {data.lesson.course_id.toUpperCase()} · {index + 1} / {data.siblings
        .length}
    </p>
    <nav aria-label="دروس الكورس">
      {#each data.siblings as sibling}<a
          class:active={sibling.id === data.lesson.id}
          href={'/lessons/' + sibling.id}>{sibling.title}</a
        >{/each}
    </nav>
  </aside>
  <article class="lesson-content prose">
    <p class="eyebrow">تعلّم · جرّب · افهم</p>
    <h1>{data.lesson.title}</h1>
    <p class="lead">{data.lesson.description}</p>
    <div class="lesson-byline">
      من <a href={arabicSource(data.lesson.url)}>web.dev ↗</a
      >{#if JSON.parse(data.lesson.authors).length}
        · {JSON.parse(data.lesson.authors).join(', ')}{/if} · الإصدار {data
        .lesson.content_version}
    </div>
    {#if data.lesson.pendingQuestions}<div class="callout">
        {data.lesson.pendingQuestions} سؤالًا من المصدر يحتاج نموذج إجابتها إلى مراجعة.
        <a href={arabicSource(data.lesson.url)}
          >افتح الاختبار الأصلي على web.dev</a
        >. إكمال القراءة هنا لا يعني اجتياز اختبار المصدر.
      </div>{/if}{#if data.lesson.status !== 'published'}<div class="callout">
        حالة الصفحة الأصلية: {statusLabel(data.lesson.status)}
        . لا تُحتسب ضمن إكمال المنهج.
      </div>{/if}{#if Date.now() - Date.parse(data.lesson.imported_at) > 30 * 86400000}<div
        class="callout"
      >
        مرّ أكثر من 30 يومًا على تحديث هذا الدرس. راجع المصدر للاطلاع على آخر
        التغييرات.
      </div>{/if}
    {#each data.lesson.sections as section}<section
        id={section.id}
        class="learning-section"
      >
        <h2>{section.title}</h2>
        <Blocks
          blocks={section.blocks}
        />{#each data.lesson.questions.filter((q) => q.sectionId === section.id) as question}<Question
            {question}
            lessonId={data.lesson.id}
            lessonTitle={data.lesson.title}
            signedIn={!!data.user}
            result={form}
            stored={local?.answers[question.id]}
            passed={data.user
              ? data.passed.includes(question.id)
              : localPassed.has(question.id)}
          />{/each}{#if data.user}<form
            method="POST"
            action="?/bookmark"
            use:enhance
          >
            <input type="hidden" name="section" value={section.id} /><button
              class="bookmark">احفظ مكان القراءة هنا</button
            >
          </form>{/if}
      </section>{/each}
    {#if playground}{@const Playground = playground}<Playground
        initial={code}
      />{:else}<button
        class="subtle"
        disabled={!mounted}
        onclick={async () =>
          (playground = (await import('$lib/components/Playground.svelte'))
            .default)}>افتح ساحة تجربة الأكواد ▷</button
      >{/if}
    {#if form?.message}<p class="feedback" role="status">{form.message}</p>{/if}
    <section class="completion">
      <p class="eyebrow">تقييم الدرس</p>
      <h2>
        {completed ? 'أكملت الدرس. أحسنت!' : 'جاهز للخطوة التالية؟'}
      </h2>
      <p>
        {data.lesson.questions.length
          ? `${passedCount} من ${data.lesson.questions.length} سؤالًا تمت الإجابة عنها بشكل صحيح.`
          : 'لا يوجد اختبار معتمد لهذا الدرس. يمكنك إكماله بعد دراسة المحتوى.'}
      </p>
      {#if data.lesson.status === 'published'}{#if data.user}<form
            method="POST"
            action="?/complete"
            use:enhance
          >
            <button>أكمل الدرس واحفظ التقدم ✓</button>
          </form>{:else}<button onclick={completeLesson}
            >أكمل الدرس واحفظ التقدم ✓</button
          >{/if}{/if}{#if completeMessage}<p class="feedback" role="status">
          {completeMessage}
        </p>{/if}{#if next}<a class="back" href={'/lessons/' + next.id}
          >التالي: {next.title} →</a
        >{/if}
    </section>
    <p class="source-note">
      المحتوى مقتبس من <a href={arabicSource(data.lesson.url)}
        >{data.lesson.title} · web.dev</a
      >.
      <a href="/about">نسب المحتوى والتراخيص</a>.
    </p>
  </article>
  <aside class="lesson-toc">
    <p class="eyebrow">في هذا الدرس</p>
    <nav aria-label="أقسام الدرس">
      {#each data.lesson.sections as section}<a href={'#' + section.id}
          >{section.title}</a
        >{/each}
    </nav>
    <p class="muted" role="status">{saveStatus}</p>
    <p class="muted">
      {statusLabel(completed ? 'completed' : data.progress?.status)}
    </p>
  </aside>
</div>
