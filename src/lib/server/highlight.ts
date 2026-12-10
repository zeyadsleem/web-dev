import { createHighlighterCore } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import githubLight from '@shikijs/themes/github-light';
import githubDark from '@shikijs/themes/github-dark';
import html from '@shikijs/langs/html';
import css from '@shikijs/langs/css';
import javascript from '@shikijs/langs/javascript';
import typescript from '@shikijs/langs/typescript';
import json from '@shikijs/langs/json';
import markdown from '@shikijs/langs/markdown';
import bash from '@shikijs/langs/bash';
import python from '@shikijs/langs/python';
import php from '@shikijs/langs/php';
import xml from '@shikijs/langs/xml';
import java from '@shikijs/langs/java';

// Workers forbid runtime WebAssembly compilation, so the default shiki bundle
// (Oniguruma WASM) throws on every lesson that has a code block. Use the pure
// JS regex engine with statically imported grammars instead.
const highlighter = createHighlighterCore({
  themes: [githubLight, githubDark],
  langs: [
    html,
    css,
    javascript,
    typescript,
    json,
    markdown,
    bash,
    python,
    php,
    xml,
    java,
  ],
  engine: createJavaScriptRegexEngine(),
});

const escapeHtml = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const plain = (code: string) =>
  `<pre class="shiki" tabindex="0"><code>${escapeHtml(code)}</code></pre>`;

const cache = new Map<string, Promise<string>>();

const languages: Record<string, string> = {
  HTML: 'html',
  CSS: 'css',
  'CSS+Lasso': 'text',
  JavaScript: 'javascript',
  TypeScript: 'typescript',
  JSON: 'json',
  Markdown: 'markdown',
  Bash: 'bash',
  'Bash Session': 'bash',
  Python: 'python',
  PHP: 'php',
  XML: 'xml',
  Java: 'java',
  GDScript: 'text',
  GAS: 'text',
  Carbon: 'text',
  verilog: 'text',
  'Transact-SQL': 'text',
  'Text only': 'text',
  none: 'text',
};

export function highlightCode(
  code: string,
  language?: string,
): Promise<string> {
  const lang = languages[language || ''] || 'text';
  const key = lang + '\u0000' + code;
  let run = cache.get(key);
  if (!run) {
    run = (async () => {
      if (lang === 'text') return plain(code);
      try {
        return (await highlighter).codeToHtml(code, {
          lang,
          themes: { light: 'github-light', dark: 'github-dark' },
          defaultColor: 'light',
        });
      } catch {
        return plain(code);
      }
    })();
    cache.set(key, run);
  }
  return run;
}
