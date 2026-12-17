"use strict";

const STORAGE_KEY = "arivu-conversations-v2";
const SESSION_KEY = "arivu-session-v1";

const PROVIDERS = {
  free: {
    name: "Free tier",
    needsKey: false,
    placeholder: "",
    help: "",
  },
  openai: {
    name: "OpenAI",
    needsKey: true,
    placeholder: "sk-...",
    help: 'Get a key from <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer">OpenAI platform ↗</a>',
  },
  anthropic: {
    name: "Claude",
    needsKey: true,
    placeholder: "sk-ant-...",
    help: 'Get a key from <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener noreferrer">Anthropic Console ↗</a>',
  },
};

const ICONS = {
  file: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"/><path d="M14 3v5h5"/></svg>',
  folder: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/></svg>',
  github: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 6v-3.9a3.4 3.4 0 0 0-.9-2.7c3-.3 6.1-1.5 6.1-6.7a5.2 5.2 0 0 0-1.4-3.6 4.8 4.8 0 0 0-.1-3.6S17.5 1.2 15 3a13.2 13.2 0 0 0-6 0C6.5 1.2 5.3 1.5 5.3 1.5a4.8 4.8 0 0 0-.1 3.6 5.2 5.2 0 0 0-1.4 3.6c0 5.2 3.1 6.4 6.1 6.7A3.4 3.4 0 0 0 9 18v4"/></svg>',
  sparkle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 14.8 9.2 21 12l-6.2 2.8L12 21l-2.8-6.2L3 12l6.2-2.8L12 3Z"/></svg>',
};

const elements = {
  conversationView: document.querySelector("#conversationView"),
  welcome: document.querySelector("#welcome"),
  messages: document.querySelector("#messages"),
  form: document.querySelector("#composerForm"),
  input: document.querySelector("#promptInput"),
  send: document.querySelector("#sendButton"),
  conversationList: document.querySelector("#conversationList"),
  topbarContext: document.querySelector("#topbarContext"),
  connectionLabel: document.querySelector("#connectionLabel"),
  statusDot: document.querySelector("#statusDot"),
  profileProvider: document.querySelector("#profileProvider"),
  typing: document.querySelector("#typingIndicator"),
  typingCopy: document.querySelector("#typingCopy"),
  settingsModal: document.querySelector("#settingsModal"),
  provider: document.querySelector("#providerSelect"),
  keyGroup: document.querySelector("#keyGroup"),
  freeNote: document.querySelector("#freeNote"),
  apiKey: document.querySelector("#apiKeyInput"),
  keyHelp: document.querySelector("#keyHelp"),
  settingsError: document.querySelector("#settingsError"),
  clearKey: document.querySelector("#clearKey"),
  saveSettings: document.querySelector("#saveSettings"),
  toast: document.querySelector("#toast"),
  imageMode: document.querySelector("#imageMode"),
  sidebar: document.querySelector("#sidebar"),
  sidebarScrim: document.querySelector("#sidebarScrim"),
  lightbox: document.querySelector("#lightbox"),
  lightboxImage: document.querySelector("#lightboxImage"),
  lightboxTitle: document.querySelector("#lightboxTitle"),
  lightboxCredit: document.querySelector("#lightboxCredit"),
  fileModal: document.querySelector("#fileModal"),
  fileTitle: document.querySelector("#fileTitle"),
  fileMeta: document.querySelector("#fileMeta"),
  fileOpenLink: document.querySelector("#fileOpenLink"),
  fileLoading: document.querySelector("#fileLoading"),
  fileError: document.querySelector("#fileError"),
  fileContent: document.querySelector("#fileContent"),
  fileCode: document.querySelector("#fileCode"),
};

const state = {
  conversations: loadConversations(),
  activeId: null,
  provider: "free",
  keys: { openai: "", anthropic: "" },
  busy: false,
  imageMode: false,
  toastTimer: null,
};

// ---------------------------------------------------------------------------
// Small utilities
// ---------------------------------------------------------------------------

function createId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function hostname(value) {
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function isSafeUrl(value) {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function titleFrom(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  return clean.length > 46 ? `${clean.slice(0, 43)}...` : clean || "New conversation";
}

function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(value < 10 * 1024 ? 1 : 0)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function currentKey() {
  return state.keys[state.provider] || "";
}

function providerReady() {
  const info = PROVIDERS[state.provider] || PROVIDERS.free;
  return !info.needsKey || Boolean(currentKey());
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

function loadConversations() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter((item) => item && typeof item.id === "string" && Array.isArray(item.messages)).map((item) => ({
      ...item,
      title: typeof item.title === "string" ? item.title : "New conversation",
      repository: item.repository && typeof item.repository === "object" ? item.repository : null,
    }));
  } catch {
    return [];
  }
}

function saveConversations() {
  const payload = JSON.stringify(state.conversations.slice(0, 25));
  try {
    localStorage.setItem(STORAGE_KEY, payload);
  } catch {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.conversations.slice(0, 8)));
    } catch {
      showToast("This conversation is too large to save in this browser.");
    }
  }
}

