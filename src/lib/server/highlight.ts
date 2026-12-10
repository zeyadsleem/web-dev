import { createHighlighterCore } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import githubLight from 'shiki/dist/themes/github-light.mjs';
import githubDark from 'shiki/dist/themes/github-dark.mjs';
import html from 'shiki/dist/langs/html.mjs';
import css from 'shiki/dist/langs/css.mjs';
import javascript from 'shiki/dist/langs/javascript.mjs';
import typescript from 'shiki/dist/langs/typescript.mjs';
import json from 'shiki/dist/langs/json.mjs';
import markdown from 'shiki/dist/langs/markdown.mjs';
import bash from 'shiki/dist/langs/bash.mjs';
import python from 'shiki/dist/langs/python.mjs';
import php from 'shiki/dist/langs/php.mjs';
import xml from 'shiki/dist/langs/xml.mjs';
import java from 'shiki/dist/langs/java.mjs';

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
