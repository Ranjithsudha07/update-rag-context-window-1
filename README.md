# Arivu

Arivu is a lightweight AI chat workspace that works **without any API key**. Ask anything and get an answer grounded in live web sources, see images displayed right inside the chat, and open public GitHub repositories and their files without leaving the conversation.

## Run locally

Requires Node.js 18 or newer (no npm dependencies).

```powershell
node server.js
```

(or `npm start`)

Then open [http://localhost:3000](http://localhost:3000). The app starts on the **Free tier**, so you can chat immediately.

## How the free tier works

- Every question is sent with live web results (DuckDuckGo, Wikipedia and Google News fallbacks) so the answer can cite 3–4 real references.
- The answer is written by a free public AI service. When that service is busy or rate-limited (it allows roughly one reply every 45 seconds per network), Arivu falls back to a grounded answer assembled from the live web results, and shows a short notice explaining that.
- Simple messages (greetings, arithmetic, today's date) are answered locally and never need a network call.

For faster, unlimited and longer conversational answers, add your own key:

1. Open **Settings** (top right).
2. Choose **OpenAI · GPT** or **Anthropic · Claude** and paste the key.
3. The key is kept only in this browser tab (`sessionStorage`) and is sent only to that provider with each request. The Arivu server never stores it.

## What it can do

- Answer questions like ChatGPT/Claude, with Markdown, lists, tables and syntax-highlighted code blocks.
- Show **3–4 reference cards** for factual questions, merged from provider-native citations and live web search.
- Display images **inline** (never just a raw link):
  - Wikimedia Commons image search with an in-app lightbox.
  - AI image generation for prompts like “generate an image of a lighthouse at sunset”, with automatic fallback to related Commons images if generation is unavailable.
- Paste a public `github.com/owner/repository` link (also `git@github.com:...` or `/tree/...` / `/blob/...` paths) to get a repository card with description, language, stars, license, file list and README preview.
- Click any file in the repository card to read it in an in-app file viewer. Pasting a `blob` link opens that file automatically.
- Keep conversations in `localStorage` and the chosen provider/key in `sessionStorage`. Ctrl/Cmd+K starts a new conversation.
- Image search, repository inspection and the web-source fallback do **not** require an AI API key.

## Optional environment variables

| Variable | Purpose |
| --- | --- |
| `PORT` | Server port (default `3000`). |
| `OPENAI_MODEL` | OpenAI model (default `gpt-4.1-mini`). |
| `ANTHROPIC_MODEL` | Claude model (default `claude-sonnet-4-5`). |
| `POLLINATIONS_API_KEY` | Optional key for the free AI/image service, unlocks higher limits. |
| `POLLINATIONS_MODEL` | Optional text model override for that service. |
| `AIRFORCE_MODEL` | Optional secondary free-text model (default `kimi-k2.7-code`). |
| `GITHUB_TOKEN` | Optional token to raise GitHub API limits (60 requests/hour without one). |

## Limits and privacy

- The free AI service is shared and can be busy; the built-in live-web fallback keeps answers and references working.
- Generated images are cached in memory for about 30 minutes and are served from this server; older images may need to be regenerated.
- Only public GitHub repositories are supported. Repository content is treated as untrusted data.
- Your conversations are stored only in your browser. Deleting them in the sidebar removes them from this browser.