function loadSession() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "{}");
    if (saved && PROVIDERS[saved.provider]) {
      const keys = { openai: "", anthropic: "" };
      if (saved.keys && typeof saved.keys === "object") {
        if (typeof saved.keys.openai === "string") keys.openai = saved.keys.openai;
        if (typeof saved.keys.anthropic === "string") keys.anthropic = saved.keys.anthropic;
      } else if (typeof saved.apiKey === "string") {
        if (saved.provider === "openai") keys.openai = saved.apiKey;
        if (saved.provider === "anthropic") keys.anthropic = saved.apiKey;
      }
      state.keys = keys;
      const info = PROVIDERS[saved.provider];
      if (!info.needsKey || keys[saved.provider]) state.provider = saved.provider;
    }
  } catch {}
}

function saveSession() {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ provider: state.provider, keys: state.keys }));
  } catch {}
}

// ---------------------------------------------------------------------------
// Conversations and top-level rendering
// ---------------------------------------------------------------------------

function currentConversation() {
  return state.conversations.find((item) => item.id === state.activeId) || null;
}

function createConversation() {
  if (state.busy) return;
  const conversation = { id: createId(), title: "New conversation", messages: [], repository: null, updatedAt: Date.now() };
  state.conversations.unshift(conversation);
  state.activeId = conversation.id;
  saveConversations();
  render();
  elements.input.focus();
  closeSidebar();
}

function deleteConversation(id) {
  state.conversations = state.conversations.filter((item) => item.id !== id);
  if (state.activeId === id) state.activeId = null;
  saveConversations();
  render();
  showToast("Conversation deleted.");
}

