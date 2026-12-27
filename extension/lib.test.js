const test = require('node:test');
const assert = require('node:assert');
const P = require('./lib.js');

test('alphaOf reads transparent forms', () => {
  assert.strictEqual(P.alphaOf('rgba(0, 0, 0, 0)'), 0);
  assert.strictEqual(P.alphaOf('rgb(0 0 0 / 0)'), 0);
  assert.strictEqual(P.alphaOf('transparent'), 0);
  assert.strictEqual(P.alphaOf('rgb(255, 0, 0)'), 1);
  assert.strictEqual(P.alphaOf('rgba(0, 0, 0, 0.5)'), 0.5);
});

test('invisible: transparent empty box or near-zero opacity', () => {
  const clear = { opacity: '1', backgroundColor: 'rgba(0, 0, 0, 0)', backgroundImage: 'none' };
  assert.strictEqual(P.invisible(clear, false), true);
  assert.strictEqual(P.invisible(clear, true), false);
  assert.strictEqual(P.invisible({ ...clear, opacity: '0.01' }, true), true);
  assert.strictEqual(P.invisible({ ...clear, backgroundColor: 'rgba(0, 0, 0, 0.6)' }, false), false);
  assert.strictEqual(P.invisible({ ...clear, backgroundImage: 'url(x)' }, false), false);
});

test('coversPage needs 40% of the viewport', () => {
  assert.strictEqual(P.coversPage({ width: 1000, height: 800 }, 1000, 800), true);
  assert.strictEqual(P.coversPage({ width: 300, height: 250 }, 1000, 800), false);
});

test('intentFresh expires by ttl', () => {
  assert.strictEqual(P.intentFresh(undefined, 10), false);
  assert.strictEqual(P.intentFresh({ at: 0, ttl: 3000 }, 2999), true);
  assert.strictEqual(P.intentFresh({ at: 0, ttl: 3000 }, 3000), false);
});

test('intentAllows: plain navigation never permits a new tab', () => {
  const at = 0, now = 100;
  assert.strictEqual(P.intentAllows({ at, ttl: 3000, kind: 'nav' }, 'https://ad.example/x', now), false);
  assert.strictEqual(P.intentAllows({ at, ttl: 3000, kind: 'click' }, 'https://oauth.example/x', now), false);
  assert.strictEqual(P.intentAllows({ at, ttl: 30000, kind: 'menu' }, 'https://any.example/', now), true);
  assert.strictEqual(P.intentAllows({ at, ttl: 3000, kind: 'link', href: 'https://a.example/p' }, 'https://a.example/q', now), true);
  assert.strictEqual(P.intentAllows({ at, ttl: 3000, kind: 'link', href: 'https://a.example/p' }, 'https://ad.example/', now), false);
  assert.strictEqual(P.intentAllows({ at, ttl: 3000, kind: 'link', href: 'https://a.example/p' }, 'about:blank', now), false);
  assert.strictEqual(P.intentAllows(undefined, 'https://a.example/', now), false);
});

test('buttonOpenAllowed: popup windows and same-origin tabs only', () => {
  const sourceUrl = 'https://site.example/page';
  assert.strictEqual(P.buttonOpenAllowed({ isPopupWindow: true, sourceUrl, openedUrl: 'https://accounts.google.com/o/oauth2/auth' }), true);
  assert.strictEqual(P.buttonOpenAllowed({ isPopupWindow: true, sourceUrl, openedUrl: 'https://sportsembed.store/nfl/raiders.html' }), false);
  assert.strictEqual(P.buttonOpenAllowed({ isPopupWindow: false, sourceUrl, openedUrl: 'https://accounts.google.com/o/oauth2/auth' }), false);
  assert.strictEqual(P.isSignInHost('https://tatari.okta.com/x'), true);
  assert.strictEqual(P.isSignInHost('https://notgithub.com/x'), false);
  assert.strictEqual(P.buttonOpenAllowed({ isPopupWindow: false, sourceUrl, openedUrl: 'https://site.example/report' }), true);
  assert.strictEqual(P.buttonOpenAllowed({ isPopupWindow: false, sourceUrl, openedUrl: 'https://ads.example/x' }), false);
  assert.strictEqual(P.buttonOpenAllowed({ isPopupWindow: false, sourceUrl, openedUrl: 'about:blank' }), false);
});

test('isBlank', () => {
  assert.strictEqual(P.isBlank('about:blank'), true);
  assert.strictEqual(P.isBlank(''), true);
  assert.strictEqual(P.isBlank('https://a.example/'), false);
});
