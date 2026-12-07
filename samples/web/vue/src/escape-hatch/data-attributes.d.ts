// vue-tsc with strictTemplates rejects attributes that Vue's DOM types do not list, data-* included. The adopt-mode
// toolbar in CoreEditor.vue is built from data-se-* attributes, so this sample allows data-* on every element.
export {};

declare module 'vue' {
  interface HTMLAttributes {
    [key: `data-${string}`]: unknown;
  }
}