function renderHistory() {
  elements.conversationList.replaceChildren();
  if (!state.conversations.length) {
    const empty = document.createElement("div");
    empty.className = "empty-history";
    empty.textContent = "Your conversations will live here.";
    elements.conversationList.append(empty);
    return;
  }
  for (const conversation of state.conversations) {
    const row = document.createElement("div");
    row.className = `history-row${conversation.id === state.activeId ? " active" : ""}`;
    const open = document.createElement("button");
    open.type = "button";
    open.className = "history-item";
    open.title = conversation.title;
    open.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-6a7.5 7.5 0 1 1 17-3.5Z"/></svg>';
    const label = document.createElement("span");
    label.textContent = conversation.title;
    open.append(label);
    open.addEventListener("click", () => {
      state.activeId = conversation.id;
      render();
      closeSidebar();
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "history-delete";
    remove.setAttribute("aria-label", `Delete conversation: ${conversation.title}`);
    remove.title = "Delete conversation";
    remove.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2m-8 0 1 12h8l1-12"/></svg>';
    remove.addEventListener("click", (event) => {
      event.stopPropagation();
      deleteConversation(conversation.id);
    });
    row.append(open, remove);
    elements.conversationList.append(row);
  }
}

function render() {
  renderHistory();
  const conversation = currentConversation();
  const hasMessages = Boolean(conversation && conversation.messages.length);
  elements.welcome.hidden = hasMessages;
  elements.messages.hidden = !hasMessages;
  elements.messages.replaceChildren();
  elements.topbarContext.textContent = hasMessages ? conversation.title : "New conversation";
  if (hasMessages) {
    for (const message of conversation.messages) renderMessage(message, conversation);
  }
  elements.typing.hidden = !state.busy;
  elements.send.disabled = state.busy || !elements.input.value.trim();
  const info = PROVIDERS[state.provider] || PROVIDERS.free;
  const ready = providerReady();
  elements.connectionLabel.textContent = ready
    ? state.provider === "free" ? "Free tier ready" : `${info.name} connected`
    : "Set up to begin";
  elements.statusDot.classList.toggle("connected", ready);
  elements.statusDot.classList.toggle("busy", state.busy);
  elements.profileProvider.textContent = state.provider === "free" ? "Free tier" : info.name;
  if (hasMessages) requestAnimationFrame(() => scrollToBottom(false));
}

function scrollToBottom(smooth) {
  elements.conversationView.scrollTo({ top: elements.conversationView.scrollHeight, behavior: smooth ? "smooth" : "auto" });
}

// ---------------------------------------------------------------------------
// Message rendering
// ---------------------------------------------------------------------------

function renderMessage(message, conversation) {
  const row = document.createElement("article");
  row.className = `message ${message.role === "user" ? "user" : "assistant"}`;

  if (message.role === "user") {
    const body = document.createElement("div");
    body.className = "message-body";
    body.textContent = message.content;
    row.append(body);
    elements.messages.append(row);
    return;
  }

  const avatar = document.createElement("span");
  avatar.className = "message-avatar";
  avatar.textContent = "a.";
  const body = document.createElement("div");
  body.className = "message-body";

  if (message.error) {
    const error = document.createElement("div");
    error.className = "message-error";
    const text = document.createElement("span");
    text.textContent = message.content || "Something went wrong. Please try again.";
    error.append(text);
    if (message.retry) {
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "retry-button";
      retry.textContent = "Try again";
      retry.addEventListener("click", retryLast);
      error.append(retry);
    }
    body.append(error);
  } else {
    const markdown = document.createElement("div");
    markdown.className = "markdown";
    markdown.innerHTML = renderMarkdown(message.content || "");
    body.append(markdown);

    for (const notice of message.notices || []) {
      const box = document.createElement("div");
      box.className = "notice-box";
      box.textContent = notice;
      body.append(box);
    }
    if (message.repository) body.append(renderRepository(message.repository));
    if (message.generated) body.append(renderGeneratedImage(message.generated));
    if (Array.isArray(message.images) && message.images.length) body.append(renderImages(message.images));
    if (Array.isArray(message.sources) && message.sources.length) body.append(renderSources(message.sources));
    body.append(renderActions(message));
  }
  row.append(avatar, body);
  elements.messages.append(row);
}

function renderActions(message) {
  const actions = document.createElement("div");
  actions.className = "message-actions";
  const badge = document.createElement("span");
  badge.innerHTML = `${ICONS.sparkle} Arivu response`;
  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "copy-response";
  copy.textContent = "Copy";
  copy.addEventListener("click", () => copyText(message.content || "", copy));
  actions.append(badge, copy);
  return actions;
}

// ---------------------------------------------------------------------------
// Safe Markdown rendering
// ---------------------------------------------------------------------------

function renderMarkdown(markdown) {
  const lines = String(markdown || "").replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let i = 0;
  const isFence = (line) => /^\s*```/.test(line);
  const isList = (line) => /^(\s*)([-*+]|\d+[.)])\s+/.test(line);
  const isHeading = (line) => /^#{1,4}\s+/.test(line);
  const isHr = (line) => /^\s*([-*_])\s*(\1\s*){2,}$/.test(line);
  const isQuote = (line) => /^\s*>\s?/.test(line);
  const isTableStart = (index) =>
    lines[index].includes("|") &&
    index + 1 < lines.length &&
    /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[index + 1]);

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (isFence(line)) {
      const lang = line.trim().replace(/^```+/, "").trim();
      const code = [];
      i++;
      while (i < lines.length && !isFence(lines[i])) {
        code.push(lines[i]);
        i++;
      }
      i++;
      out.push(
        `<div class="code-block"><div class="code-head"><span>${escapeHtml(lang || "code")}</span><button type="button" class="copy-code">Copy</button></div><pre><code>${escapeHtml(code.join("\n"))}</code></pre></div>`
      );
      continue;
    }
    const heading = line.match(/^(#{1,4})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      const level = heading[1].length;
      out.push(`<h${level}>${formatInline(heading[2])}</h${level}>`);
      i++;
      continue;
    }
    if (isHr(line)) {
      out.push("<hr>");
      i++;
      continue;
    }
    if (isQuote(line)) {
      const quote = [];
      while (i < lines.length && isQuote(lines[i])) {
        quote.push(lines[i].replace(/^\s*>\s?/, ""));
        i++;
      }
      out.push(`<blockquote>${renderMarkdown(quote.join("\n"))}</blockquote>`);
      continue;
    }
    if (isTableStart(i)) {
      const headers = splitTableRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      out.push(
        `<div class="table-wrap"><table><thead><tr>${headers.map((cell) => `<th>${formatInline(cell)}</th>`).join("")}</tr></thead><tbody>${rows
          .map((cells) => `<tr>${cells.map((cell) => `<td>${formatInline(cell)}</td>`).join("")}</tr>`)
          .join("")}</tbody></table></div>`
      );
      continue;
    }
    if (isList(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const items = [];
      while (i < lines.length) {
        const match = lines[i].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
        if (!match) break;
        if (/^\d/.test(match[2]) !== ordered) break;
        let text = match[3];
        i++;
        while (i < lines.length && lines[i].trim() && !isList(lines[i]) && !isFence(lines[i]) && !isHeading(lines[i]) && /^\s{2,}/.test(lines[i])) {
          text += ` ${lines[i].trim()}`;
          i++;
        }
        items.push(`<li>${formatInline(text)}</li>`);
      }
      out.push(ordered ? `<ol>${items.join("")}</ol>` : `<ul>${items.join("")}</ul>`);
      continue;
    }
    const paragraph = [line];
    i++;
    while (i < lines.length) {
      const next = lines[i];
      if (!next.trim() || isFence(next) || isHeading(next) || isList(next) || isQuote(next) || isHr(next) || isTableStart(i)) break;
      paragraph.push(next);
      i++;
    }
    out.push(`<p>${paragraph.map(formatInline).join("<br>")}</p>`);
  }
  return out.join("");
}

function splitTableRow(line) {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

function formatInline(text) {
  let html = escapeHtml(text);
  const links = [];
  const codes = [];
  html = html.replace(/`([^`]+)`/g, (_, code) => {
    codes.push(code);
    return `\u0000C${codes.length - 1}\u0000`;
  });
  html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, label, url) => {
    links.push(`<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`);
    return `\u0000L${links.length - 1}\u0000`;
  });
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/__(.+?)__/g, "<strong>$1</strong>");
  html = html.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>");
  html = html.replace(/(^|[^_\w])_([^_\n]+)_(?![\w_])/g, "$1<em>$2</em>");
  html = html.replace(/~~(.+?)~~/g, "<del>$1</del>");
  html = html.replace(/(^|[\s(])(https?:\/\/[^\s<]+)/g, (match, prefix, rawUrl) => {
    const trailing = rawUrl.match(/[.,;:!?)\]]+$/);
    const suffix = trailing ? trailing[0] : "";
    const url = suffix ? rawUrl.slice(0, -suffix.length) : rawUrl;
    return `${prefix}<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>${suffix}`;
  });
  html = html.replace(/\[(\d{1,2})\]/g, '<span class="citation">[$1]</span>');
  html = html.replace(/\u0000L(\d+)\u0000/g, (_, index) => links[Number(index)] || "");
  html = html.replace(/\u0000C(\d+)\u0000/g, (_, index) => `<code>${codes[Number(index)] ?? ""}</code>`);
  return html;
}

// ---------------------------------------------------------------------------
// Sources, images, and repository cards
// ---------------------------------------------------------------------------

function renderSources(sources) {
  const section = document.createElement("section");
  section.className = "sources";
  const heading = document.createElement("div");
  heading.className = "sources-heading";
  const list = document.createElement("div");
  list.className = "source-list";
  let index = 0;
  for (const source of sources) {
    if (index >= 4) break;
    if (!source || !isSafeUrl(source.url)) continue;
    index++;
    const link = document.createElement("a");
    link.className = "source-card";
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    const number = document.createElement("span");
    number.className = "source-number";
    number.textContent = String(index).padStart(2, "0");
    const copy = document.createElement("span");
    copy.className = "source-copy";
    const title = document.createElement("strong");
    title.textContent = source.title || hostname(source.url);
    const domain = document.createElement("small");
    domain.textContent = source.domain || hostname(source.url);
    copy.append(title, domain);
    if (source.snippet) {
      const snippet = document.createElement("span");
      snippet.className = "source-snippet";
      snippet.textContent = source.snippet;
      copy.append(snippet);
    }
    link.append(number, copy);
    list.append(link);
  }
  if (!list.childElementCount) return section;
  heading.textContent = `REFERENCES · ${list.childElementCount}`;
  section.append(heading, list);
  return section;
}

function renderImages(images) {
  const section = document.createElement("section");
  section.className = "images-section";
  const heading = document.createElement("div");
  heading.className = "sources-heading";
  const shown = images.filter((image) => image && isSafeUrl(image.thumb) && isSafeUrl(image.page)).slice(0, 6);
  heading.textContent = `IMAGES · ${shown.length}`;
  const grid = document.createElement("div");
  grid.className = "image-grid";
  for (const image of shown) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "image-card";
    card.title = "Click to view larger";
    const img = document.createElement("img");
    img.src = image.thumb;
    img.alt = image.title || "Image result";
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.addEventListener("error", () => {
      card.classList.add("image-broken");
      img.remove();
      const fallback = document.createElement("span");
      fallback.className = "image-fallback";
      fallback.textContent = "Preview unavailable";
      card.prepend(fallback);
    });
    const caption = document.createElement("span");
    caption.className = "image-caption";
    const title = document.createElement("strong");
    title.textContent = image.title || "Untitled image";
    const credit = document.createElement("small");
    credit.textContent = image.credit ? `© ${image.credit}${image.source ? ` · ${image.source}` : ""}` : image.source || "Image";
    caption.append(title, credit);
    card.append(img, caption);
    card.addEventListener("click", () => openLightbox(image));
    grid.append(card);
  }
  section.append(heading, grid);
  return section;
}

function renderGeneratedImage(generated) {
  const section = document.createElement("section");
  section.className = "images-section";
  const heading = document.createElement("div");
  heading.className = "sources-heading";
  heading.textContent = "AI IMAGE";
  const card = document.createElement("button");
  card.type = "button";
  card.className = "image-card generated-card";
  card.title = "Click to view larger";
  const img = document.createElement("img");
  img.src = generated.url;
  img.alt = generated.prompt || "Generated image";
  const caption = document.createElement("span");
  caption.className = "image-caption";
  const title = document.createElement("strong");
  title.textContent = "Generated with AI";
  const prompt = document.createElement("small");
  prompt.textContent = generated.prompt || "";
  caption.append(title, prompt);
  img.addEventListener("error", () => {
    card.classList.add("image-broken");
    prompt.textContent = "This generated image has expired. Ask again to create a new one.";
  });
  card.append(img, caption);
  card.addEventListener("click", () => openLightbox({ title: generated.prompt || "Generated image", thumb: generated.url, credit: "AI generated" }));
  section.append(heading, card);
  return section;
}

function resolveUrl(value, base = window.location.origin) {
  try {
    return new URL(String(value || ""), base).href;
  } catch {
    return "";
  }
}

function openLightbox(image) {
  const src = resolveUrl(image.thumb || image.url);
  if (!isSafeUrl(src)) return;
  elements.lightboxImage.src = src;
  elements.lightboxImage.alt = image.title || image.prompt || "Image preview";
  elements.lightboxTitle.textContent = image.title || image.prompt || "Image";
  elements.lightboxCredit.textContent = [image.credit, image.source].filter(Boolean).join(" · ");
  elements.lightbox.hidden = false;
}

function closeLightbox() {
  elements.lightbox.hidden = true;
  elements.lightboxImage.removeAttribute("src");
}

function renderRepository(repository) {
  const card = document.createElement("section");
  card.className = "repo-card";

  const head = document.createElement("div");
  head.className = "repo-card-head";
  const icon = document.createElement("span");
  icon.className = "repo-icon";
  icon.innerHTML = ICONS.github;
  const titleWrap = document.createElement("div");
  titleWrap.className = "repo-title";
  const link = document.createElement("a");
  link.href = isSafeUrl(repository.url) ? repository.url : "#";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = repository.fullName || "repository";
  const sub = document.createElement("small");
  sub.textContent = "Public GitHub repository · accessed by Arivu";
  titleWrap.append(link, sub);
  const open = document.createElement("a");
  open.className = "repo-open-link";
  open.href = link.href;
  open.target = "_blank";
  open.rel = "noopener noreferrer";
  open.textContent = "Open on GitHub ↗";
  head.append(icon, titleWrap, open);
  card.append(head);

  if (repository.description) {
    const description = document.createElement("p");
    description.className = "repo-description";
    description.textContent = repository.description;
    card.append(description);
  }

  const meta = document.createElement("div");
  meta.className = "repo-meta";
  const chips = [
    repository.language,
    repository.stars != null ? `${Number(repository.stars).toLocaleString()} stars` : null,
    repository.forks != null ? `${Number(repository.forks).toLocaleString()} forks` : null,
    repository.license,
    repository.updatedAt ? `Updated ${formatDate(repository.updatedAt)}` : null,
  ].filter(Boolean);
  for (const chip of chips) {
    const span = document.createElement("span");
    span.textContent = chip;
    meta.append(span);
  }
  if (chips.length) card.append(meta);

  const files = Array.isArray(repository.files) ? repository.files : [];
  if (repository.path && files.length) {
    const pathRow = document.createElement("div");
    pathRow.className = "repo-path";
    pathRow.textContent = `Inside: ${repository.path}`;
    card.append(pathRow);
  }
  if (files.length) {
    const filesHead = document.createElement("div");
    filesHead.className = "repo-section-head";
    const filesLabel = document.createElement("span");
    filesLabel.textContent = files.length > 24 ? `FILES · showing 24 of ${files.length}` : `FILES · ${files.length}`;
    const hint = document.createElement("span");
    hint.className = "repo-files-hint";
    hint.textContent = "Click a file to read it here";
    filesHead.append(filesLabel, hint);
    card.append(filesHead);

    const list = document.createElement("div");
    list.className = "repo-files";
    for (const entry of files.slice(0, 24)) {
      if (!entry || !entry.name) continue;
      if (entry.type === "dir") {
        const anchor = document.createElement("a");
        anchor.className = "repo-file dir";
        anchor.href = isSafeUrl(entry.htmlUrl)
          ? entry.htmlUrl
          : `${repository.url}/tree/${encodeURIComponent(repository.defaultBranch || "main")}/${String(entry.path || entry.name).split("/").map(encodeURIComponent).join("/")}`;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        anchor.title = "Open folder on GitHub";
        anchor.innerHTML = `${ICONS.folder}<span class="repo-file-name"></span><small>folder ↗</small>`;
        anchor.querySelector(".repo-file-name").textContent = entry.name;
        list.append(anchor);
      } else {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "repo-file";
        button.title = "Read this file in Arivu";
        button.innerHTML = `${ICONS.file}<span class="repo-file-name"></span><small></small>`;
        button.querySelector(".repo-file-name").textContent = entry.name;
        button.querySelector("small").textContent = entry.size ? formatBytes(entry.size) : "view";
        button.addEventListener("click", () => openRepositoryFile(repository, entry));
        list.append(button);
      }
    }
    card.append(list);
  }

  if (repository.file && repository.file.content != null) {
    const row = document.createElement("div");
    row.className = "repo-opened-file";
    const label = document.createElement("span");
    label.textContent = `Opened file: ${repository.file.path}`;
    const view = document.createElement("button");
    view.type = "button";
    view.className = "repo-inline-button";
    view.textContent = "View file";
    view.addEventListener("click", () => openFileFromData(repository.file, repository));
    row.append(label, view);
    card.append(row);
  }

  if (typeof repository.readme === "string" && repository.readme.trim()) {
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "repo-readme-toggle";
    toggle.textContent = "Show README";
    toggle.setAttribute("aria-expanded", "false");
    const preview = document.createElement("div");
    preview.className = "repo-readme markdown";
    preview.hidden = true;
    preview.innerHTML = renderMarkdown(repository.readme);
    toggle.addEventListener("click", () => {
      preview.hidden = !preview.hidden;
      toggle.textContent = preview.hidden ? "Show README" : "Hide README";
      toggle.setAttribute("aria-expanded", String(!preview.hidden));
    });
    card.append(toggle, preview);
  }
  return card;
}

// ---------------------------------------------------------------------------
// Repository file viewer
// ---------------------------------------------------------------------------

const fileViewer = { token: 0, path: "", htmlUrl: "" };

function setFileLink(url) {
  if (isSafeUrl(url)) {
    elements.fileOpenLink.href = url;
    elements.fileOpenLink.hidden = false;
  } else {
    elements.fileOpenLink.hidden = true;
  }
}

function openFileModal({ path: filePath, htmlUrl }) {
  fileViewer.token++;
  fileViewer.path = filePath || "";
  fileViewer.htmlUrl = htmlUrl || "";
  elements.fileTitle.textContent = filePath || "file";
  elements.fileMeta.textContent = "";
  elements.fileError.hidden = true;
  elements.fileError.textContent = "";
  elements.fileContent.hidden = true;
  elements.fileCode.textContent = "";
  elements.fileLoading.hidden = false;
  setFileLink(htmlUrl);
  elements.fileModal.hidden = false;
}

function showFileData(file, repository) {
  elements.fileLoading.hidden = true;
  elements.fileError.hidden = true;
  elements.fileTitle.textContent = file.path || fileViewer.path || "file";
  elements.fileMeta.textContent = [formatBytes(file.size), file.truncated ? "preview truncated" : "read inside Arivu"].filter(Boolean).join(" · ");
  elements.fileCode.textContent = file.content || "(This file is empty.)";
  elements.fileContent.hidden = false;
  elements.fileContent.scrollTop = 0;
  setFileLink(file.htmlUrl || fileViewer.htmlUrl || (repository && repository.url));
}

function showFileError(message) {
  elements.fileLoading.hidden = true;
  elements.fileContent.hidden = true;
  elements.fileError.textContent = message || "Could not load this file.";
  elements.fileError.hidden = false;
}

function openFileFromData(file, repository) {
  openFileModal({ path: file.path, htmlUrl: file.htmlUrl });
  showFileData(file, repository);
}

async function openRepositoryFile(repository, entry) {
  openFileModal({ path: entry.path, htmlUrl: entry.htmlUrl });
  const token = fileViewer.token;
  try {
    const result = await requestJson("/api/repository/file", {
      url: repository.url,
      path: entry.path,
      ref: repository.ref || repository.defaultBranch || "",
    });
    if (token === fileViewer.token) showFileData(result.file, repository);
  } catch (error) {
    if (token === fileViewer.token) showFileError(error.message);
  }
}

function closeFileModal() {
  fileViewer.token++;
  elements.fileModal.hidden = true;
  elements.fileCode.textContent = "";
}

// ---------------------------------------------------------------------------
// Chat flow
// ---------------------------------------------------------------------------

function findGitHubUrl(text) {
  const match = String(text || "").match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/(?:tree|blob)\/[^\s)\]"'<>]+)?/i);
  if (!match) return null;
  let url = match[0].replace(/[.,;:!?]+$/, "");
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  return url;
}

function detectImageIntent(text, imageModeOn) {
  const value = String(text || "").trim();
  const force = Boolean(imageModeOn);
  const generation = /\b(draw|paint|illustrate|sketch)\b|உருவாக்கு|வரையவும்|வரை|டிசைன்|\b(draw|create|generate|make|design)\s+pann/i.test(value)
    || /\b(?:generate|create|make|design|render|imagine)\s+(?:me\s+|us\s+)?(?:a\s+|an\s+|some\s+|one\s+)?(?:ai\s+|hd\s+|high[- ]quality\s+|realistic\s+)?(?:images?|pictures?|photos?|illustrations?|drawings?|artwork|art|wallpapers?|posters?|logos?|portraits?)\b/i.test(value)
    || /\b(ai\s+image|ai\s+picture|image\s+generation|text\s+to\s+image)\b/i.test(value);
  const imageWords = /\b(images?|photos?|pictures?|pics?|wallpapers?|illustrations?|drawings?|posters?)\b|படம்|படங்கள்|புகைப்படம்|புகைப்படங்கள்|ஓவியம்|உருவம்|வால்பேப்பர்/i.test(value);
  const requestVerb = /\b(show|give|send|find|get|fetch|display|see|want|need|kudu|kaatu|venum|podunga|please)\b|காட்டு|கொடு|வேண்டும்/i.test(value);
  const nounOf = /\b(images?|photos?|pictures?|pics?|wallpapers?)\s+(of|for|on|showing)\b/i.test(value);
  const tanglish = /\b(padam|padangal)\b[\s\S]*\b(kudu|kaatu|venum|podunga|show|send|please)\b|\b(kudu|kaatu|venum|show|send)\b[\s\S]*\b(padam|padangal)\b/i.test(value);
  const tamilDirect = /படம்|படங்கள்|புகைப்படம்|புகைப்படங்கள்|ஓவியம்|வரை|உருவாக்கு/.test(value);
  const wanted = force || generation || nounOf || tanglish || tamilDirect || (imageWords && requestVerb);
  if (!wanted) return { wanted: false, mode: "search", query: "" };
  const mode = generation || (force && /\b(generate|create|draw|paint|design|render|illustrate|imagine)\b/i.test(value)) ? "generate" : "search";
  return { wanted: true, mode, query: value };
}

async function requestJson(path, body) {
  let response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Could not reach the Arivu server. Make sure it is running, then try again.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status}). Please try again.`);
  }
  return data;
}

