// Label bindings for the built-in dialogs. Each text, attribute or computed text that comes from a label is
// registered once; relabel(labels) re-runs every binding, so a language change updates the dialog in place
// (input values, focus and scroll stay). Rows that are removed drop their bindings (scope().clear()).

/**
 * Creates the bindings of one dialog, starting with `labels`.
 * Returns the root scope plus `labels` (the current set) and `relabel(labels)`.
 * A scope has:
 *   fn(f)                 f(labels) now and on every relabel
 *   text(el, key)         el.textContent = labels[key]
 *   attr(el, name, key)   el.setAttribute(name, labels[key])
 *   scope()               a child scope (a row); clear() drops its bindings
 */
export function createBinder(labels) {
  let current = labels;

  const makeScope = (parent) => {
    const items = new Set();
    const scope = {
      fn(f) {
        items.add(f);
        f(current);
        return f;
      },
      text(el, key) {
        scope.fn((l) => {
          el.textContent = l[key] ?? '';
        });
        return el;
      },
      attr(el, name, key) {
        scope.fn((l) => el.setAttribute(name, l[key] ?? ''));
        return el;
      },
      scope() {
        const child = makeScope(scope);
        items.add(child);
        return child;
      },
      clear() {
        items.clear();
        parent?.drop(scope);
      },
      drop(child) {
        items.delete(child);
      },
      run(l) {
        for (const item of items) {
          if (typeof item === 'function') item(l);
          else item.run(l);
        }
      },
    };
    return scope;
  };

  const root = makeScope(null);
  Object.defineProperty(root, 'labels', { get: () => current });
  root.relabel = (l) => {
    current = l;
    root.run(l);
  };
  return root;
}
