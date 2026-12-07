// Optional script for pages that DISPLAY SmoothEditor content (built to wwwroot/smooth-content.js, IIFE):
//   <script src="_content/SmoothEditor/smooth-content.js" defer></script>
// Turns every .se-slider into a slider with prev/next buttons, dots and optional autoplay, labelled in the
// language of the nearest `lang` attribute. Without it, sliders still work as swipeable scroll-snap strips.
// Works with Blazor enhanced navigation and interactive re-renders (MutationObserver).
import { enhanceSliders } from './content.js';

const boot = () => {
  enhanceSliders();
  new MutationObserver((records) => {
    for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1) enhanceSliders(n.parentNode ?? n);
  }).observe(document.body, { childList: true, subtree: true });
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
