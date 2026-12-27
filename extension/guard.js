(() => {
  let enabled = true;
  const say = (message) => browser.runtime.sendMessage(message).catch(() => {});
  say({ type: 'enabled' }).then((answer) => { if (answer && answer.enabled === false) enabled = false; });

  const PAINTS_ITSELF = new Set(['VIDEO', 'CANVAS', 'IMG', 'SVG', 'PICTURE', 'OBJECT', 'EMBED']);

  function isCover(el) {
    if (!(el instanceof Element) || el === document.documentElement || el === document.body) return false;
    const style = getComputedStyle(el);
    if (!/^(fixed|absolute|sticky)$/.test(style.position)) return false;
    if (!PopKill.coversPage(el.getBoundingClientRect(), innerWidth, innerHeight)) return false;
    if (el.tagName === 'IFRAME' || PAINTS_ITSELF.has(el.tagName)) return parseFloat(style.opacity) < 0.05;
    const hasContent = el.children.length > 0 || el.textContent.trim().length > 0;
    return PopKill.invisible(style, hasContent);
  }

  function describe(el) {
    if (!(el instanceof Element)) return String(el);
    const rect = el.getBoundingClientRect();
    const href = el.closest('a[href]') ? el.closest('a[href]').href.slice(0, 120) : undefined;
    return { tag: el.tagName, id: el.id, cls: String(el.className).slice(0, 60), size: `${Math.round(rect.width)}x${Math.round(rect.height)}`, href };
  }

  function hide(el) {
    el.style.setProperty('display', 'none', 'important');
    say({ type: 'killed', target: describe(el) });
  }

  const SAMPLE_POINTS = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]];
  function sweep() {
    if (!enabled || !document.documentElement) return;
    for (const [fx, fy] of SAMPLE_POINTS) {
      for (let layer = 0; layer < 3; layer++) {
        const top = document.elementFromPoint(fx * innerWidth, fy * innerHeight);
        if (!isCover(top)) break;
        hide(top);
      }
    }
  }

  let sweepTimer = 0;
  function sweepSoon() {
    clearTimeout(sweepTimer);
    sweepTimer = setTimeout(sweep, 100);
  }
  new MutationObserver(sweepSoon).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
  addEventListener('DOMContentLoaded', sweepSoon);
  addEventListener('load', sweepSoon);

  const SAME_TAB_TARGETS = ['', '_self', '_parent', '_top'];
  function userMeant(event) {
    if (event.type === 'contextmenu') return { kind: 'menu' };
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return null;
    if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return null;
    const control = target.closest(PopKill.INTERACTIVE);
    if (!control || isCover(control)) return null;
    const link = control.closest('a[href]');
    if (!link || link.href.startsWith('javascript:')) return { kind: 'click' };
    const wantsNewTab = event.button === 1 || event.ctrlKey || event.metaKey || event.shiftKey
      || !SAME_TAB_TARGETS.includes(link.target.toLowerCase());
    return wantsNewTab ? { kind: 'link', href: link.href } : { kind: 'nav' };
  }

  const POINTER_EVENTS = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'auxclick', 'touchstart', 'touchend'];
  for (const type of POINTER_EVENTS) {
    addEventListener(type, (event) => {
      if (!enabled || !event.isTrusted) return;
      const target = event.composedPath()[0];
      if (isCover(target)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        hide(target);
        return;
      }
      if (type === 'pointerdown' || type === 'mousedown' || type === 'auxclick') {
        const intent = userMeant(event);
        if (intent) say({ type: 'intent', ...intent, target: describe(event.target) });
        else if (type === 'pointerdown') say({ type: 'noIntent', target: describe(event.target) });
      }
    }, true);
  }
  for (const type of ['keydown', 'contextmenu']) {
    addEventListener(type, (event) => {
      if (!enabled || !event.isTrusted) return;
      const intent = userMeant(event);
      if (intent) say({ type: 'intent', ...intent });
    }, true);
  }
})();