async function submitMessage(text = elements.input.value.trim()) {
  const content = String(text || "").trim();
  if (!content || state.busy) return;
  if (!providerReady()) {
    const info = PROVIDERS[state.provider];
    openSettings(`Add your ${info.name} API key to chat with ${info.name}, or switch to the free tier.`);
    return;
  }
  let conversation = currentConversation();
  if (!conversation) {
    conversation = { id: createId(), title: titleFrom(content), messages: [], repository: null, updatedAt: Date.now() };
    state.conversations.unshift(conversation);
    state.activeId = conversation.id;
  }
  if (!conversation.messages.some((message) => message.role === "user")) conversation.title = titleFrom(content);
  conversation.messages.push({ role: "user", content, forceImage: state.imageMode });
  conversation.updatedAt = Date.now();
  elements.input.value = "";
  resizeInput();
  saveConversations();
  await generateReply(conversation);
}

async function generateReply(conversation) {
  if (state.busy) return;
  const lastUser = [...conversation.messages].reverse().find((message) => message.role === "user");
  if (!lastUser) return;
  state.busy = true;
  elements.typingCopy.textContent = "Thinking it through";
  render();

  const text = lastUser.content;
  const repoUrl = findGitHubUrl(text);
  const imageIntent = detectImageIntent(text, Boolean(lastUser.forceImage));
  const notices = [];
  let repository = null;
  let imageResult = null;

  try {
    if (repoUrl) elements.typingCopy.textContent = "Opening the GitHub repository";
    else if (imageIntent.wanted) elements.typingCopy.textContent = imageIntent.mode === "generate" ? "Creating your image with AI" : "Finding images for you";
    else elements.typingCopy.textContent = "Searching the web for sources";

    const repoTask = repoUrl
      ? requestJson("/api/repository", { url: repoUrl })
          .then((result) => result.repository)
          .catch((error) => {
            notices.push(`Could not open that repository: ${error.message}`);
            return null;
          })
      : Promise.resolve(null);
    const imageTask = imageIntent.wanted
      ? requestJson("/api/images", { query: imageIntent.query, mode: imageIntent.mode }).catch((error) => {
          notices.push(`Image request failed: ${error.message}`);
          return null;
        })
      : Promise.resolve(null);

    [repository, imageResult] = await Promise.all([repoTask, imageTask]);

    if (repository) conversation.repository = repository;
    const activeRepository = repoUrl ? repository : conversation.repository || null;
    if (imageResult && imageResult.notice) notices.push(imageResult.notice);

    const imageContext = [];
    if (imageResult?.generated) imageContext.push(`An AI image was generated and is displayed to the user for the prompt: "${imageResult.generated.prompt}".`);
    if (imageResult?.images?.length) {
      imageContext.push(
        `Image results are displayed inline in the chat: ${imageResult.images.slice(0, 6).map((image) => `"${image.title}"`).join(", ")}. Add one short sentence about what the user is seeing. Do not paste raw image URLs.`
      );
    }

    const history = conversation.messages
      .filter((message) => !message.error && (message.role === "user" || message.role === "assistant"))
      .slice(-14)
      .map((message) => ({ role: message.role, content: message.content }));

    elements.typingCopy.textContent = state.provider === "free" ? "Reading and writing your answer" : "Searching sources and writing your answer";
    const result = await requestJson("/api/chat", {
      provider: state.provider,
      apiKey: state.provider === "free" ? "" : currentKey(),
      messages: history,
      repository: activeRepository,
      imageContext: imageContext.join(" "),
    });
    if (result.notice) notices.push(result.notice);

    conversation.messages.push({
      role: "assistant",
      content: result.answer,
      sources: Array.isArray(result.sources) ? result.sources : [],
      images: imageResult?.images || [],
      generated: imageResult?.generated || null,
      repository,
      notices,
    });
    conversation.updatedAt = Date.now();
    saveConversations();
    state.busy = false;
    render();
    if (repository?.file && repository.file.content != null) openFileFromData(repository.file, repository);
  } catch (error) {
    conversation.messages.push({
      role: "assistant",
      content: error.message || "Something went wrong. Please try again.",
      error: true,
      retry: true,
    });
    conversation.updatedAt = Date.now();
    saveConversations();
  } finally {
    state.busy = false;
    state.imageMode = false;
    elements.imageMode.classList.remove("selected");
    elements.imageMode.setAttribute("aria-pressed", "false");
    elements.typingCopy.textContent = "Thinking it through";
    render();
    requestAnimationFrame(() => scrollToBottom(true));
  }
}

