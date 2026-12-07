<script setup lang="ts">
// The main path: <smooth-editor> (registered in main.ts) with v-model. The page text is English, as in the vanilla
// samples; every editor UI text comes from the core locales.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import ElementTab from './ElementTab.vue';
import CoreEditor from './escape-hatch/CoreEditor.vue';
import { mockUpload, type UploadMode } from './upload';

type Lang = 'en' | 'vi';
type Mode = 'classes' | 'inline';

const PLACEHOLDER: Record<Lang, string> = { en: 'Start writing…', vi: 'Bắt đầu viết…' };

// The same partial theme as the vanilla samples.
const THEMES = {
  default: null,
  coffee: {
    text: '#2b1d14',
    muted: '#6b5a4e',
    border: '#e4d8cb',
    accent: '#8a4b20',
    radius: '6px',
    font: "Georgia, 'Times New Roman', serif",
    variants: {
      info: { bg: '#f1e9df', fg: '#5a3a1e', border: '#e0cfbb' },
      success: { bg: '#e7efe1', fg: '#2c4a34', border: '#c8d9bd' },
    },
  },
};

const lang = ref<Lang>('en');
const mode = ref<Mode>('classes');
const themeName = ref<keyof typeof THEMES>('default');
const uploadMode = ref<UploadMode>('mock');
const readOnly = ref(false);

const theme = computed(() => THEMES[themeName.value]);
const upload = computed(() => mockUpload(uploadMode.value));

// --- The form editor ---

const html = ref('<h2>A note</h2><p>Edit me: the model below follows after the change delay (300 ms).</p>');
const posted = ref('Press Submit.');
const saved = ref('');
const events = ref<string[]>([]);

function note(text: string) {
  events.value = [`${new Date().toLocaleTimeString()} ${text}`, ...events.value].slice(0, 20);
}

// @change fires on blur after an edit: a good place for a "save draft". Do not use v-model.lazy (or :value with
// @change): an unrelated re-render while the user types puts the old value back (see the README).
function saveDraft(e: CustomEvent<{ html: string }>) {
  saved.value = `Draft saved at ${new Date().toLocaleTimeString()} (${e.detail.html.length} characters)`;
  note(`change, detail.html ${e.detail.html.length} characters`);
}

function onSubmit(e: Event) {
  // The sample has no server: show what the browser would post. <smooth-editor> is form-associated (name="body").
  const lines = [...new FormData(e.target as HTMLFormElement)].map(
    ([name, value]) => `${name} = ${value === '' ? '(empty)' : String(value)}`,
  );
  posted.value = lines.join('\n\n') || '(nothing)';
}

// A clock that re-renders this component every second, so v-model sets el.value = model while you type. The
// element ignores the echo of its own last value: the cursor stays and no keystroke is lost.
const now = shallowRef(new Date());
let clock = 0;
onMounted(() => {
  clock = window.setInterval(() => (now.value = new Date()), 1000);
});
onBeforeUnmount(() => window.clearInterval(clock));

// --- KeepAlive ---

const tab = ref<'editor' | 'other'>('editor');
const tabHtml = ref('<p>Type here, then switch tabs: the content stays (undo does not, see the README).</p>');

// --- The escape hatch: createEditor() in a Vue component ---

const showCore = ref(true);
const coreHtml = ref('<p>A Vue toolbar and a Vue Link dialog over <strong>createEditor()</strong>. Select a word and press Link.</p>');
</script>

