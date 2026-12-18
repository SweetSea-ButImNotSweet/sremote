import { ref, watch, onMounted } from 'vue';

let shikiCodeToHtml = null;

/**
 * Client-only Shiki syntax highlighter for HTML and JS code snippets.
 * Falls back cleanly to plain <pre><code> during SSR or if Shiki fails.
 */
export function useShikiHighlight(htmlSnippet, jsSnippet, isDark) {
  const highlightedHtml = ref('');
  const highlightedJs = ref('');
  let highlightToken = 0;

  async function update() {
    if (typeof window === 'undefined') return;
    const token = ++highlightToken;
    const htmlCode = htmlSnippet.value;
    const jsCode = jsSnippet.value;
    const theme = isDark.value ? 'github-dark' : 'github-light';
    try {
      if (!shikiCodeToHtml) {
        const shikiMod = await import('shiki');
        shikiCodeToHtml = shikiMod.codeToHtml;
      }
      const [htmlOut, jsOut] = await Promise.all([
        htmlCode ? shikiCodeToHtml(htmlCode, { lang: 'html', theme }) : Promise.resolve(''),
        jsCode ? shikiCodeToHtml(jsCode, { lang: 'javascript', theme }) : Promise.resolve(''),
      ]);
      if (token !== highlightToken) return;
      highlightedHtml.value = htmlOut;
      highlightedJs.value = jsOut;
    } catch (err) {
      console.warn('[RecipesPlayground] Shiki highlight failed:', err);
    }
  }

  watch([htmlSnippet, jsSnippet, isDark], update);
  onMounted(update);

  return { highlightedHtml, highlightedJs };
}
