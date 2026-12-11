// Registers <smooth-editor> before the app starts, so the element's guard against inner native events is its first
// listener. main.ts runs only in the browser (an SSR app renders through main.server.ts); the ./element entry does
// nothing where there is no customElements anyway. Zoneless: the default since Angular 21 (no zone.js).
import '@hnanh90/smooth-editor/element';
import { provideBrowserGlobalErrorListeners } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';

bootstrapApplication(App, { providers: [provideBrowserGlobalErrorListeners()] }).catch((err) => console.error(err));
