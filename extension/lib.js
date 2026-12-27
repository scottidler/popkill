var PopKill = (() => {
  const INTERACTIVE = 'a[href],button,input,select,textarea,summary,label,[role=button],[role=link],[role=menuitem],[role=tab]';
  const CLICK_INTENT_MS = 3000;
  const MENU_INTENT_MS = 30000;
  const COVER_FRACTION = 0.4;

  function alphaOf(color) {
    if (!color || color === 'transparent') return 0;
    const match = color.match(/^rgba?\(([^)]+)\)$/);
    if (!match) return 1;
    const parts = match[1].split(/[,/ ]+/).filter(Boolean);
    return parts.length > 3 ? parseFloat(parts[3]) : 1;
  }

  function invisible(style, hasContent) {
    if (parseFloat(style.opacity) < 0.05) return true;
    return alphaOf(style.backgroundColor) === 0 && style.backgroundImage === 'none' && !hasContent;
  }

  function coversPage(rect, viewWidth, viewHeight) {
    return rect.width * rect.height >= COVER_FRACTION * viewWidth * viewHeight;
  }

  function intentFresh(entry, now) {
    return Boolean(entry) && now - entry.at < entry.ttl;
  }

  function sameOrigin(a, b) {
    try { return new URL(a).origin === new URL(b).origin; } catch { return false; }
  }

  function intentAllows(entry, openedUrl, now) {
    if (!intentFresh(entry, now)) return false;
    if (entry.kind === 'menu') return true;
    if (entry.kind === 'link') return sameOrigin(entry.href, openedUrl);
    return false;
  }

  const SIGN_IN_HOSTS = [
    'accounts.google.com', 'login.microsoftonline.com', 'login.live.com', 'appleid.apple.com',
    'github.com', 'facebook.com', 'x.com', 'twitter.com', 'linkedin.com', 'discord.com',
    'slack.com', 'okta.com', 'oktapreview.com', 'auth0.com', 'awsapps.com', 'atlassian.com',
    'paypal.com', 'stripe.com',
  ];

  function isSignInHost(url) {
    try {
      const host = new URL(url).hostname;
      return SIGN_IN_HOSTS.some((known) => host === known || host.endsWith('.' + known));
    } catch { return false; }
  }

  function buttonOpenAllowed({ isPopupWindow, sourceUrl, openedUrl }) {
    return sameOrigin(sourceUrl, openedUrl) || (isPopupWindow && isSignInHost(openedUrl));
  }

  function isBlank(url) {
    return !url || url === 'about:blank';
  }

  return { INTERACTIVE, CLICK_INTENT_MS, MENU_INTENT_MS, alphaOf, invisible, coversPage, intentFresh, sameOrigin, intentAllows, buttonOpenAllowed, isSignInHost, isBlank };
})();

if (typeof module !== 'undefined') module.exports = PopKill;
