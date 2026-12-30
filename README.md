# DocuMind

**Learn anywhere. Stay offline.**

Turn a lecture PDF into a practice quiz, paste a screenshot of a problem, or ask how a diagram relates to your notes. DocuMind runs the AI on your computer and saves your study sessions locally.

[Windows releases](https://github.com/shoum217-cpu/DocuMind/releases) · [Installation](#install-on-windows) · [First study session](#first-study-session) · [Run from source](#quick-start) · [Architecture](#architecture) · [API](#api) · [Troubleshooting](#troubleshooting)

## Install on Windows

**Windows x64 · v1.0.0-rc.1 · Release candidate**

1. Open [GitHub Releases](https://github.com/shoum217-cpu/DocuMind/releases). When the release candidate is available, select **DocuMind-Setup.exe** under **Assets**. The source archives are for developers. This test build is unsigned.
2. Run the installer and launch DocuMind. The first-time wizard checks for MongoDB, Ollama and the required models. If everything is ready, the app can skip the wizard.
3. Follow the prompts to install missing components. MongoDB stores your workspace and Ollama runs the models. You don't need Node.js, a terminal or a manually created database.
4. Download the chat and document models (about 2.8 GB combined). Add the optional vision model (about 3.2 GB more) to study screenshots. These estimates exclude the app and supporting software.
5. Create a local account or sign in on the same computer. Open **Settings → System & AI Models** to check services or add vision later.

**When do I need internet?** Connect for installation and any missing downloads. After setup, keep MongoDB and Ollama running locally to study offline. The installed app starts its own backend.

**Where does my work go?** With the default configuration, each computer has its own database and files. Creating an account on another computer does not sync your chats. See [Data and backups](#data-and-backups) before moving devices.

## What you can do

| Start with | Try asking |
| --- | --- |
| A topic | “Explain recursion using a stack of function calls.” |
| A searchable PDF | “Use only this chapter to make five flashcards.” |
| A screenshot | “Read this equation and explain the first step.” |
| A PDF and a screenshot | “Which formula in my notes applies to this problem? Show the substitution.” |

Paste a screenshot with **Ctrl+V**, drag it into chat or use the **+** menu. Stop a response, retry a question, pin a conversation or save a useful explanation under **Study Materials**.

## Choose a branch

| Source | Purpose |
| --- | --- |
| [main](https://github.com/shoum217-cpu/DocuMind/tree/main) | Browser development with React and Vite |
| [feature/desktop-app](https://github.com/shoum217-cpu/DocuMind/tree/feature/desktop-app) | Electron development |
| [feature/desktop-packaging](https://github.com/shoum217-cpu/DocuMind/tree/feature/desktop-packaging) | Windows setup wizard, desktop development and installer builds |

## First study session

1. Choose a PDF with selectable text. Attach it with the **+** button and wait for processing to finish.
2. Ask a specific question, such as “What are the three main arguments in this chapter? Use only the PDF.”
3. Follow up with “Explain the second argument using a practical example.”
4. Try “Create five multiple-choice questions. Put the answer key at the end so I can test myself.”
5. Use **Copy** to copy a reply, or open its **⋯** menu and choose **Retry** to ask the original question again.
6. Save a useful answer under **Study Materials** and reopen the conversation from **Chat History**.

For a strict reading of the source, include **“Use only the PDF”** in your question. Otherwise, DocuMind may add a section titled **General Explanation (Outside the Document)**. Verify important facts and calculations against the source, especially when an answer draws on selected passages.

### Try a study workflow

Suppose you attach a chapter about database normalization. Start with a question you can verify against the text, then ask for progressively more active practice.

| Goal | Prompt |
| --- | --- |
| Understand | “Using only this chapter, explain why repeated data can cause update anomalies.” |
| Compare | “Compare 1NF, 2NF and 3NF in a table. Indicate which forms the chapter actually covers.” |
| Apply | “Give me a small example table that violates 2NF. Label any example you create yourself.” |
| Revise | “Turn the definitions into six flashcards. Put one idea on each card.” |
| Test yourself | “Ask one question at a time. Wait for my answer before showing the explanation.” |
| Check evidence | “Which of your claims are directly supported by the attached text? Quote a short supporting phrase for each.” |

**When a reply misses something**, name the chapter, term or example you want. This changes which passages the app searches for. Retry repeats the question, so it may return a similar answer if the same evidence is supplied.

## Quick start

### Run from source

The following commands target the Windows packaging branch. For a fresh checkout, run

```sh
git clone --branch feature/desktop-packaging https://github.com/shoum217-cpu/DocuMind.git
cd DocuMind
```

### Local development services

| Component | Default location | When it is needed |
| --- | --- | --- |
| React app (Browser or Electron renderer) | [localhost:5173](http://localhost:5173) | Browser tab (`npm run dev`) or Electron window (`npm run desktop:dev`) |
| Express API | [localhost:5000](http://localhost:5000/api/health) | Sign-in, PDF/image access, chat history and AI requests |
| MongoDB | `127.0.0.1:27017` | Stores accounts, document text, embeddings, image metadata, chats and saved materials |
| Ollama | `127.0.0.1:11434` | Creates embeddings, answers text/PDF questions and analyzes images |

**First installation** needs internet access for dependencies and model downloads. **Later sessions** only require the installed software, local services and saved model files. You can close the internet connection while keeping the local network interfaces active. Opening a previously cached browser tab alone will not start these services.



### 1. Install prerequisites

Use [Node.js with npm](https://nodejs.org/), [MongoDB Community Server](https://www.mongodb.com/try/download/community) and [Ollama](https://ollama.com/download). Use **Node.js 22 LTS** (use a recent 22.x release compatible with both package manifests) for the frontend and backend dependencies. Start MongoDB locally and open Ollama.

From the repository root, install both sets of dependencies and download the models once.

```sh
npm ci
npm ci --prefix server
ollama pull qwen3:4b-instruct-2507-q4_K_M
ollama pull nomic-embed-text
ollama list
```

For image support, also run `ollama pull qwen2.5vl:3b`. If the Ollama app is not already running, start `ollama serve` in a separate terminal. (The older `qwen3:4b` tag is only needed if you intentionally roll back `LLM_MODEL`.)

Run `node --version` and `npm --version` in the same terminal you use to start the app. The two `npm ci` commands expect a matching lockfile in each package directory and replace that directory's installed dependencies. If a lockfile is missing, run `npm install` in the affected directory and review the generated lockfile.

| Model | Used for | When it runs |
| --- | --- | --- |
| `nomic-embed-text` | Calculates vectors for comparing text | During PDF indexing and passage search |
| `qwen3:4b-instruct-2507-q4_K_M` | Writes general answers, PDF explanations and study material (non-thinking instruct model) | When generating text or document responses |
| `qwen2.5vl:3b` | Understands attached images and combined image + PDF questions | When images are attached (Vision / Hybrid modes) |

A short document can go directly into the answer prompt. It still goes through indexing during upload.

### 2. Configure the backend

Create `server/.env`. Generate a private signing secret with Node.js and paste the output in place of the placeholder.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

```dotenv
PORT=5000
OLLAMA_URL=http://127.0.0.1:11434
LLM_MODEL=qwen3:4b-instruct-2507-q4_K_M
VISION_MODEL=qwen2.5vl:3b
EMBEDDING_MODEL=nomic-embed-text
AI_PRELOAD=true
JWT_SECRET=replace_with_generated_value
JWT_EXPIRES_IN=30d
MONGO_URI=mongodb://127.0.0.1:27017/DocuMind
```

`MONGO_URI` is the database setting read by the server. If you already have a local DocuMind database, keep its existing URI. Both JWT settings are required at startup.

Use loopback addresses for MongoDB and Ollama to keep those connections on this machine. Do not commit `server/.env`, personal PDFs, chat images, profile images, or database backups. Use synthetic PDFs when sharing examples.

| Variable | Purpose |
| --- | --- |
| `PORT` | Express listening port. Keep the frontend API address aligned if you change it. |
| `OLLAMA_URL` | Base address only. The server appends paths such as `/api/chat` and `/api/embed`. |
| `LLM_MODEL` | Local generation model tag shown by `ollama list`. |
| `VISION_MODEL` | Local multimodal vision model tag used when images are attached. |
| `EMBEDDING_MODEL` | Vector model used for both indexed text and search queries. |
| `AI_PRELOAD` | Optional (`true`/`false`). Warms up the local LLM asynchronously at startup to reduce first-message latency. |
| `JWT_SECRET` | Private signing key. Changing it invalidates existing tokens. |
| `JWT_EXPIRES_IN` | Token lifetime. The example sets 30 days. |
| `MONGO_URI` | MongoDB connection string, including the database name. |

Restart Express after changing `server/.env`. Keep backend secrets out of the frontend configuration.

### 3. Run DocuMind

From the repository root, ensure the PDF upload directory exists. The command works in PowerShell and Unix shells and does not replace existing files.

```sh
node -e "require('node:fs').mkdirSync('server/uploads', { recursive: true })"
```

DocuMind supports **two development modes** from the same codebase:

#### Option A — Electron desktop mode (single command)

Starts the Express backend, the Vite dev server and the Electron desktop window together:

```sh
npm run desktop:dev
```

In Electron mode, native application-wide zoom (`Ctrl/Cmd +`, `Ctrl/Cmd -`, `Ctrl/Cmd 0`, `Ctrl/Cmd + Scroll`) is handled via Electron's `webContents.setZoomFactor` IPC bridge.

#### Option B — Browser development mode (two terminals)

Open two terminals in the repository root. Start the backend from `server/` so it reads `server/.env`.

**Terminal 1 — Express**

```sh
cd server
npm start
```

**Terminal 2 — Vite**

```sh
npm run dev
```

Visit [DocuMind](http://localhost:5173/) and create a local account. A signed-out visit to the workspace should redirect to [Sign in](http://localhost:5173/login).

In browser mode, Electron-only APIs are safely disabled, native browser zoom shortcuts remain untouched, and desktop-only shortcut entries are hidden from Settings → Keyboard Shortcuts.

#### Verify services

Open [API health](http://localhost:5000/api/health) to confirm that `status` is `OK` and both `database` and `ollama` are `connected`. This endpoint checks service availability. An `OK` response does not verify that all models are installed. Confirm the tags with `ollama list`, then test a general question, a PDF question and an image question.

### 4. Start again after a reboot

Start MongoDB and Ollama, then run either `npm run desktop:dev` (Electron) or the two terminal commands above (Browser). You can skip installing packages, pulling models and generating a signing key. If Vite selects a different port, use the local address printed in its terminal.

To stop the development servers, press **Ctrl+C** in the project terminal(s). MongoDB and Ollama may continue running as separate background services.

### Build the Windows installer

Close any running copy of DocuMind before packaging. Run these commands from the repository root as needed.

| Command | Result |
| --- | --- |
| `npm run desktop:setup-preview` | Preview the first-time wizard with simulated dependencies |
| `node scripts/test-setup-wizard.cjs` | Run the setup simulations |
| `npm run desktop:pack` | Build the unpacked app in `release/win-unpacked/` |
| `npm run desktop:dist` | Build the Windows installer at `release/DocuMind-Setup.exe` |

Test the installer on a clean Windows machine before distributing it. Keep the unpacked executable with its runtime files. Share the installer as a release asset.

## Architecture

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Interface | React 19, Vite, React Router, plain CSS | Workspace, authentication, PDF viewing and chat |
| API | Node.js, Express, Multer | Requests, file uploads and local AI calls |
| Accounts | JWT, bcryptjs | Session verification and password hashing |
| Storage | MongoDB, Mongoose, local filesystem | Records, extracted text, embeddings and PDF files |
| Text extraction | pdf-parse | Reads the PDF text layer |
| Embeddings | nomic-embed-text via Ollama | Represents questions and passages as vectors |
| Answer generation | qwen3:4b-instruct-2507-q4_K_M via Ollama | Writes general and document-grounded answers (streaming NDJSON supported) |
| Vision / Hybrid | qwen2.5vl:3b via Ollama | Analyzes attached images and combined image + PDF prompts |

### Authentication and ownership

After login, the client sends the JWT with each protected request. Authentication middleware verifies the token and exposes the account ID as `req.user.userId`. The chat routes use that ID to assign or check ownership.

```mermaid
flowchart TD
    A["User logs in"] --> B["Server issues a JWT"]
    B --> C["Middleware verifies JWT on protected requests"]
    C -->|Invalid or missing| X["401 Unauthorized"]
    C -->|Valid| D["req.user.userId available"]
    D --> E["GET / PATCH / DELETE chats"]
    D --> F["POST a new chat"]
    E --> G["Filter by owner and check access"]
    F --> H["Save authenticated userId as owner"]
    G -->|Authorized| I["Private user chat workspace"]
    H --> I
    style G fill:#123321,stroke:#22c55e,color:#fff
    style H fill:#152b49,stroke:#60a5fa,color:#fff
```

The same ownership rule applies to documents, chunks and study materials. A document ID alone does not grant access. The server checks referenced documents and chats against the authenticated account. Upload authentication runs before Multer processes a PDF.

### From PDF to searchable passages

On upload, `extractPDF.js` reads the text and the server stores it in `Document.extractedText`. The default `chunkText.js` settings split the text into 1,000-character passages with a 200-character overlap. These sizes are measured in **characters**, not model tokens.

`generateEmbedding.js` sends each passage to the local embedding model. MongoDB stores its vector alongside the text, `chunkIndex`, `documentId` and `userId`. The original PDF stays in the server's upload directory.

### How DocuMind answers a question

DocuMind uses retrieval-augmented generation (RAG). The server supplies relevant text to the language model with the question. The full-text path lets a short PDF fit into one request without a separate passage search.

```mermaid
flowchart TD
    A["User asks a question"] --> B["answerQuestion.js processes the question"]
    B --> C["Verify ownership of selected PDFs"]
    C --> D{"Does the extracted text fit?"}
    D -->|Yes| E["Use complete extracted text"]
    D -->|No| F["searchChunks.js looks for relevant passages"]
    F --> G[("MongoDB · Chunks filtered by userId and documentId")]
    G --> H["Rank passages and select relevant user-owned chunks"]
    H --> I["Build prompt with evidence and recent history"]
    E --> I
    I --> J["Ollama generates the answer"]
    style H fill:#123321,stroke:#22c55e,color:#fff
```

The retrieval path combines cosine similarity with keyword matches and can include adjacent chunks. For broad questions, the answer builder can also sample different parts of a document. A summary based on selected passages can miss details. Ask about individual sections for closer coverage.

### Worked example — finding a fact in a lab manual

Imagine a PDF contains the sentence “The Cedar Lab sample is stored in cabinet B4.” A student asks “Where do we keep the Cedar Lab sample?”

1. Express verifies the session. The server looks up the selected document using its ID and the authenticated user's ID.
2. If the extracted text fits, the language model receives the whole text. Otherwise, the search utility embeds the question and compares it with stored passages. The words *Cedar* and *Lab* also help rank exact matches.
3. The answer builder combines the evidence, recent conversation and question. Ollama can then answer **Cabinet B4**.
4. A follow-up such as “Who has the key?” should identify a gap if the manual gives no key holder. A plausible name would still be an unsupported answer.
5. The client can store the exchange as chat messages. Saving a flashcard creates a separate study material record.

## Code map

Paths are relative to the repository root. Start with the row closest to the behavior you want to change.

| Path | Responsibility |
| --- | --- |
| `src/App.jsx` | Routes and workspace layout |
| `src/pages/Login.jsx`, `src/pages/Signup.jsx` | Account forms and validation |
| `src/components/auth/`, `src/styles/auth.css` | Shared authentication UI and styling |
| `server/src/server.js` | Express startup, middleware, upload processing and API routes |
| `server/src/config/db.js` | MongoDB connection |
| `server/src/middleware/authMiddleware.js` | Token verification and authenticated request identity |
| `server/src/models/` | Mongoose schemas and ownership fields |
| `server/src/utils/extractPDF.js` | Extracts PDF text and releases the parser |
| `server/src/utils/chunkText.js` | Splits text into overlapping passages |
| `server/src/utils/generateEmbedding.js` | Calls Ollama's embedding endpoint |
| `server/src/utils/cosineSimilarity.js` | Compares vectors of equal dimensions |
| `server/src/utils/searchChunks.js` | Filters passages by account and document, then ranks candidates |
| `server/src/utils/answerQuestion.js` | Selects evidence, budgets context and handles generation and continuation |

### Data model

| Model | Stores | Relationship |
| --- | --- | --- |
| `User` | Login identity and password hash | Owns workspace records through `userId` |
| `Document` | Original name, file path, size, extracted text and upload date | One uploaded PDF can have many chunks |
| `Chunk` | Passage text, embedding and sequence index | References both user and document |
| `Chat` | Title, messages, pin state, timestamps and document IDs | A conversation may reference several PDFs |
| `StudyMaterial` | Title, category, generated content and source references | Can point back to a chat and its documents |

A chat's full saved history can outgrow the model's context. Only a selection of recent messages is sent with each question. An older message can remain visible in the interface even when the model has no access to it.

## API

The default API base URL is `http://localhost:5000`. Health, registration and login are public. Send `Authorization: Bearer <token>` on protected requests.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Report database and Ollama connectivity |
| POST | `/api/auth/register` | Create a local account |
| POST | `/api/auth/login` | Sign in with `login` and `password` |
| GET | `/api/users/me` | Retrieve the current profile |
| GET, PUT, DELETE | `/api/users/me/avatar` | Read, update or remove the avatar |
| POST | `/api/documents/upload` | Upload a PDF as multipart field `file` |
| GET | `/api/documents` | List the account's documents |
| GET | `/api/documents/:id/file` | Read a protected PDF |
| DELETE | `/api/documents/:id` | Delete an owned document |
| POST | `/api/ai/ask` | Ask a question (General, Document, Vision or Hybrid mode) |
| POST | `/api/ai/ask/stream` | Stream an answer as NDJSON events (supports cancellation) |
| POST | `/api/ai/chat` | Send a direct prompt to Ollama |
| POST | `/api/images/upload` | Upload a chat image as multipart field `image` or `file` |
| GET | `/api/images/:id/file` | Read an authenticated chat image |
| DELETE | `/api/images/:id` | Delete an owned chat image |
| GET, POST | `/api/chats` | List or create chats |
| PATCH, DELETE | `/api/chats/:id` | Update or delete an owned chat |
| GET, POST | `/api/study-materials` | List or save study materials |
| DELETE | `/api/study-materials/:id` | Delete saved material |

### Example document question

Send this JSON to `POST /api/ai/ask` with the bearer header and `Content-Type: application/json`. Replace the example ID with an ID from your own document list.

```json
{
  "question": "Explain the main idea in three bullet points using only this PDF.",
  "history": [],
  "documentIds": ["507f1f77bcf86cd799439011"]
}
```

The response contains the Markdown answer in `answer`. For follow-ups, supply previous user and assistant messages as objects with `role` and `content`. Send the current question once in `question`.

### Reproduce a PDF question in Postman

Use a disposable local account and a synthetic PDF. Set a Postman variable named `baseUrl` to `http://localhost:5000`. Keep the token in a private local variable and avoid exporting its value.

1. **Register** with `POST {{baseUrl}}/api/auth/register`. Supply `username` and a password of at least eight characters. Email is optional. Registration returns a user record.
2. **Sign in** with `POST {{baseUrl}}/api/auth/login`. Use the JSON below, replacing the password placeholder. Copy the response's `token` value into the Bearer Token field for the remaining requests.

```json
{
  "login": "cedar_student",
  "password": "<your local test password>"
}
```

3. **Upload** with `POST {{baseUrl}}/api/documents/upload`. Choose **Body → form-data**, set the key to `file`, select **File** as its type and attach the PDF. Let Postman set the multipart boundary. Read `document._id` and `totalChunks` from the response.
4. **Ask** with `POST {{baseUrl}}/api/ai/ask`. Use the example above with the returned ID. For the Cedar Lab example, change the question to “Where is the Cedar Lab sample stored?”
5. **Save** with `POST {{baseUrl}}/api/chats`. Supply the real document ID and the answer from step 4. The following example shows the expected shape of the request.

```json
{
  "title": "Cedar Lab review",
  "documentIds": ["507f1f77bcf86cd799439011"],
  "messages": [
    { "id": "q1", "role": "user", "content": "Where is the Cedar Lab sample stored?" },
    { "id": "a1", "role": "assistant", "content": "Cabinet B4." }
  ]
}
```

6. **Verify** with `GET {{baseUrl}}/api/chats`. Check that the saved title and both messages appear. Sign in as another test account and repeat the list request. The first account's chat should be absent.

### Choosing an AI endpoint

| | Document Q&A | Direct chat |
| --- | --- | --- |
| Route | `POST /api/ai/ask` | `POST /api/ai/chat` |
| Input | `question`, `history`, `documentIds` | `prompt` |
| Output field | `answer` | `reply` |
| Evidence | Selected PDFs owned by the user | Prompt text only |

Use the document route to answer questions about an upload. Neither generation route replaces the separate chat save operation.

## Performance

### Reading the local model output

Run `ollama list` to see installed models and `ollama ps` during a question to see which models are loaded. Check the processor and context columns before changing settings.

- **Slow first answer** can reflect model loading. Compare two requests in the same session before adjusting the model.
- **Slow upload** can reflect the number of passages. The upload loop requests one embedding per chunk, so long PDFs take more calls.
- **Incomplete answer** can mean missing evidence or an output limit. Check the generation log for `done_reason` or the printed completion reason. A length stop points to generation limits. A normal stop with missing facts calls for checking the retrieved text first.
- **Memory pressure** can increase with larger context settings. Test one change at a time with the same document and question.

### Understanding the answer budget

The expanded Q&A configuration requests an 8,192-token context and up to 2,048 generated tokens per call. Instructions, recent messages, the question and document evidence share the remaining space. The code estimates token usage from text size, so the exact amount of evidence varies with language and formatting.

A length stop can trigger one continuation attempt. That second request takes additional time and may still leave an answer unfinished. A higher output limit alone cannot recover a paragraph that was never retrieved.

## Data and backups

Local accounts control access through the app. Someone with direct access to the database or files may still be able to read them. For the installed Windows app, include the DocuMind user data folder under `%APPDATA%` and any custom storage paths. The `server/uploads/` path below applies to development.

Back up both MongoDB and the files it references before moving machines or changing ownership records.

1. Pause uploads and edits. Record the database name and model tags.
2. Back up the local database using your MongoDB backup tool. Keep the database backup private because it includes extracted text, messages and account records.
3. Copy `server/uploads/` and any separate avatar storage directory. Preserve relative paths so document records can still locate their PDFs.
4. Keep the backend environment settings in a separate protected location. Restore into a test location first and verify that a PDF opens, its chat loads and a saved study item is readable.

**Index changes.** Changing the generation model affects future answers. Changing the embedding model can make existing vectors incompatible with new queries, even when the vectors have the same length. Rebuild the passage index with one consistent embedding model before relying on retrieval. Chunk-size changes also require reprocessing existing PDFs to affect old passages.

**Legacy records.** Documents created before account ownership was introduced may have no `userId`. Back them up and identify the intended owner before assigning any records. Check related chunks, chats and study materials together. Never assign every unowned record to the first user who signs in.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Server exits at startup | Run it from `server/` and confirm both JWT variables are set in `.env`. |
| Health reports `DEGRADED` | Inspect the database and Ollama fields separately. Confirm the MongoDB URI and Ollama address. |
| A PDF upload fails | Confirm the file is a PDF under the 20 MiB upload limit and that `server/uploads/` exists and is writable. |
| Models are missing | Run `ollama list` and download any missing model while online. |
| A PDF has little or no text | Try selecting text in the PDF viewer. Image-only scans need OCR before text extraction. |
| PDF opens in the app but a direct link returns 401 | The viewer must fetch the file with the bearer header and display the resulting Blob URL. |
| Answers take time to appear | Run `ollama ps` during generation. CPU inference can take longer, and the non-streaming route waits for the answer before displaying it. |
| An older upload is missing | Confirm which account owns it. Back up the database and uploads before assigning any legacy records. |

## Development checks

Use disposable accounts and synthetic files for these checks. They describe expected behavior, not a record of completed tests.

- Run `npm run build` from the repository root to check the frontend production build.
- Open a saved chat after refreshing the browser and confirm its PDF still loads.
- Use two test accounts. Upload a sample PDF under account A, then confirm account B cannot list, open, update or delete A's records or use A's PDF for Q&A.
- To check offline operation after setup, disconnect from the internet while leaving local services running. Upload a searchable PDF containing a made-up fact, such as “The Cedar Lab sample is stored in cabinet B4.” Ask where it is stored, then ask for a detail the PDF does not give. Check that DocuMind returns B4 for the first question and does not invent an answer to the second. Save a flashcard and reload to confirm it persists.


## Creator

Built by **Shoumil Mandal (Shoum)**.

[Portfolio](https://itsmeshoum.vercel.app/) · [GitHub](https://github.com/shoum217-cpu) · [LinkedIn](https://www.linkedin.com/in/shoumil-mandal-742750379/)
