// Sender validation for chrome.runtime messages (CLAUDE.md F3). There are no
// content scripts and no externally_connectable, so only our own pages can
// message us; this check is defence in depth.

/** Path of the page that sent a message, or null if it is not one of our pages. */
export function senderPath(sender: chrome.runtime.MessageSender): string | null {
  if (sender.id !== chrome.runtime.id || sender.url === undefined) return null;
  const origin = `chrome-extension://${chrome.runtime.id}/`;
  if (!sender.url.startsWith(origin)) return null;
  return new URL(sender.url).pathname;
}

export function isFromPage(sender: chrome.runtime.MessageSender, pagePath: string): boolean {
  return senderPath(sender) === pagePath;
}

/** Messages from the service worker carry no tab and come from our own extension id. */
export function isFromServiceWorker(sender: chrome.runtime.MessageSender): boolean {
  return sender.id === chrome.runtime.id && sender.tab === undefined && senderPath(sender) !== null;
}
