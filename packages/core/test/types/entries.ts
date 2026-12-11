// The other entries: ./policy, ./content, ./locales/*, ./standalone and ./standalone/element.
import { contentPolicy, isAllowedClass, safeUrl, safeLinkUrl, type ContentPolicy } from '@hnanh90/smooth-editor/policy';
import { enhanceSliders, contentLocales, type ContentLabels } from '@hnanh90/smooth-editor/content';
import en from '@hnanh90/smooth-editor/locales/en';
import vi from '@hnanh90/smooth-editor/locales/vi';
import { createEditor, locales, type SmoothEditorLabels } from '@hnanh90/smooth-editor/standalone';
import '@hnanh90/smooth-editor/standalone/element';
// @ts-expect-error there is no such locale module
import fr from '@hnanh90/smooth-editor/locales/fr';

const policy: ContentPolicy = contentPolicy;
const prefix: string = policy.classPrefix;
const allowed: boolean = isAllowedClass('se-badge');
const src: string = safeUrl('/a.png');
const href: string = safeLinkUrl('mailto:a@b.example');
void [prefix, allowed, src, href, fr];

enhanceSliders();
enhanceSliders(document.body, { labels: 'vi' });
enhanceSliders(document.createElement('div'), { labels: { slideNext: 'Next' } });
// @ts-expect-error an unknown locale code
enhanceSliders(document, { labels: 'fr' });
const next: string = contentLocales.vi.slideNext;
const content: ContentLabels = contentLocales.en;
void [next, content];

// A locale module is a starting point for custom labels.
const custom: SmoothEditorLabels = { ...vi, save: 'Lưu bài' };
const same: Readonly<SmoothEditorLabels> = locales.en;
// @ts-expect-error locale modules are read-only
en.save = 'x';
createEditor(document.createElement('div'), { labels: custom });
void same;

const el = document.createElement('smooth-editor');
el.value = '<p>Standalone</p>';