async function retryLast() {
  if (state.busy) return;
  const conversation = currentConversation();
  if (!conversation) return;
  const last = conversation.messages[conversation.messages.length - 1];
  if (!last || last.role !== "assistant" || !last.error) return;
  if (!providerReady()) {
    const info = PROVIDERS[state.provider];
    openSettings(`Add your ${info.name} API key to continue, or switch to the free tier.`);
    return;
  }
  conversation.messages.pop();
  render();
  await generateReply(conversation);
}

async function copyText(text, button) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.append(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    const original = button.textContent;
    button.textContent = "Copied";
    button.classList.add("copied");
    setTimeout(() => {
      button.textContent = original;
      button.classList.remove("copied");
    }, 1400);
  } catch {
    showToast("Could not copy to the clipboard.");
  }
}

// ---------------------------------------------------------------------------
// Settings, toast, and input helpers
// ---------------------------------------------------------------------------

function updateProviderUI() {
  const value = elements.provider.value;
  const info = PROVIDERS[value] || PROVIDERS.free;
  elements.keyGroup.hidden = !info.needsKey;
  elements.freeNote.hidden = info.needsKey;
  if (info.needsKey) {
    elements.keyHelp.innerHTML = info.help;
    elements.apiKey.placeholder = info.placeholder;
  }
}

