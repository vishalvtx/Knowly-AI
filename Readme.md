# Knowly AI

**Ask your documents. See the page that proves it.**

Knowly is a full-stack RAG (retrieval-augmented generation) app. Upload a PDF, ask questions in plain language, and get answers that stream in live with page-level citations you can open and check against the original file.

[Live demo](#) · [API health](#) · [Report an issue](#)

> **Heads up:** The API runs on a free hosting plan that sleeps when idle. The first visit after a quiet period can take up to a minute while the server wakes. The app sends a warm-up request on page load and shows a message while it waits.

---

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [API reference](#api-reference)
- [Data model](#data-model)
- [Rate limits and quotas](#rate-limits-and-quotas)
- [Security and privacy](#security-and-privacy)
- [Deployment](#deployment)
- [Engineering decisions](#engineering-decisions)
- [Known limitations](#known-limitations)
- [Roadmap](#roadmap)
- [Development scripts](#development-scripts)
- [Credits and license](#credits-and-license)

## Features

### Documents

- Upload PDFs (up to 10 MB). Files are validated by type, size, and the real `%PDF` file header, not just the extension.
- Processing runs in the background with a live status (`processing`, `ready`, `failed`) and a clear reason when it fails.
- The original PDF is stored on Cloudinary. Each document and everything attached to it can be deleted in one action.

### Chat

- Answers stream token by token over Server-Sent Events, with a Stop button.
- Every answer cites its sources as numbered markers. Clicking one opens the exact passage and page, with an **Open page** link into the PDF.
- Answers come only from retrieved passages. When the document does not contain the answer, the app says so instead of guessing.
- Conversations are saved per document, loaded with cursor pagination, and can be cleared.
- Short follow-up questions (for example, "what about the second one?") reuse the previous question for retrieval.

### Product and safety

- JWT authentication with bcrypt-hashed passwords.
- Layered rate limits and a daily question budget that protects free-tier quotas.
- Recovery for jobs interrupted by server restarts, plus per-user resource caps.
- Security headers, a strict CORS allowlist, request size limits, startup environment validation, a real health check, and graceful shutdown.
- Responsive landing page and app, with reduced-motion support and keyboard-accessible controls.

## Screenshots

| Landing page | Document chat | Citations |
|---|---|---|
| Landing | Chat | Citations |

## How it works

### Architecture

```text
Browser (React + Vite)
        |
        | REST + SSE
        v
Express API
   |        |          |
   v        v          v
MongoDB  Cloudinary  Gemini API
Atlas    PDF storage Embeddings
   |
   +---- Atlas Vector Search

OpenRouter: free chat model
```

### 1. Ingestion: from PDF to searchable passages

```text
Upload PDF
    |
    v
Validate type, size, %PDF header, and per-user cap
    |
    v
Create document as "processing" and reply 202 immediately
    |
    v
Extract text page by page
    |
    v
Chunk each page (800 characters, 100-character overlap)
    |
    v
Within 600 passages?
    | yes                         | no
    v                             v
Embed passages with Gemini       Mark failed with a clear reason
(768 dimensions, normalized)
    |
    v
Upload original PDF to Cloudinary
    |
    v
Save passages with their vectors
    |
    v
Mark ready (only if still "processing")
```

- **Page by page:** Text is extracted per page and chunked per page, so every passage belongs to exactly one page and citations are exact.
- **Embeddings:** Passages are embedded with `gemini-embedding-001` at 768 dimensions, using the document task type, and normalized. Questions use the query task type.
- **Cheap failures first:** Extraction, chunking, and the passage cap run before any paid or rate-limited step, so a scanned or oversized PDF costs nothing.
- **Compare-and-set:** The final write only succeeds if the document is still processing, so a job that finishes after being timed out cannot revive a failed document.

### 2. Asking a question

```text
Browser
   |
   v
POST /documents/:id/chat
   |
   v
Embed the question (Gemini)
   |
   v
MongoDB Atlas Vector Search
(top 4; filtered to this user and document)
   |
   v
Best score above threshold?
   | no                              | yes
   v                                 v
Return "Couldn't find that in       Take one question from the
this document" (no model call)       daily budget
                                         |
                                         v
                              Grounded prompt + passages
                              + recent history
                                         |
                                         v
                              Chat model (OpenRouter)
                                         |
                                         v
                                  Token stream
                                         |
                                         v
                              Token events, then a done
                              event with saved message
                              and sources
```

- **Pre-filtered vector search:** Atlas `$vectorSearch` filters by user and document before ranking, so results always come from the right document and never from another user's data.
- **A gate before the model:** If the best passage scores below a threshold (default `0.77`), the server answers "not found" itself and skips the model call. This saves free-tier quota on clearly unrelated questions. It is a cost saver, not a safety mechanism: nearby off-topic questions are handled by the prompt.
- **Grounded prompt:** The system prompt allows answers only from the supplied passages, defines one exact sentence for "not in the document", requires `[n]` citations, and treats passage text as quoted data, never as instructions.
- **Citations are mapped by our code:** Passages are numbered in the prompt, the model writes `[1]`, `[2]`, and the server saves the passages in the same order. The UI maps each number to the saved page, so the model never invents page numbers.
- **History:** The last six messages are sent (old citation markers stripped, roles repaired to alternate), which keeps prompts small and focused.
- **Saved at the end:** A question and its answer are saved together, as complete, or as stopped when the user pressed Stop or the model failed mid-answer. If nothing was streamed, nothing is saved.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React (Vite), React Router, Tailwind CSS v4, axios, react-markdown, react-hot-toast |
| Backend | Node.js, Express, Mongoose, Zod, JWT, bcrypt, Multer, Helmet, express-rate-limit |
| Database | MongoDB Atlas, including Atlas Vector Search |
| File storage | Cloudinary |
| Embeddings | Google Gemini (`gemini-embedding-001`, 768 dimensions) |
| Chat model | OpenRouter, free `:free` models, OpenAI-compatible API |
| PDF and text | `pdf-parse` 1.1.1, LangChain text splitters |
| Hosting | Vercel (frontend), Render (backend) |

## Project structure

```text
Knowly-AI/
├── backend/
│   ├── src/
│   │   ├── app.js, server.js
│   │   ├── config/        env check, CORS, limits, Cloudinary, Gemini, LLM clients
│   │   ├── controllers/   auth, documents, chat, history, usage
│   │   ├── db/            database connection
│   │   ├── middleware/    auth, upload, rate limits, errors
│   │   ├── models/        user, document, chunk, chat, message, usage
│   │   ├── routes/        auth, documents, usage
│   │   ├── schemas/       Zod schemas
│   │   └── services/      pdf, chunking, embeddings, search, prompt, llm,
│   │                      chat, storage, processor, usage, maintenance
│   └── scripts/           manual verification scripts
├── frontend/
│   ├── src/
│   │   ├── api/           axios instance, REST helpers, SSE stream client
│   │   ├── components/    ui, landing, app (sidebar, chat, citations)
│   │   ├── context/       AuthContext
│   │   ├── hooks/         useDocuments, useChat, and small UI hooks
│   │   ├── pages/         Landing, AuthPage, Dashboard
│   │   └── utils/
│   └── vercel.json        SPA rewrite and security headers
└── docs/screenshots/
```

## Getting started

### Prerequisites

- Node.js 20 or newer
- A free MongoDB Atlas cluster
- A Cloudinary account
- A Google AI Studio API key (Gemini embeddings)
- An OpenRouter API key

### 1. Clone and install

```bash
git clone https://github.com/vishal-ray-00/Knowly-AI.git
cd Knowly-AI

cd backend && npm install
cd ../frontend && npm install
```

### 2. Configure the backend

```bash
cd backend
cp .env.example .env
```

Fill in `.env` (see [Environment variables](#environment-variables)). Generate a signing secret with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Use a separate development database (for example, `knowly-dev`). Never point a local server at the production database: startup recovery marks every document still processing as failed.

### 3. Create the Atlas vector index

In Atlas, create a Vector Search index named `chunk_vector_index` on the `chunks` collection of your database, using this JSON definition:

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 768,
      "similarity": "cosine"
    },
    { "type": "filter", "path": "user" },
    { "type": "filter", "path": "document" }
  ]
}
```

`numDimensions` must match the embedding size. The index takes a minute or two to build, and new passages become searchable a few seconds after they are saved.

### 4. Configure Cloudinary

In the Cloudinary dashboard, open **Settings → Security** and enable PDF and ZIP files delivery. Without it, stored PDFs return an error when opened.

### 5. Run the app

```bash
# Terminal 1
cd backend && npm run dev

# Terminal 2
cd frontend
cp .env.example .env        # VITE_API_URL=http://localhost:5000
npm run dev
```

Open `http://localhost:5173`.

## Environment variables

The server validates backend variables at startup and refuses to run with a clear list of anything missing or invalid.

### Backend (`backend/.env`)

| Variable | Required | Description |
|---|---|---|
| `MONGO_URI` | Yes | Atlas connection string, including the database name before the `?` |
| `JWT_SECRET` | Yes | At least 32 characters |
| `CLIENT_URL` or `CLIENT_URLS` | Yes | Frontend origin(s) allowed by CORS, comma separated, no trailing slash |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Yes | Cloudinary credentials |
| `CLOUDINARY_FOLDER` | No | Folder for stored PDFs (default: `knowly/documents`) |
| `GEMINI_API_KEY` | Yes | Embeddings |
| `OPENROUTER_API_KEY` (or `LLM_API_KEY`) | Yes | Chat model |
| `LLM_MODEL` | No | A model ID ending in `:free`. Free models rotate, so check the current list. |
| `LLM_BASE_URL` | No | Any OpenAI-compatible endpoint (default: OpenRouter) |
| `SEARCH_MIN_SCORE` | No | Gate threshold (default: `0.77`) |
| `CHAT_USER_DAILY_LIMIT` | No | Questions per user per UTC day (default: 10) |
| `CHAT_GLOBAL_DAILY_LIMIT` | No | App-wide questions per UTC day (default: 40) |
| `MAX_DOCUMENTS_PER_USER` | No | Default: 8 |
| `MAX_CHUNKS_PER_DOCUMENT` | No | Default: 600 |
| `TRUST_PROXY` | Production | Number of proxy hops to trust. Use `1` on Render, and leave empty locally. |
| `NODE_ENV` | Production | Set to `production` in production. |
| `PORT` | No | Provided by the host in production |

### Frontend (`frontend/.env`)

| Variable | Description |
|---|---|
| `VITE_API_URL` | Backend origin, with no trailing slash and no `/api`. Baked in at build time. |

## API reference

All responses use the following shape:

```json
{
  "success": true,
  "message": "Optional message"
}
```

Authenticated routes need `Authorization: Bearer <token>`.

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Health check. Returns 503 if the database is not connected. |
| `POST` | `/api/auth/register` | Create an account. Body: `name`, `email`, `password`. Returns a token and user. |
| `POST` | `/api/auth/login` | Sign in. Body: `email`, `password`. |
| `GET` | `/api/auth/me` | The current user. |
| `POST` | `/api/documents/upload` | Multipart upload, field `file` (PDF, up to 10 MB). Returns 202 and the document. |
| `GET` | `/api/documents` | List your documents, newest first. |
| `GET` | `/api/documents/:id` | One document (also used for status polling). |
| `DELETE` | `/api/documents/:id` | Delete a document, its passages, its chat, and the stored file. |
| `POST` | `/api/documents/:id/chat` | Ask a question. Body: `question` (3 to 500 characters). Responds as an SSE stream. |
| `GET` | `/api/documents/:id/messages` | Saved conversation. Query: `limit` (1 to 50), `before` (cursor). |
| `DELETE` | `/api/documents/:id/messages` | Clear the conversation. |
| `GET` | `/api/usage/chat` | Your questions used and remaining today. |

### Chat stream events

Token event:

```text
data: {"type":"token","text":"Four conditions"}
```

Completion event:

```text
data: {"type":"done","message":{"id":"...","role":"assistant","content":"...","sources":[{"pageNumber":14,"chunkIndex":31,"text":"...","score":0.84}],"status":"complete","createdAt":"..."}}
```

An error event (`{"type":"error","message":"..."}`) is sent if something fails after the stream has started. Problems detected before streaming use normal status codes.

### Status codes

| Code | Meaning |
|---|---|
| `400` | Validation failed (bad body, bad file, bad cursor) |
| `401` | Missing or invalid token |
| `403` | Document limit reached (`DOCUMENT_LIMIT`) |
| `404` | Not found, or not yours (the two are deliberately indistinguishable) |
| `409` | Document not ready yet, or still processing |
| `413` | Request body too large |
| `429` | Rate limited (`RATE_LIMITED`), daily limit (`DAILY_LIMIT`), or app-wide budget (`BUDGET_EXHAUSTED`), with `Retry-After` |
| `503` | The AI service is busy |

## Data model

| Collection | Purpose | Notable fields and indexes |
|---|---|---|
| `users` | Accounts | `email` (unique), hashed password (excluded from queries by default) |
| `documents` | One record per PDF | `user`, `status`, `pageCount`, `chunkCount`, `fileUrl`, `publicId`, `errorMessage` |
| `chunks` | Passages with vectors | `document`, `user`, `text`, `pageNumber`, `chunkIndex`, `embedding` (768 numbers, hidden by default) |
| `chats` | One conversation per user and document | Unique index on (`user`, `document`) |
| `messages` | Questions and answers | `role`, `content`, `sources` (a snapshot of the cited passages), `status` |
| `usages` | Daily budget counters | Unique key, TTL index that deletes old counters automatically |

`user` is stored on passages and messages as well as on their parents, so every query and the vector search can filter by owner directly.

## Rate limits and quotas

| Limit | Value | Keyed by | Storage |
|---|---:|---|---|
| All API requests | 600 per 5 minutes | IP | Memory |
| Failed sign-ins | 10 per 15 minutes | IP | Memory |
| Account creation | 5 per hour | IP | Memory |
| Uploads | 6 per hour | User | Memory |
| Questions (burst) | 6 per minute | User | Memory |
| Questions (daily) | 10 per UTC day | User | MongoDB |
| Questions (app-wide) | 40 per UTC day | All users | MongoDB |

- The daily budget uses the UTC calendar day so it resets together with the free chat model's own daily counter.
- A question costs budget only when the model is actually called. Answers from the "not found" gate are free.
- Counters are updated with a single atomic conditional increment, so simultaneous requests cannot exceed a limit. If the app-wide budget refuses a question, the user's slot is given back.
- **Resource caps:** 8 documents per user (failed ones do not count) and 600 passages per document.

## Security and privacy

- Passwords are hashed with bcrypt. Tokens are signed JWTs that expire after 7 days.
- Every document, chat, and message query is scoped to the authenticated user. Another user's resource returns 404, never 403, so IDs cannot be probed.
- Input is validated with Zod and with real file checks. Query parameters and IDs are validated before use.
- Helmet security headers, a strict CORS allowlist, a 10 KB JSON body limit, and limits on upload size, file count, and field count.
- Model output is rendered with react-markdown (no raw HTML), and images in answers are disabled so a malicious document cannot use them to leak text through a URL.
- Startup fails fast on missing or weak configuration (for example, a `JWT_SECRET` shorter than 32 characters).
- Graceful shutdown on `SIGTERM` lets in-flight requests finish.

### Privacy notes

- Passages retrieved for a question are sent to a third-party model provider. Free model endpoints are served by providers with their own data policies, so do not upload confidential documents.
- Stored PDFs have unguessable URLs but are not access-controlled: anyone holding a link can open the file.

## Deployment

| Part | Host | Settings |
|---|---|---|
| Backend | Render (free web service) | Root directory `backend`, build `npm ci --omit=dev`, start `npm start`, health check path `/api/health` |
| Frontend | Vercel | Root directory `frontend`, Vite preset, env `VITE_API_URL` |
| Database | MongoDB Atlas (free M0) | A separate production database and a limited database user |

### Deployment steps

1. **Atlas:** Create a production database and a user limited to it, create the vector index (as above), and allow Render's outbound IP ranges in Network Access.
2. **Render:** Create the service with the settings above and add the backend environment variables. Set `TRUST_PROXY=1` and `NODE_ENV=production`, and use production-only secrets and API keys.
3. **Vercel:** Import the repo with root directory `frontend` and set `VITE_API_URL` to the Render address. `vercel.json` rewrites every path to `index.html` so deep links such as `/app` survive a refresh.
4. **CORS:** Set `CLIENT_URL` on Render to the exact Vercel address, then let it redeploy.

**Free-tier behavior:** The backend sleeps after 15 minutes without traffic and takes about a minute to wake, can be restarted at any time, and has no persistent disk (all files live on Cloudinary). The frontend sends a warm-up request on load, retries idle GET requests a few times, and shows a "waking up the server" message.

## Engineering decisions

| Decision | Why | Trade-off |
|---|---|---|
| Chunk each page separately | Every passage has one exact page, so citations are reliable | Text that crosses a page break is split |
| SSE instead of WebSockets | One-way streaming over plain HTTP, normal auth headers, cancelling is just aborting the request | Read with fetch streams because EventSource cannot POST |
| Background processing without a queue | No extra infrastructure on a free tier | Interrupted jobs are failed and cleaned up on restart, not resumed |
| Daily budget in MongoDB | Survives restarts and matches the provider's UTC reset | One extra database write per model call |
| Gate before the model call | Saves quota on clearly unrelated questions | Threshold tuned on one document, so it needs re-tuning if the embedding model changes |
| Citation numbers mapped by our code | The model cannot invent a wrong page | A citation shows where to look, not proof that the passage supports the claim |
| No automatic retries on LLM calls | Failed attempts still count against free-model quotas | Transient failures surface to the user immediately |
| Save a turn only when it finishes (or is stopped) | No orphan questions after failures | A turn is lost if the server is killed mid-answer |
| Token in localStorage | Simple with a separate frontend and API, and no CSRF exposure | Readable by script if an XSS bug ever exists |

## Known limitations

- Scanned PDFs are not supported. A PDF needs selectable text (no OCR).
- Page numbers are PDF page numbers, not the numbers printed on the pages.
- Multi-column layouts and tables may extract in a confusing order.
- Retrieval quality has not been formally evaluated. The `0.77` gate threshold was tuned on a single sample document.
- Free-tier quotas are small: the free chat model allows only a few dozen requests per day across the whole app, and embedding calls are rate limited.
- Answers can still contain mistakes. Citations let you verify them, and prompt injection from documents is mitigated, not solved.
- Rate-limit counters for short windows live in memory, so they reset when the server restarts, and sign-in limits are per IP only.
- An answer streaming during a deploy can be cut off.
- No email verification, password reset, or two-factor authentication. The password rule is a 6-character minimum, and tokens cannot be revoked before they expire.
- Single-instance assumptions: startup recovery treats any processing document as abandoned.

## Roadmap

- A hand-written evaluation set (hit rate against keyword and random baselines, and a chunk-size comparison)
- Hybrid search (keyword plus vector) and reranking
- OCR for scanned PDFs
- A persistent job queue for processing, and Redis-backed rate limits
- Query rewriting for follow-up questions
- httpOnly cookie sessions with refresh tokens, email verification, and password reset
- Multi-document chat

## Development scripts

### Backend

```bash
npm run dev      # nodemon
npm start        # production start
npm run lint
```

### Frontend

```bash
npm run dev
npm run build
npm run lint
```

`backend/scripts/` holds manual verification scripts used during development (for example, rate limits, usage budgets, stuck-job recovery, hardening checks, prompt building, and a streaming chat client). Run them from the backend folder so environment variables load.

**Code style:** Prettier (4 spaces, double quotes, semicolons) and ESLint, with files named `name.role.js`.

## Credits and license

Built by [@vishal-ray-00](https://github.com/vishal-ray-00).

The landing page's visual style was inspired by a reference SaaS site. All code, copy, branding, and components in this repository are original.

Released under the MIT License. See `LICENSE`.
