<script setup lang="ts">
// Template type cases for @hnanh90/smooth-editor/vue, checked by test/typecheck.test.js (vue-tsc, strictTemplates).
// Not part of the app. Each @vue-expect-error must report an error, or vue-tsc fails.
import { ref } from 'vue';
import type { SmoothEditorChangeEvent } from '@hnanh90/smooth-editor';

const html = ref('<p>x</p>');
const count = ref(0);
const theme = { accent: '#8a4b20' };
const upload = async (file: File, { signal }: { signal: AbortSignal }) => (signal.aborted ? null : `/${file.name}`);

function onChange(e: SmoothEditorChangeEvent) {
  const text: string = e.detail.html;
  return text;
}
function onInputEvent(e: InputEvent) {
  return e.data;
}
</script>

<template>
  <smooth-editor
    v-model="html"
    name="body"
    output-mode="inline"
    blocks="badge table"
    locale="vi"
    placeholder="Write"
    min-height="320"
    change-delay="0"
    :readonly="true"
    :disabled="false"
    .theme="theme"
    .uploadImage="upload"
    .requireAltText="false"
    .maxUploadBytes="1024"
    @input="(e) => e.detail.html.length"
    @change="onChange"
  />
  <smooth-editor :blocks="['badge', 'table']" :min-height="320" :change-delay="100" :labels="{ bold: 'B' }" />
  <!-- @vue-expect-error v-model is a string -->
  <smooth-editor v-model="count" />
  <!-- @vue-expect-error output-mode is 'classes' or 'inline' -->
  <smooth-editor output-mode="fancy" />
  <!-- @vue-expect-error unknown block name -->
  <smooth-editor :blocks="['nope']" />
  <!-- @vue-expect-error the theme is an object -->
  <smooth-editor .theme="'red'" />
  <!-- @vue-expect-error labels are strings -->
  <smooth-editor :labels="{ bold: 1 }" />
  <!-- @vue-expect-error @input gets the element's CustomEvent, not a native InputEvent -->
  <smooth-editor @input="onInputEvent" />
</template>
