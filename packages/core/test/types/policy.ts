// The sanitizer adapters of ./policy against the real libraries' types: sanitize-html (@types/sanitize-html) and
// DOMPurify (its own declarations).
import sanitizeHtml from 'sanitize-html';
import createDOMPurify, { type DOMPurify } from 'dompurify';
import {
  installDomPurifyHooks,
  toSanitizeHtmlOptions,
  type DomPurifyLike,
  type SanitizeHtmlOptions,
  type SanitizerOptions,
} from '@hnanh90/smooth-editor/policy';

// sanitize-html takes the options as they are, in both modes.
const inline: SanitizeHtmlOptions = toSanitizeHtmlOptions({ outputMode: 'inline' });
const clean: string = sanitizeHtml('<p>x</p>', inline);
const classes: sanitizeHtml.IOptions = toSanitizeHtmlOptions();
sanitizeHtml('<p>x</p>', toSanitizeHtmlOptions({ outputMode: 'classes' }));
sanitizeHtml('<p>x</p>', { ...toSanitizeHtmlOptions(), allowedTags: ['p'] });
void [clean, classes];

// installDomPurifyHooks keeps DOMPurify's own type, so sanitize() and the rest stay typed.
const purify: DOMPurify = installDomPurifyHooks(createDOMPurify(window));
const out: string = purify.sanitize('<p>x</p>');
installDomPurifyHooks(createDOMPurify(window), { outputMode: 'inline' }).sanitize('<p>x</p>');
const like: DomPurifyLike = createDOMPurify(window);
void [out, like];

const options: SanitizerOptions = {};
toSanitizeHtmlOptions(options);
// @ts-expect-error outputMode is 'classes' or 'inline'
toSanitizeHtmlOptions({ outputMode: 'fancy' });
// @ts-expect-error outputMode is 'classes' or 'inline'
installDomPurifyHooks(createDOMPurify(window), { outputMode: 'fancy' });
// @ts-expect-error not a DOMPurify instance
installDomPurifyHooks({});
// @ts-expect-error not a DOMPurify instance: the hook API is missing
installDomPurifyHooks({ setConfig() {} });
// @ts-expect-error not a DOMPurify instance
installDomPurifyHooks(sanitizeHtml);
