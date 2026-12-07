// Mock upload for the sample: the page cannot store files, so it returns one of the sample images (served at / from
// samples/web/angular/public, copies of samples/web/vanilla/images) after a short wait. The signal aborts when the dialog closes or the editor goes away.
export type UploadMode = 'off' | 'mock' | 'fail';

const SAMPLE_IMAGES = ['/cup.svg', '/farm.svg', '/light.svg'];
let uploads = 0;

/** An uploadImage function for the mode ('off' gives null: the image dialogs show no upload button). */
export function mockUpload(mode: UploadMode) {
  if (mode === 'off') return null;
  return async (_file: File, { signal }: { signal: AbortSignal }): Promise<string | null> => {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, 800);
      signal.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(signal.reason);
      });
    });
    if (mode === 'fail') return null;
    return SAMPLE_IMAGES[uploads++ % SAMPLE_IMAGES.length];
  };
}
