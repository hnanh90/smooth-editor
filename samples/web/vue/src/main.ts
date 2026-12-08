// Registers <smooth-editor> BEFORE mounting the app: its guard against inner native events is then the element's
// first listener, and plain bindings (:locale, :blocks) find properties to set. Objects and functions use .prop
// bindings (.theme, .uploadImage) anyway, which also survive a late registration.
import '@smooth-editor/core/styles/smooth-content.css';
import '@smooth-editor/core/styles/smooth-editor.css';
import '@smooth-editor/core/element';
import { createApp } from 'vue';
import App from './App.vue';

createApp(App).mount('#app');