function openSettings(message = "") {
  elements.provider.value = state.provider;
  elements.apiKey.value = state.keys[state.provider] || "";
  elements.apiKey.type = "password";
  const toggle = document.querySelector("#toggleKey");
  if (toggle) {
    toggle.textContent = "Show";
    toggle.setAttribute("aria-label", "Show API key");
  }
  elements.settingsError.textContent = message || "";
  elements.settingsError.hidden = !message;
  updateProviderUI();
  elements.settingsModal.hidden = false;
  const info = PROVIDERS[state.provider] || PROVIDERS.free;
  if (info.needsKey && !elements.apiKey.value) elements.apiKey.focus();
}

function closeSettings() {
  elements.settingsModal.hidden = true;
}

function saveSettings() {
  const provider = elements.provider.value;
  const info = PROVIDERS[provider] || PROVIDERS.free;
  const key = elements.apiKey.value.trim();
  if (info.needsKey && !key) {
    elements.settingsError.textContent = `Paste your ${info.name} API key, or choose the free tier.`;
    elements.settingsError.hidden = false;
    elements.apiKey.focus();
    return;
  }
  if (info.needsKey) state.keys[provider] = key;
  state.provider = provider;
  saveSession();
  elements.settingsModal.hidden = true;
  elements.settingsError.hidden = true;
  render();
  elements.input.focus();
  showToast(info.needsKey ? `${info.name} connected for this browser tab.` : "Using the free tier.");
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    elements.toast.hidden = true;
  }, 4200);
}

