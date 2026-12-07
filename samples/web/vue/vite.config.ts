// Vite config of the Vue sample: npm run dev:vue at the repository root (after npm run build) → http://localhost:5182
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [
    vue({
      // Compile-time option for the SFC templates. Without it, v-model on <smooth-editor> compiles as a component
      // v-model (a modelValue prop) and silently does nothing.
      template: { compilerOptions: { isCustomElement: (tag) => tag === 'smooth-editor' } },
    }),
  ],
  // The sample images of the vanilla samples, served at / (the mock upload returns /cup.svg, …).
  publicDir: '../vanilla/images',
  // The editor with Tiptap and ProseMirror is about 600 KB minified (190 KB gzipped); the sample does not split it.
  build: { chunkSizeWarningLimit: 1024 },
  server: { host: '127.0.0.1', port: 5182, strictPort: true },
  preview: { host: '127.0.0.1', port: 5182, strictPort: true },
});
