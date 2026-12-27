const intents = new Map();
const killedByTab = new Map();
const DECISION_DELAY_MS = 150;
const LOG_MAX = 300;
const LOG_FLUSH_MS = 2000;
const COMMIT_LOG_WINDOW_MS = 5000;

const logReady = browser.storage.local.get('log').then(({ log = [] }) => log);
let flushTimer = 0;

async function writeLogFile(log) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(log, null, 1)], { type: 'application/json' }));
  await browser.downloads.download({ url, filename: 'popkill-log.json', conflictAction: 'overwrite', saveAs: false })
    .catch((error) => console.debug('popkill log write failed', error));
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function record(entry) {
  const log = await logReady;
  log.push({ at: new Date().toISOString(), ...entry });
  while (log.length > LOG_MAX) log.shift();
  browser.storage.local.set({ log });
  clearTimeout(flushTimer);
  flushTimer = setTimeout(() => writeLogFile(log), LOG_FLUSH_MS);
}

const hostOf = (url) => { try { return new URL(url).hostname; } catch { return ''; } };

async function allowedHosts() {
  const { allow = [] } = await browser.storage.local.get('allow');
  return new Set(allow);
}

async function paintBadge(tabId) {
  const count = killedByTab.get(tabId) || 0;
  await browser.browserAction.setBadgeText({ tabId, text: count ? String(count) : '' }).catch(() => {});
  await browser.browserAction.setBadgeBackgroundColor({ tabId, color: '#d33' }).catch(() => {});
}

function count(tabId) {
  killedByTab.set(tabId, (killedByTab.get(tabId) || 0) + 1);
  return paintBadge(tabId);
}

browser.runtime.onMessage.addListener(async (message, sender) => {
  const tabId = sender.tab && sender.tab.id;
  if (tabId === undefined) return;
  if (message.type === 'enabled') {
    return { enabled: !(await allowedHosts()).has(hostOf(sender.tab.url)) };
  }
  if (message.type === 'killed') {
    record({ ev: 'overlay-hidden', tabId, page: sender.tab.url, target: message.target });
    return count(tabId);
  }
  if (message.type === 'noIntent') {
    record({ ev: 'click-no-intent', tabId, page: sender.tab.url, target: message.target });
    return;
  }
  if (message.type === 'intent') {
    record({ ev: 'intent', tabId, page: sender.tab.url, kind: message.kind, href: message.href, target: message.target });
    const ttl = message.kind === 'menu' ? PopKill.MENU_INTENT_MS : PopKill.CLICK_INTENT_MS;
    intents.set(tabId, { at: Date.now(), ttl, kind: message.kind, href: message.href });
  }
});

const BLANK_WAIT_MS = 1500;
const BLANK_POLL_MS = 150;

async function settledUrl(tabId, firstUrl) {
  let url = firstUrl;
  for (let waited = 0; PopKill.isBlank(url) && waited < BLANK_WAIT_MS; waited += BLANK_POLL_MS) {
    await new Promise((resolve) => setTimeout(resolve, BLANK_POLL_MS));
    const tab = await browser.tabs.get(tabId).catch(() => null);
    if (!tab) return '';
    url = tab.pendingUrl || tab.url;
  }
  return url;
}

async function buttonMayOpen(details, sourceUrl) {
  const openedUrl = await settledUrl(details.tabId, details.url);
  const tab = await browser.tabs.get(details.tabId).catch(() => null);
  const win = tab && await browser.windows.get(tab.windowId).catch(() => null);
  const isPopupWindow = Boolean(win) && win.type === 'popup';
  return { allowed: PopKill.buttonOpenAllowed({ isPopupWindow, sourceUrl, openedUrl }), openedUrl, isPopupWindow };
}

browser.webNavigation.onCreatedNavigationTarget.addListener(async (details) => {
  await new Promise((resolve) => setTimeout(resolve, DECISION_DELAY_MS));
  const intent = intents.get(details.sourceTabId);
  const facts = { tabId: details.tabId, sourceTabId: details.sourceTabId, url: details.url, intentKind: intent && intent.kind, intentHref: intent && intent.href, intentAgeMs: intent && Date.now() - intent.at };
  if (PopKill.intentAllows(intent, details.url, Date.now())) { record({ ev: 'new-tab-allowed', ...facts }); return; }
  const source = await browser.tabs.get(details.sourceTabId).catch(() => null);
  if (!source || (await allowedHosts()).has(hostOf(source.url))) { record({ ev: 'new-tab-skipped', ...facts, page: source && source.url }); return; }
  if (PopKill.intentFresh(intent, Date.now()) && intent.kind === 'click') {
    const verdict = await buttonMayOpen(details, source.url);
    if (verdict.allowed) { record({ ev: 'new-tab-allowed-button', ...facts, openedUrl: verdict.openedUrl, isPopupWindow: verdict.isPopupWindow }); return; }
    facts.openedUrl = verdict.openedUrl;
    facts.isPopupWindow = verdict.isPopupWindow;
  }
  record({ ev: 'new-tab-closed', ...facts, page: source.url });
  await browser.tabs.remove(details.tabId).catch(() => {});
  await browser.windows.update(source.windowId, { focused: true }).catch(() => {});
  await browser.tabs.update(source.id, { active: true }).catch(() => {});
  await count(source.id);
  console.debug('popkill closed', details.url, 'opened by', source.url);
});

browser.browserAction.onClicked.addListener(async (tab) => {
  const host = hostOf(tab.url);
  if (!host) return;
  const allow = await allowedHosts();
  if (allow.has(host)) allow.delete(host); else allow.add(host);
  await browser.storage.local.set({ allow: [...allow] });
  await browser.browserAction.setTitle({ tabId: tab.id, title: allow.has(host) ? `popkill OFF for ${host}` : `popkill ON for ${host}` });
  browser.tabs.reload(tab.id);
});

browser.tabs.onRemoved.addListener((tabId) => { intents.delete(tabId); killedByTab.delete(tabId); });
browser.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === 'loading' && change.url) { killedByTab.delete(tabId); paintBadge(tabId); }
});

browser.tabs.onCreated.addListener((tab) => {
  record({ ev: 'tab-created', tabId: tab.id, openerTabId: tab.openerTabId, url: tab.url, active: tab.active });
});

browser.webNavigation.onCommitted.addListener((details) => {
  if (details.frameId !== 0) return;
  const intent = intents.get(details.tabId);
  const age = intent ? Date.now() - intent.at : undefined;
  if (age === undefined || age > COMMIT_LOG_WINDOW_MS) return;
  record({ ev: 'top-navigation', tabId: details.tabId, url: details.url, transition: details.transitionType, qualifiers: details.transitionQualifiers, intentKind: intent.kind, intentAgeMs: age });
});
