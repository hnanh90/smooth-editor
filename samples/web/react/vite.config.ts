// Vite config of the React sample: npm run dev:react at the repository root (after npm run build) → http://localhost:5183
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // The sample images of the vanilla samples, served at / (the mock upload returns /cup.svg, …).
  publicDir: '../vanilla/images',
  // The editor with Tiptap and ProseMirror is about 600 KB minified (190 KB gzipped); the sample does not split it.
  build: { chunkSizeWarningLimit: 1024 },
  server: { host: '127.0.0.1', port: 5183, strictPort: true },
  preview: { host: '127.0.0.1', port: 5183, strictPort: true },
});