<template>
  <main class="page">
    <h1>SmoothEditor, Vue</h1>
    <p class="intro">
      <code>&lt;smooth-editor&gt;</code> with <code>v-model</code>. The clock re-renders the page every second:
      typing is never interrupted. The time is {{ now.toLocaleTimeString() }}.
    </p>

    <div class="controls">
      <label>
        Language
        <select v-model="lang">
          <option value="en">English</option>
          <option value="vi">Tiếng Việt</option>
        </select>
      </label>
      <label>
        Output
        <select v-model="mode">
          <option value="classes">Classes</option>
          <option value="inline">Inline styles</option>
        </select>
      </label>
      <label>
        Theme
        <select v-model="themeName">
          <option value="default">Default</option>
          <option value="coffee">Coffee</option>
        </select>
      </label>
      <label>
        Upload
        <select v-model="uploadMode">
          <option value="off">Off</option>
          <option value="mock">Mock</option>
          <option value="fail">Mock that fails</option>
        </select>
      </label>
      <label><input v-model="readOnly" type="checkbox"> Read-only</label>
    </div>

    <h2 class="label">&lt;smooth-editor&gt; in a form</h2>
    <form class="card" @submit.prevent="onSubmit">
      <label class="field">Title <input name="title" value="A short note"></label>
      <label class="field" for="body">Body</label>
      <!-- Objects and functions are properties: .theme and .uploadImage (camelCase; a .prop key is not camelized). -->
      <smooth-editor
        id="body"
        v-model="html"
        name="body"
        min-height="240px"
        :locale="lang"
        :output-mode="mode"
        :readonly="readOnly"
        :placeholder="PLACEHOLDER[lang]"
        .theme="theme"
        .uploadImage="upload"
        @input="note(`input, detail.html ${$event.detail.html.length} characters`)"
        @change="saveDraft"
      />
      <div class="actions">
        <button type="submit">Submit</button>
        <span class="status" role="status">{{ saved }}</span>
      </div>
    </form>

    <h2 class="label">The model (v-model)</h2>
    <pre class="output">{{ html }}</pre>

    <h2 class="label">Posted (what the browser would send)</h2>
    <pre class="output">{{ posted }}</pre>

    <h2 class="label">Events</h2>
    <ol class="log">
      <li v-for="(line, i) in events" :key="i">{{ line }}</li>
    </ol>

    <h2 class="label">&lt;KeepAlive&gt;</h2>
    <p class="intro">
      Switching tabs detaches the editor: it is torn down and rebuilt with the same content, but without its undo
      history. A pending edit reaches the model first.
    </p>
    <div class="tabs" role="tablist">
      <button type="button" role="tab" :aria-selected="tab === 'editor'" @click="tab = 'editor'">Editor</button>
      <button type="button" role="tab" :aria-selected="tab === 'other'" @click="tab = 'other'">Other tab</button>
    </div>
    <div class="card">
      <KeepAlive>
        <ElementTab
          v-if="tab === 'editor'"
          v-model="tabHtml"
          :locale="lang"
          :output-mode="mode"
          :read-only="readOnly"
          :theme="theme"
          :upload="upload"
        />
        <p v-else>Nothing here. Switch back to the editor.</p>
      </KeepAlive>
    </div>
    <pre class="output">{{ tabHtml }}</pre>

    <h2 class="label">createEditor() in a Vue component</h2>
    <p class="intro">
      The escape hatch for a custom UI: a toolbar rendered by Vue (adopt mode) and a Link dialog rendered by Vue; the
      other dialogs are the built-in ones. Hide keeps the editor in &lt;KeepAlive&gt;, with its undo history. See
      <code>src/escape-hatch</code>.
    </p>
    <div class="actions">
      <button type="button" @click="showCore = !showCore">{{ showCore ? 'Hide' : 'Show' }}</button>
    </div>
    <div class="card">
      <KeepAlive>
        <CoreEditor
          v-if="showCore"
          v-model="coreHtml"
          name="notes"
          :locale="lang"
          :output-mode="mode"
          :read-only="readOnly"
          :theme="theme"
          :upload="upload"
        />
        <p v-else>Hidden. The editor is kept alive.</p>
      </KeepAlive>
    </div>
    <pre class="output">{{ coreHtml }}</pre>
  </main>
</template>

<style>
body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #1f2328; background: #f6f8fa; }
.page { max-width: 960px; margin: 0 auto; padding: 24px 16px 48px; }
.page h1 { margin: 0 0 8px; font-size: 24px; }
.intro { margin: 0 0 16px; font-size: 14px; color: #59636e; }
.controls { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 16px; font-size: 14px; }
.controls label { display: inline-flex; gap: 6px; align-items: center; }
.controls select, .actions button, .tabs button { height: 32px; font: inherit; }
.card { margin: 0; padding: 16px; border: 1px solid #d0d7de; border-radius: 8px; background: #fff; }
.field { display: block; margin: 0 0 12px; font-size: 14px; font-weight: 600; }
.field input { display: block; width: 100%; box-sizing: border-box; height: 32px; margin-top: 4px; font: inherit; font-weight: normal; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 12px; }
.status { font-size: 14px; color: #59636e; }
.label { margin: 24px 0 8px; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: #59636e; }
.output { margin: 8px 0 0; padding: 12px; max-height: 240px; overflow: auto; background: #fff; border: 1px solid #d0d7de; border-radius: 8px;
          font: 12px/1.5 ui-monospace, SFMono-Regular, Consolas, monospace; white-space: pre-wrap; word-break: break-all; }
.log { margin: 0; padding: 12px 12px 12px 36px; max-height: 200px; overflow: auto; background: #fff; border: 1px solid #d0d7de;
       border-radius: 8px; font: 12px/1.5 ui-monospace, SFMono-Regular, Consolas, monospace; }
.tabs { display: flex; gap: 4px; margin-bottom: 8px; }
.tabs [aria-selected="true"] { font-weight: 600; }
</style>
