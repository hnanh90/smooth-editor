// Validation of the built-in dialogs. Errors are label keys (with an optional {0} argument), not strings, so
// relabel() can translate errors that are already on screen.

import { safeLinkUrl, safeUrl } from '../../util.js';

const isBlank = (v) => String(v ?? '').trim() === '';

/**
 * The errors of the dialog state, in display order: [{ key, arg? }]. Empty when it can be saved.
 * options: { requireAltText, isEdit }
 */
export function validate(type, state, { requireAltText = true, isEdit = false } = {}) {
  const s = state ?? {};
  const errors = [];
  switch (type) {
    case 'link':
      // An empty href removes the link; anything else must pass the link rule.
      if (!isBlank(s.href) && !safeLinkUrl(s.href)) errors.push({ key: 'errorLinkUrl' });
      break;
    case 'badge':
      // On edit, an empty text deletes the badge.
      if (isBlank(s.text) && !isEdit) errors.push({ key: 'errorBadgeText' });
      break;
    case 'media':
      if (isBlank(s.src)) errors.push({ key: 'errorNoImages' });
      else if (!safeUrl(s.src)) errors.push({ key: 'errorImageUrl', arg: 1 });
      else if (requireAltText && isBlank(s.alt)) errors.push({ key: 'errorAltText', arg: 1 });
      break;
    case 'imageGrid':
    case 'slider': {
      const items = Array.isArray(s.items) ? s.items : [];
      if (!items.some((it) => !isBlank(it?.src))) errors.push({ key: 'errorNoImages' });
      // Rows are numbered as the user sees them, blank rows included.
      items.forEach((it, i) => {
        if (isBlank(it?.src)) return;
        if (!safeUrl(it.src)) errors.push({ key: 'errorImageUrl', arg: i + 1 });
        else if (requireAltText && isBlank(it.alt)) errors.push({ key: 'errorAltText', arg: i + 1 });
      });
      break;
    }
    default:
      break;
  }
  return errors;
}
