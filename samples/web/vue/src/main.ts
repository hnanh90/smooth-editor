// Registers <smooth-editor> BEFORE mounting the app: its guard against inner native events is then the element's
// first listener, and plain bindings (:locale, :blocks) find properties to set. Objects and functions use .prop
// bindings (.theme, .uploadImage) anyway, which also survive a late registration.
import '@hnanh90/smooth-editor/styles/smooth-content.css';
import '@hnanh90/smooth-editor/styles/smooth-editor.css';
import '@hnanh90/smooth-editor/element';
import { createApp } from 'vue';
import App from './App.vue';

createApp(App).mount('#app');
