// The escape hatch's CoreEditor.vue, compiled by the sample's own Vite config (Vite's SSR module loader, no port) and
// rendered with vue/server-renderer: the markup Vue renders around createEditor (which starts in onMounted, so not
// here). With an adopted toolbar the editor renders no frame, so the component sets the theme variables itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';

const dist = new URL('../../../../packages/core/dist/', import.meta.url);
const skip = existsSync(fileURLToPath(new URL('index.js', dist))) ? false : 'packages/core/dist is missing: run `npm run build` first';

/** Renders CoreEditor.vue with `props` (over defaults) to an HTML string. */
async function render(props) {
  const { createServer } = await import('vite');
  const server = await createServer({
    configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    logLevel: 'warn',
  });
  try {
    const { default: CoreEditor } = await server.ssrLoadModule('/src/escape-hatch/CoreEditor.vue');
    const defaults = { modelValue: '<p>x</p>', name: 'notes', locale: 'en', outputMode: 'classes', readOnly: false, theme: null, upload: null };
    return await renderToString(createSSRApp({ render: () => h(CoreEditor, { ...defaults, ...props }) }));
  } finally {
    await server.close();
  }
}

test('CoreEditor: the theme variables on its frame, labels from the locale, the model in the hidden input', { skip }, async () => {
  const { locales } = await import('@hnanh90/smooth-editor');
  const themed = await render({ theme: { accent: '#e11d48', radius: '9px' }, locale: 'vi' });
  assert.match(themed, /<div class="se-editor" style="--se-accent:#e11d48;--se-radius:9px;">/);
  assert.ok(themed.includes(`data-se-cmd="bold" data-se-active="bold" title="${locales.vi.bold}"`), 'Vietnamese titles');
  assert.ok(themed.includes('<input type="hidden" name="notes" value="&lt;p&gt;x&lt;/p&gt;">'));
  const plain = await render({});
  assert.match(plain, /<div class="se-editor"( style="")?>/, 'no theme: no variables');
  assert.doesNotMatch(plain, /--se-/);
});
