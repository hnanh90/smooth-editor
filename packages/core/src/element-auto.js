// The ./element and ./standalone/element entries: registers <smooth-editor> on import. The builds keep `./index.js`
// external (it resolves to the core next to the entry), so a page has one copy of the core. Without a
// customElements registry (SSR, workers) this does nothing.
import { defineSmoothEditor } from './index.js';

defineSmoothEditor();
