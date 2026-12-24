# DocuMind

**Learn anywhere. Stay offline.**

DocuMind is a local AI study assistant for students. Upload lecture slides, textbook chapters or handwritten notes exported as searchable PDFs, then ask questions, review explanations and turn the material into study aids. After installation and model downloads, the app can run without an internet connection.

[Quick start](#quick-start) · [First study session](#first-study-session) · [Architecture](#architecture) · [API](#api) · [Troubleshooting](#troubleshooting)

## What you can do

- **Study a PDF in context.** Ask about a definition, compare topics or follow up on a previous answer.
- **Prepare for exams.** Request summaries, revision notes, flashcards and practice quizzes. Save useful responses under Study Materials.
- **Organize your work.** Reopen chats, pin important conversations and manage uploaded documents.
- **Keep separate workspaces.** Each account has its own documents, chats, searchable passages and saved materials.

> **How local mode works**  
> The browser talks to a local Express server. MongoDB stores account and study data, and Ollama runs both AI models. Keep these services running while you study. Local accounts control access through the app. Anyone with direct access to the database or upload directory may still be able to read the underlying data.

## Quick start

### 1. Install prerequisites

Use [Node.js with npm](https://nodejs.org/), [MongoDB Community Server](https://www.mongodb.com/try/download/community) and [Ollama](https://ollama.com/download). Choose a Node.js version compatible with the Vite version in the root `package.json`. Start your local MongoDB service and open Ollama.

From the repository root, install both sets of dependencies and download the models once.

```sh
npm install
npm install --prefix server
ollama pull qwen3:4b
ollama pull nomic-embed-text
ollama list
```

Both models should appear in the list. If the Ollama app is not already running, start `ollama serve` in a separate terminal.

### 2. Configure the backend

Create `server/.env`. Generate a private signing secret with Node.js and paste the output in place of the placeholder.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

```dotenv
PORT=5000
OLLAMA_URL=http://127.0.0.1:11434
LLM_MODEL=qwen3:4b
EMBEDDING_MODEL=nomic-embed-text
JWT_SECRET=replace_with_generated_value
JWT_EXPIRES_IN=30d
MONGO_URI=mongodb://127.0.0.1:27017/documind
```

**Check the database setting.** The example uses `MONGO_URI`. Match the key to the `process.env` variable in `server/src/config/db.js`. If you already have a database, keep its existing connection string. The server requires both JWT settings at startup.

Keep `server/.env`, uploaded files and database backups out of version control.

### 3. Run DocuMind

Open two terminals in the repository root. Start the backend from the server directory so it can find its environment file and uploads.

**Terminal 1 — Express**

```sh
cd server
node src/server.js
```

**Terminal 2 — Vite**

```sh
npm run dev
```

Visit [DocuMind](http://localhost:5173/) and create a local account. A signed-out visit to the workspace should redirect to [Sign in](http://localhost:5173/login).

Open [API health](http://localhost:5000/api/health) to confirm that `status` is `OK` and both `database` and `ollama` are `connected`. This endpoint checks service availability. Run a PDF question to verify the models themselves.

## First study session

1. Choose a PDF with selectable text. Attach it with the **+** button and wait for processing to finish.
2. Ask a specific question, such as “What are the three main arguments in this chapter? Use only the PDF.”
3. Follow up with “Explain the second argument using a practical example.”
4. Try “Create five multiple-choice questions. Put the answer key at the end so I can test myself.”
5. Save a useful answer under **Study Materials** and reopen the conversation from **Chat History**.

For a strict reading of the source, include **“Use only the PDF”** in your question. Otherwise, DocuMind may add a section titled **General Explanation (Outside the Document)**. Verify important facts and calculations against the source, especially when an answer draws on selected passages.

## Architecture

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Interface | React 19, Vite, React Router, plain CSS | Workspace, authentication, PDF viewing and chat |
| API | Node.js, Express, Multer | Requests, file uploads and local AI calls |
| Accounts | JWT, bcryptjs | Session verification and password hashing |
| Storage | MongoDB, Mongoose, local filesystem | Records, extracted text, embeddings and PDF files |
| Text extraction | pdf-parse | Reads the PDF text layer |
| Embeddings | nomic-embed-text via Ollama | Represents questions and passages as vectors |
| Answer generation | qwen3:4b via Ollama | Writes an answer using the supplied evidence |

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
| POST | `/api/ai/ask` | Ask a question about selected PDFs |
| POST | `/api/ai/chat` | Send a direct prompt to Ollama |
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

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Server exits at startup | Run it from `server/` and confirm both JWT variables are set in `.env`. |
| Health reports `DEGRADED` | Inspect the database and Ollama fields separately. Confirm the MongoDB URI and Ollama address. |
| Models are missing | Run `ollama list` and download any missing model while online. |
| A PDF has little or no text | Try selecting text in the PDF viewer. Image-only scans need OCR before text extraction. |
| PDF opens in the app but a direct link returns 401 | The viewer must fetch the file with the bearer header and display the resulting Blob URL. |
| Answers take time to appear | Run `ollama ps` during generation. CPU inference can take longer, and the non-streaming route waits for the answer before displaying it. |
| An older upload is missing | Confirm which account owns it. Back up the database and uploads before assigning any legacy records. |

## Development checks

- Run `npm run build` from the repository root to check the frontend production build.
- Open a saved chat after refreshing the browser and confirm its PDF still loads.
- Use two test accounts. Upload a sample PDF under account A, then confirm account B cannot list, open, update or delete A's records or use A's PDF for Q&A.
- After the initial setup, disconnect from the internet while keeping local services running. Upload a searchable PDF and ask a question to check offline operation.
