<script setup lang="ts">
// createEditor() in a Vue component (the escape hatch; see useSmoothEditor.ts for what the app takes on):
// - a toolbar rendered by Vue in adopt mode: static buttons with data-se-* attributes, titles from the core locales;
// - the Link dialog rendered by Vue (VueLinkDialog.vue) through onOpenDialog; every other dialog is the built-in one;
// - the built-in dialogs mount in an element of this component, so under <KeepAlive> an open one is kept with it;
// - the theme's CSS variables on the frame: with an adopted toolbar the editor renders no frame and sets none.
import { computed, onDeactivated, ref, shallowRef } from 'vue';
import { locales, themeToCssVariables, type DialogContext, type OnOpenDialog, type OutputMode, type PartialTheme, type UploadImage } from '@hnanh90/smooth-editor';
import { useSmoothEditor } from './useSmoothEditor';
import VueLinkDialog from './VueLinkDialog.vue';

const props = defineProps<{
  name: string;
  locale: 'en' | 'vi';
  outputMode: OutputMode;
  readOnly: boolean;
  theme: PartialTheme | null;
  upload: UploadImage | null;
}>();
const html = defineModel<string>({ required: true });

const root = ref<HTMLElement | null>(null);
const toolbar = ref<HTMLElement | null>(null);
const dialogs = ref<HTMLElement | null>(null);
const labels = computed(() => locales[props.locale]);

let opened = 0;
const link = shallowRef<{ id: number; href: string; ctx: DialogContext<'link'> } | null>(null);

// Fixed at create, like the toolbar: return true for the dialogs this component renders.
const onOpenDialog: OnOpenDialog = (type, attrs, ctx) => {
  if (type !== 'link') return false;
  link.value = { id: ++opened, href: attrs.href, ctx };
  return true;
};

const { editor } = useSmoothEditor({
  root,
  model: html,
  toolbar,
  onOpenDialog,
  options: () => ({
    labels: props.locale,
    outputMode: props.outputMode,
    readOnly: props.readOnly,
    theme: props.theme,
    uploadImage: props.upload,
    dialogContainer: dialogs.value,
  }),
});

function closeLink(restoreFocus: boolean) {
  link.value = null;
  if (restoreFocus) editor.value?.focus();
}

// The Vue dialog is teleported to <body>, so it would stay on screen while <KeepAlive> hides this component.
onDeactivated(() => link.value?.ctx.cancel());
</script>

<template>
  <div class="core-editor">
    <div class="se-editor" :style="themeToCssVariables(theme)">
      <!--
        Adopt mode: the editor wires clicks on [data-se-cmd] / [data-se-dialog] and keeps is-active, aria-pressed
        ([data-se-active]) and hidden ([data-se-when]) up to date. Do not bind class, aria-pressed or hidden on these
        buttons, or a re-render would undo that. Titles may be bound.
      -->
      <div v-show="!readOnly" ref="toolbar" class="se-toolbar" role="toolbar" :aria-label="labels.toolbar">
        <div class="se-toolbar__group">
          <button type="button" data-se-cmd="undo" :title="labels.undo">{{ labels.undo }}</button>
          <button type="button" data-se-cmd="redo" :title="labels.redo">{{ labels.redo }}</button>
        </div>
        <div class="se-toolbar__group">
          <button type="button" data-se-cmd="heading" data-se-arg="2" data-se-active="h2" :title="labels.heading2">H2</button>
          <button type="button" data-se-cmd="heading" data-se-arg="3" data-se-active="h3" :title="labels.heading3">H3</button>
          <button type="button" data-se-cmd="bold" data-se-active="bold" :title="labels.bold" :aria-label="labels.bold"><b>B</b></button>
          <button type="button" data-se-cmd="italic" data-se-active="italic" :title="labels.italic" :aria-label="labels.italic"><i>I</i></button>
          <button type="button" data-se-dialog="link" data-se-active="link" :title="labels.link">{{ labels.link }}</button>
          <button type="button" data-se-cmd="unlink" data-se-when="link" :title="labels.unlink">{{ labels.unlink }}</button>
        </div>
        <div class="se-toolbar__group">
          <button type="button" data-se-cmd="bulletList" data-se-active="bulletList" :title="labels.bulletList">•</button>
          <button type="button" data-se-cmd="orderedList" data-se-active="orderedList" :title="labels.orderedList">1.</button>
          <button type="button" data-se-dialog="badge" data-se-active="badge" :title="labels.badge">{{ labels.badge }}</button>
          <button type="button" data-se-dialog="table" data-se-active="table" :title="labels.table">{{ labels.table }}</button>
          <button type="button" data-se-dialog="imageGrid" data-se-active="imageGrid" :title="labels.imageGrid">
            {{ labels.imageGrid }}
          </button>
        </div>
      </div>
      <!-- The editing surface: createEditor mounts it here; Vue renders no children into this element. -->
      <div ref="root" class="se-editor__host" />
    </div>
    <!-- createEditor is not form-associated: in a form, a hidden input posts the model (as of the last debounced
         change; the editor flushes on blur). -->
    <input type="hidden" :name="name" :value="html">
    <!-- The built-in dialogs (badge, table, images) mount here. In a form, mount them outside it instead (the badge
         dialog has named radio buttons). -->
    <div ref="dialogs" />
    <VueLinkDialog v-if="link" :key="link.id" :href="link.href" :ctx="link.ctx" :labels="labels" @close="closeLink" />
  </div>
</template>