function resizeInput() {
  elements.input.style.height = "auto";
  elements.input.style.height = `${Math.min(elements.input.scrollHeight, 150)}px`;
}

function closeSidebar() {
  elements.sidebar.classList.remove("open");
  elements.sidebarScrim.classList.remove("visible");
}

// ---------------------------------------------------------------------------
// Event wiring and startup
// ---------------------------------------------------------------------------

elements.form.addEventListener("submit", (event) => {
  event.preventDefault();
  submitMessage();
});
elements.input.addEventListener("input", () => {
  resizeInput();
  elements.send.disabled = state.busy || !elements.input.value.trim();
});
elements.input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    submitMessage();
  }
});
document.querySelector("#newChat").addEventListener("click", createConversation);
document.querySelector("#openSettings").addEventListener("click", () => openSettings());
document.querySelector("#topSettings").addEventListener("click", () => openSettings());
document.querySelector("#closeSettings").addEventListener("click", closeSettings);
elements.saveSettings.addEventListener("click", saveSettings);
elements.clearKey.addEventListener("click", () => {
  const provider = elements.provider.value;
  if (PROVIDERS[provider]?.needsKey) {
    state.keys[provider] = "";
    elements.apiKey.value = "";
    saveSession();
    render();
    showToast(`${PROVIDERS[provider].name} key cleared from this browser tab.`);
  }
});
document.querySelector("#toggleKey").addEventListener("click", (event) => {
  const button = event.currentTarget;
  const showing = elements.apiKey.type === "text";
  elements.apiKey.type = showing ? "password" : "text";
  button.textContent = showing ? "Show" : "Hide";
  button.setAttribute("aria-label", showing ? "Show API key" : "Hide API key");
});
elements.provider.addEventListener("change", () => {
  const value = elements.provider.value;
  elements.apiKey.value = PROVIDERS[value]?.needsKey ? state.keys[value] || "" : "";
  elements.settingsError.hidden = true;
  updateProviderUI();
});
elements.settingsModal.addEventListener("click", (event) => {
  if (event.target === elements.settingsModal) closeSettings();
});
elements.clearKey.addEventListener("keydown", (event) => {
  if (event.key === "Enter") event.preventDefault();
});
document.querySelectorAll(".prompt-card").forEach((button) => {
  button.addEventListener("click", () => {
    elements.input.value = button.dataset.prompt || "";
    resizeInput();
    elements.send.disabled = !elements.input.value.trim();
    submitMessage();
  });
});
elements.imageMode.addEventListener("click", () => {
  state.imageMode = !state.imageMode;
  elements.imageMode.classList.toggle("selected", state.imageMode);
  elements.imageMode.setAttribute("aria-pressed", String(state.imageMode));
});
elements.lightbox.addEventListener("click", (event) => {
  if (event.target === elements.lightbox) closeLightbox();
});
document.querySelector("#closeLightbox").addEventListener("click", closeLightbox);
elements.fileModal.addEventListener("click", (event) => {
  if (event.target === elements.fileModal) closeFileModal();
});
document.querySelector("#closeFileModal").addEventListener("click", closeFileModal);
elements.messages.addEventListener("click", (event) => {
  const codeButton = event.target.closest(".copy-code");
  if (!codeButton) return;
  const code = codeButton.closest(".code-block")?.querySelector("code");
  if (code) copyText(code.textContent || "", codeButton);
});
document.querySelector("#openSidebar").addEventListener("click", () => {
  elements.sidebar.classList.add("open");
  elements.sidebarScrim.classList.add("visible");
});
document.querySelector("#closeSidebar").addEventListener("click", closeSidebar);
elements.sidebarScrim.addEventListener("click", closeSidebar);
document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    createConversation();
  }
  if (event.key === "Escape") {
    if (!elements.lightbox.hidden) closeLightbox();
    else if (!elements.fileModal.hidden) closeFileModal();
    else if (!elements.settingsModal.hidden) closeSettings();
    else closeSidebar();
  }
});

loadSession();
updateProviderUI();
render();

