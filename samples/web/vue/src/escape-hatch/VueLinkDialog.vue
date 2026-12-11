<script setup lang="ts">
// A Link dialog rendered by Vue, shown through createEditor's onOpenDialog (see CoreEditor.vue). It reuses the
// built-in dialog classes of smooth-editor.css and the core's labels (no new texts), and validates with safeLinkUrl,
// as the built-in dialog does. The editor may close the dialog on its own (setHtml, read-only, another dialog,
// destroy): ctx.signal aborts, and the dialog closes with it.
import { onBeforeUnmount, onMounted, ref, useId } from 'vue';
import { safeLinkUrl, type DialogContext, type SmoothEditorLabels } from '@hnanh90/smooth-editor';

const props = defineProps<{
  /** The link's current href ('' when inserting). */
  href: string;
  ctx: DialogContext<'link'>;
  labels: Readonly<SmoothEditorLabels>;
}>();
/** Closed; restoreFocus is true for Cancel and Esc (the editor does not refocus after a host dialog). */
const emit = defineEmits<{ close: [restoreFocus: boolean] }>();

const id = useId();
const url = ref(props.href);
const invalid = ref(false);
const isEdit = props.href.trim() !== '';
const input = ref<HTMLInputElement | null>(null);
let restoreFocus = false;

const onAbort = () => emit('close', restoreFocus);
onMounted(() => {
  // The context can close before this mounts (the editor was cleared or destroyed in the same tick): close at once.
  if (props.ctx.signal.aborted) {
    onAbort();
    return;
  }
  props.ctx.signal.addEventListener('abort', onAbort);
  input.value?.focus();
});
onBeforeUnmount(() => props.ctx.signal.removeEventListener('abort', onAbort));

function save() {
  const value = url.value.trim();
  // Empty removes the link (the hint says so); anything else must pass safeLinkUrl().
  if (value && !safeLinkUrl(value)) {
    invalid.value = true;
    input.value?.focus();
    return;
  }
  props.ctx.apply({ href: value }); // focuses the editor
}

function cancel() {
  restoreFocus = true;
  props.ctx.cancel();
}
</script>

<template>
  <Teleport to="body">
    <div class="se-dialog-backdrop" @mousedown.self.prevent @click.self="cancel">
      <form
        class="se-dialog"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="`${id}-title`"
        novalidate
        @keydown.esc.prevent="cancel"
        @submit.prevent="save"
      >
        <div class="se-dialog__head">
          <h2 :id="`${id}-title`" class="se-dialog__title">{{ labels.link }}</h2>
        </div>
        <div class="se-dialog__body">
          <label class="se-field">
            <span>{{ labels.linkUrl }}</span>
            <input ref="input" v-model="url" type="url" placeholder="https://" :aria-invalid="invalid" @input="invalid = false">
            <small>{{ labels.linkHint }}</small>
          </label>
          <p v-if="invalid" class="se-error" role="alert">{{ labels.errorLinkUrl }}</p>
        </div>
        <div class="se-dialog__foot">
          <button v-if="isEdit" type="button" class="se-btn se-btn--danger" @click="ctx.apply({ href: '' })">
            {{ labels.remove }}
          </button>
          <span class="se-spacer" />
          <button type="button" class="se-btn" @click="cancel">{{ labels.cancel }}</button>
          <button type="submit" class="se-btn se-btn--primary">{{ isEdit ? labels.save : labels.insert }}</button>
        </div>
      </form>
    </div>
  </Teleport>
</template>
