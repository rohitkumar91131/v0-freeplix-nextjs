'use client';

import { useEffect } from 'react';

/**
 * DEBUG TOOL — Remove before production.
 *
 * Attaches a global click/tap listener that prints the full outerHTML of every
 * element you tap to the browser console, together with a summary of its tag,
 * id, classes, and a cleaned-up tree view.
 */
export default function DebugClickLogger() {
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      const target = e.target as HTMLElement;
      if (!target) return;

      console.groupCollapsed(
        `%c[TAP] <${target.tagName.toLowerCase()}>${target.id ? ' #' + target.id : ''}${target.className ? ' .' + String(target.className).trim().split(/\s+/).join('.') : ''}`,
        'color: #0af; font-weight: bold;'
      );
      console.log('%cElement reference:', 'color: #aaa;', target);
      console.log('%cTag:', 'color: #aaa;', target.tagName);
      console.log('%cID:', 'color: #aaa;', target.id || '(none)');
      console.log('%cClasses:', 'color: #aaa;', target.className || '(none)');
      console.log('%cdataset:', 'color: #aaa;', target.dataset);
      console.log('%couterHTML:\n', 'color: #aaa;', target.outerHTML);
      console.groupEnd();
    }

    window.addEventListener('click', handleClick, { capture: true });
    return () => window.removeEventListener('click', handleClick, { capture: true });
  }, []);

  return null;
}
