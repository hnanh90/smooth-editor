<script setup lang="ts">
// A tab of the <KeepAlive> pair in App.vue: a component that owns a <smooth-editor> bound with v-model.
import type { PartialTheme, UploadImage } from '@hnanh90/smooth-editor';

defineProps<{
  locale: 'en' | 'vi';
  outputMode: 'classes' | 'inline';
  readOnly: boolean;
  theme: PartialTheme | null;
  upload: UploadImage | null;
}>();
const html = defineModel<string>({ required: true });
</script>

<template>
  <smooth-editor
    v-model="html"
    min-height="160px"
    :locale="locale"
    :output-mode="outputMode"
    :readonly="readOnly"
    .theme="theme"
    .uploadImage="upload"
  />
</template>
