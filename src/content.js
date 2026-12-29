{
  // The card sits in a closed shadow root on its own element, so page CSS can't restyle it.
  // That does not hide its text: a page can still find it with window.find() and a selection.
  let host = null;
  let popup = null;
  let requestId = 0;
  let css = null;

  function close() {
    host?.remove();
    host = popup = null;
  }

  function place(x, y) {
    const { width, height } = popup.getBoundingClientRect();
    popup.style.left = Math.max(10, Math.min(x, innerWidth - width - 10)) + "px";
    popup.style.top = Math.max(10, Math.min(y, innerHeight - height - 10)) + "px";
  }

  async function show(text, x, y) {
    close();
    if (!DictUI.hasLetter(text)) return;
    const id = ++requestId;
    css ??= chrome.runtime.sendMessage({ type: "css" });
    const style = document.createElement("style");
    style.textContent = await css;
    if (id !== requestId) return; // superseded while the stylesheet loaded
    host = document.createElement("instant-dictionary");
    host.style.cssText = "all: initial";
    const root = host.attachShadow({ mode: "closed" });
    popup = document.createElement("div");
    popup.className = "id-popup";
    popup.setAttribute("role", "dialog");
    popup.setAttribute("aria-label", "Dictionary");
    popup.append(DictUI.spinner());
    root.append(style, popup);
    (document.body || document.documentElement).append(host);
    place(x, y);
    const content = await DictUI.lookup(text);
    if (id !== requestId || !popup) return; // closed or superseded meanwhile
    popup.replaceChildren(content);
    place(x, y);
  }

  // e.target stops at the outer element of a web component, so check the whole path inside it.
  // A closed root is left out of that path too; there the double-click has just focused the field.
  function inTextBox(e) {
    const path = e.composedPath();
    for (let el = path[0]; el instanceof HTMLElement && (el = chrome.dom.openOrClosedShadowRoot(el)?.activeElement); ) path.push(el);
    return path.some((n) => n.isContentEditable || n.matches?.("input, textarea"));
  }

  document.addEventListener("dblclick", (e) => {
    // isTrusted: pages can dispatch synthetic dblclicks to drive lookups.
    if (!e.isTrusted || inTextBox(e)) return;
    show(window.getSelection().toString(), e.clientX, e.clientY + 12);
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type !== "show") return;
    const sel = window.getSelection();
    const rect = sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null;
    show(String(msg.text), rect ? rect.left : 200, rect ? rect.bottom + 8 : 200);
  });

  document.addEventListener("click", (e) => {
    // A click inside the shadow root reaches the page with the host element as its target.
    if (host && e.target !== host) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
  document.addEventListener("scroll", close, { passive: true });
  window.addEventListener("pagehide", close);
}
