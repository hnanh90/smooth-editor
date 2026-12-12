// @hnanh90/smooth-editor/policy in a project without the DOM lib (lib: es2022, no @types): the declarations use no
// DOM type. A stand-in object has the shape of a DOMPurify instance.
import {
  contentPolicy,
  installDomPurifyHooks,
  isAllowedClass,
  safeLinkUrl,
  safeUrl,
  toSanitizeHtmlOptions,
  type ContentPolicy,
  type DomPurifyLike,
  type SanitizeHtmlOptions,
} from '@hnanh90/smooth-editor/policy';

const policy: ContentPolicy = contentPolicy;
const ok: boolean = isAllowedClass('se-badge') && safeUrl('/a.png') !== '' && safeLinkUrl('tel:1') !== '';
const options: SanitizeHtmlOptions = toSanitizeHtmlOptions({ outputMode: 'inline' });
const tags: string[] = options.allowedTags;
void [policy, ok, tags];

interface FakePurify extends DomPurifyLike {
  sanitize(html: string): string;
}
const fake: FakePurify = {
  setConfig() {},
  addHook() {},
  removeHook() {
    return undefined;
  },
  sanitize: (html) => html,
};
const same: FakePurify = installDomPurifyHooks(fake);
const html: string = same.sanitize('<p>x</p>');
void html;

// @ts-expect-error the DOM lib is absent: no `document` here
void document;
