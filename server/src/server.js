const SERVER_ENTRY_TIME_MS = Date.now();

if (process.env.DOCUMIND_PACKAGED !== "true") {
    require("dotenv").config();
}
const {
    IS_PACKAGED,
    DOCUMENTS_DIR,
    ensureDataDirectories,
    isStrictlyInsideDir,
    resolveDocumentPath,
    toStoredDocumentPath
} = require("./config/paths");

if (IS_PACKAGED) {
    process.env.OLLAMA_URL = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
    process.env.LLM_MODEL = process.env.LLM_MODEL || "qwen3:4b-instruct-2507-q4_K_M";
    process.env.EMBEDDING_MODEL = process.env.EMBEDDING_MODEL || "nomic-embed-text";
    process.env.VISION_MODEL = process.env.VISION_MODEL || "qwen2.5vl:3b";
    process.env.MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/DocuMind";
    process.env.JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "30d";
}

if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is missing from configuration");
}

if (!process.env.JWT_EXPIRES_IN) {
    throw new Error("JWT_EXPIRES_IN is missing from .env");
}

ensureDataDirectories();
const answerQuestion = require("./utils/answerQuestion");
const { streamAnswerQuestion } = answerQuestion;
const handleIdentityQuestion = require("./utils/handleIdentityQuestion");
const preloadModel = require("./utils/preloadModel");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("./models/User");
const authMiddleware = require("./middleware/authMiddleware");
const chunkText = require("./utils/chunkText");
const generateEmbedding = require("./utils/generateEmbedding");
const Chunk = require("./models/Chunk");
const extractPDF = require("./utils/extractPDF");
const multer = require("multer");
const path = require("path");
const fs = require("fs/promises");
const mongoose = require("mongoose");
const express = require("express");
const cors = require("cors");

const connectDB = require("./config/db");
const Document = require("./models/Document");
const Chat = require("./models/Chat");
const ChatImage = require("./models/ChatImage");
const StudyMaterial = require("./models/StudyMaterial");
const {
    CHAT_IMAGES_DIR,
    ALLOWED_MIME_TYPES: CHAT_IMAGE_MIME_TYPES,
    MAX_IMAGES_PER_MESSAGE,
    MAX_IMAGE_FILE_BYTES,
    validateChatImageBuffer,
    resolveChatImagePath,
    generateChatImageFilename,
    safeDeleteChatImageFiles
} = require("./utils/chatImageStorage");
const {
    AVATARS_DIR,
    ALLOWED_MIME_TYPES,
    MAX_SOURCE_FILE_BYTES,
    MAX_PROCESSED_FILE_BYTES,
    MAX_IMAGE_DIMENSION,
    MAX_PROCESSED_DIMENSION,
    validateImageBuffer,
    resolveAvatarPath,
    generateAvatarFilename,
    sanitizeAvatarEdits
} = require("./utils/avatarValidation");

const validateOwnedDocuments = async (documentIds, userId) => {
    if (!Array.isArray(documentIds)) {
        return false;
    }

    const uniqueIds = [...new Set(documentIds)];

    if (!uniqueIds.every((id) =>
        mongoose.Types.ObjectId.isValid(id)
    )) {
        return false;
    }

    if (uniqueIds.length === 0) {
        return true;
    }

    const count = await Document.countDocuments({
        _id: { $in: uniqueIds },
        userId: userId
    });

    return count === uniqueIds.length;
};

const collectMessageDocumentIds = (messages) => {
    const ids = [];
    if (!Array.isArray(messages)) return ids;

    for (const msg of messages) {
        if (msg && Array.isArray(msg.documentIds)) {
            for (const docId of msg.documentIds) {
                const strId = String(docId);
                if (!ids.includes(strId)) {
                    ids.push(strId);
                }
            }
        }
    }

    return ids;
};

const collectMessageImageIds = (messages) => {
    const ids = [];
    if (!Array.isArray(messages)) return ids;

    for (const msg of messages) {
        if (msg && Array.isArray(msg.imageIds)) {
            for (const imgId of msg.imageIds) {
                const strId = String(imgId);
                if (!ids.includes(strId)) {
                    ids.push(strId);
                }
            }
        }
        if (msg && Array.isArray(msg.attachments)) {
            for (const att of msg.attachments) {
                if (att && att.imageId) {
                    const strId = String(att.imageId);
                    if (!ids.includes(strId)) {
                        ids.push(strId);
                    }
                }
            }
        }
    }

    return ids;
};

const validateOwnedImages = async (imageIds, userId) => {
    if (!Array.isArray(imageIds)) return false;
    const uniqueIds = [...new Set(imageIds.map((id) => String(id)))];
    if (!uniqueIds.every((id) => mongoose.Types.ObjectId.isValid(id))) {
        return false;
    }
    if (uniqueIds.length === 0) return true;
    const count = await ChatImage.countDocuments({
        _id: { $in: uniqueIds },
        userId
    });
    return count === uniqueIds.length;
};

const chatImageUpload = multer({
    storage: multer.memoryStorage(),
    fileFilter: (_req, file, cb) => {
        if (CHAT_IMAGE_MIME_TYPES.has(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error("Only PNG, JPG, JPEG, and WEBP images are allowed."));
        }
    },
    limits: {
        fileSize: MAX_IMAGE_FILE_BYTES,
        files: MAX_IMAGES_PER_MESSAGE
    }
});

const app = express();

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        ensureDataDirectories();
        cb(null, DOCUMENTS_DIR);
    },

    filename: (req, file, cb) => {
        cb(null, `${Date.now()}${path.extname(file.originalname).toLowerCase()}`);
    }
});

const fileFilter = (req, file, cb) => {
    if (
        file.mimetype === "application/pdf" &&
        path.extname(file.originalname).toLowerCase() === ".pdf"
    ) {
        cb(null, true);
    } else {
        cb(new Error("Only PDF files are allowed!"));
    }
};

const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: 20 * 1024 * 1024
    }
});

const avatarUpload = multer({
    storage: multer.memoryStorage(),
    fileFilter: (req, file, cb) => {
        if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error("Only JPG, PNG, and WEBP profile images are allowed."));
        }
    },
    limits: {
        fileSize: MAX_SOURCE_FILE_BYTES,
        files: 2
    }
});

const formatAvatarResponse = (avatar) => {
    if (!avatar || !avatar.filename) {
        return {
            hasAvatar: false,
            cornerRadius:
                typeof avatar?.cornerRadius === "number" ? avatar.cornerRadius : 25,
            edits: null,
            width: 0,
            height: 0,
            updatedAt: null
        };
    }

    return {
        hasAvatar: true,
        cornerRadius:
            typeof avatar.cornerRadius === "number" ? avatar.cornerRadius : 25,
        edits: avatar.edits || null,
        width: avatar.width || 0,
        height: avatar.height || 0,
        updatedAt: avatar.updatedAt || null
    };
};

const safeDeleteAvatarFiles = async (filenames) => {
    for (const name of filenames) {
        const filePath = resolveAvatarPath(name);
        if (!filePath) continue;
        try {
            await fs.unlink(filePath);
        } catch (err) {
            if (err.code !== "ENOENT") {
                console.error("Failed to delete avatar file:", err.message);
            }
        }
    }
};

const activeAllowedOrigins = new Set();

app.use(
    cors(
        IS_PACKAGED
            ? {
                  origin: (origin, callback) => {
                      if (!origin || activeAllowedOrigins.has(origin)) {
                          callback(null, true);
                          return;
                      }
                      callback(new Error("CORS origin denied"));
                  },
                  credentials: false
              }
            : undefined
    )
);
app.use(express.json());

function modelTagMatches(installedName, requiredTag) {
    if (!installedName || !requiredTag) return false;
    const a = String(installedName).trim().toLowerCase();
    const b = String(requiredTag).trim().toLowerCase();
    if (a === b) return true;
    const aBase = a.endsWith(":latest") ? a.slice(0, -7) : a;
    const bBase = b.endsWith(":latest") ? b.slice(0, -7) : b;
    return aBase === bBase;
}

async function checkDependencies() {
    const dbConnected = mongoose.connection.readyState === 1;
    const ollamaUrl = (process.env.OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/+$/, "");
    const llmModel = (process.env.LLM_MODEL || "qwen3:4b-instruct-2507-q4_K_M").trim();
    const embeddingModel = (process.env.EMBEDDING_MODEL || "nomic-embed-text").trim();
    const visionModel = (process.env.VISION_MODEL || "qwen2.5vl:3b").trim();

    let ollamaReachable = false;
    let installedModels = [];

    try {
        const ollamaResponse = await fetch(`${ollamaUrl}/api/tags`, {
            signal: AbortSignal.timeout(2500)
        });
        if (ollamaResponse.ok) {
            ollamaReachable = true;
            const data = await ollamaResponse.json().catch(() => ({}));
            installedModels = Array.isArray(data.models)
                ? data.models.map((m) => m?.name || m?.model).filter(Boolean)
                : [];
        }
    } catch {
        ollamaReachable = false;
    }

    const llmAvailable = ollamaReachable && installedModels.some((m) => modelTagMatches(m, llmModel));
    const embeddingAvailable =
        ollamaReachable && installedModels.some((m) => modelTagMatches(m, embeddingModel));
    const visionAvailable =
        ollamaReachable && installedModels.some((m) => modelTagMatches(m, visionModel));

    const missingRequired = [];
    if (!dbConnected) missingRequired.push("mongodb");
    if (!ollamaReachable) {
        missingRequired.push("ollama");
    } else {
        if (!llmAvailable) missingRequired.push(`model:${llmModel}`);
        if (!embeddingAvailable) missingRequired.push(`model:${embeddingModel}`);
    }

    const missingOptional = [];
    if (ollamaReachable && !visionAvailable) {
        missingOptional.push(`model:${visionModel}`);
    }

    return {
        ready: missingRequired.length === 0,
        database: {
            connected: dbConnected
        },
        ollama: {
            reachable: ollamaReachable
        },
        models: {
            llm: { name: llmModel, available: llmAvailable, required: true },
            embedding: { name: embeddingModel, available: embeddingAvailable, required: true },
            vision: { name: visionModel, available: visionAvailable, required: false }
        },
        missingRequired,
        missingOptional
    };
}

app.get("/api/ready", (_req, res) => {
    const dbConnected = mongoose.connection.readyState === 1;
    res.status(dbConnected ? 200 : 503).json({
        ready: dbConnected,
        database: {
            connected: dbConnected,
            name: dbConnected ? mongoose.connection.name : null
        },
        uptimeMs: Date.now() - SERVER_ENTRY_TIME_MS
    });
});

app.get("/api/system/dependencies", async (_req, res) => {
    try {
        const status = await checkDependencies();
        res.status(200).json(status);
    } catch (error) {
        res.status(500).json({
            ready: false,
            error: "Failed to check local dependencies."
        });
    }
});

app.post("/api/system/retry-db", async (_req, res) => {
    try {
        if (mongoose.connection.readyState === 1) {
            return res.status(200).json({ connected: true });
        }
        const result = await connectDB({ allowFailure: true, serverSelectionTimeoutMS: 3500 });
        res.status(result.connected ? 200 : 503).json({
            connected: result.connected,
            error: result.connected ? null : "Could not connect to local MongoDB."
        });
    } catch {
        res.status(503).json({
            connected: false,
            error: "Could not connect to local MongoDB."
        });
    }
});

const FRONTEND_DIST_DIR = process.env.DOCUMIND_FRONTEND_DIST
    ? path.resolve(process.env.DOCUMIND_FRONTEND_DIST)
    : null;

if (FRONTEND_DIST_DIR) {
    app.use(express.static(FRONTEND_DIST_DIR));
} else {
    app.get("/", (req, res) => {
        res.send("DocuMind Backend is running!");
    });
}

app.get("/api/health", async (req, res) => {
    const dbConnected = mongoose.connection.readyState === 1;
    const model = process.env.LLM_MODEL || null;
    let ollamaReachable = false;

    if (process.env.OLLAMA_URL) {
        try {
            const ollamaResponse = await fetch(`${process.env.OLLAMA_URL}/api/tags`, {
                signal: AbortSignal.timeout(2000)
            });
            ollamaReachable = ollamaResponse.ok;
        } catch {
            ollamaReachable = false;
        }
    }

    res.status(200).json({
        status: dbConnected && ollamaReachable ? "OK" : "DEGRADED",
        message: "Backend is working!",
        backend: true,
        database: dbConnected ? "connected" : "disconnected",
        ollama: ollamaReachable ? "connected" : "disconnected",
        model: model
    });
});

app.post("/api/auth/register", async (req, res) => {
    try {
        const { username, email, password } = req.body;

        // Validate required fields
        if (typeof username !== "string" || typeof password !== "string" || !username.trim() || !password) {
            return res.status(400).json({
                message: "Username and password are required."
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                message: "Password must be at least 8 characters long."
            });
        }

        const normalizedUsername = username.trim().toLowerCase();
        const normalizedEmail = email?.trim().toLowerCase();

        // Check if username or email already exists
        const existingUser = await User.findOne({
            $or: [
                { username: normalizedUsername },
                ...(normalizedEmail ? [{ email: normalizedEmail }] : [])
            ]
        });

        if (existingUser) {
            return res.status(409).json({
                message: "Username or email already exists."
            });
        }

        // Hash password
        const passwordHash = await bcrypt.hash(password, 12);

        // Create user
        const user = await User.create({
            username: normalizedUsername,
            ...(normalizedEmail ? { email: normalizedEmail } : {}),
            passwordHash
        });

        res.status(201).json({
            message: "Account created successfully.",
            user: {
                id: user._id,
                username: user.username,
                email: user.email || null
            }
        });

    } catch (error) {
        if (error && error.code === 13297) {
            console.error(
                `Database configuration error (MongoDB 13297): database name casing mismatch on "${mongoose.connection.name}". Expected "DocuMind".`
            );
            return res.status(500).json({
                message:
                    "Database configuration error: the configured database name does not match the existing local database casing. Please check DocuMind settings."
            });
        }

        console.error("Registration error:", error);

        res.status(500).json({
            message: "Something went wrong during registration."
        });
    }
});

app.post("/api/auth/login", async (req, res) => {
    try {
        const { login, password } = req.body;

        if (
            typeof login !== "string" ||
            typeof password !== "string" ||
            !login.trim() ||
            !password
        ) {
            return res.status(400).json({
                message: "Username/email and password are required."
            });
        }

        // Find user by username or email
        const normalizedLogin = login.trim().toLowerCase();

        const user = await User.findOne({
            $or: [
                { username: normalizedLogin },
                { email: normalizedLogin }
            ]
        });

        if (!user) {
            return res.status(401).json({
                message: "Invalid username/email or password."
            });
        }

        // Compare password with stored hash
        const isPasswordValid = await bcrypt.compare(
            password,
            user.passwordHash
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                message: "Invalid username/email or password."
            });
        }

        // Generate JWT token
        const token = jwt.sign(
            { userId: user._id },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || "30d" }
        );

        res.status(200).json({
            message: "Login successful.",
            token,
            user: {
                id: user._id,
                username: user.username,
                email: user.email || null
            }
        });

    } catch (error) {
        if (error && error.code === 13297) {
            console.error(
                `Database configuration error (MongoDB 13297): database name casing mismatch on "${mongoose.connection.name}". Expected "DocuMind".`
            );
            return res.status(500).json({
                message:
                    "Database configuration error: the configured database name does not match the existing local database casing. Please check DocuMind settings."
            });
        }

        console.error("Login error:", error);

        res.status(500).json({
            message: "Something went wrong during login."
        });
    }
});

const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || "127.0.0.1";


app.get("/api/documents", authMiddleware, async (req, res) => {
    try {
        const documents = await Document.find({
            userId: req.user.userId
        }).sort({ uploadedAt: -1 });

        res.status(200).json({
            documents: documents
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

app.get("/api/documents/:id/file", authMiddleware, async (req, res) => {
    try {
        const document = await Document.findOne({
            _id: req.params.id,
            userId: req.user.userId
        });

        if (!document) {
            return res.status(404).json({
                message: "Document not found."
            });
        }

        const filePath = resolveDocumentPath(document.filePath);
        if (!filePath) {
            return res.status(400).json({
                message: "Invalid document file path."
            });
        }

        res.sendFile(filePath, (error) => {
            if (error && !res.headersSent) {
                res.status(404).json({
                    message: "PDF file not found."
                });
            }
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

app.delete("/api/documents/:id", authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "Invalid document ID."
            });
        }

        const document = await Document.findOne({
            _id: id,
            userId: req.user.userId
        });

        if (!document) {
            return res.status(404).json({
                message: "Document not found."
            });
        }

        // Resolve the stored file path and verify it stays strictly inside DOCUMENTS_DIR
        const resolvedFilePath = resolveDocumentPath(document.filePath);
        const isInsideUploads =
            Boolean(resolvedFilePath) &&
            isStrictlyInsideDir(DOCUMENTS_DIR, resolvedFilePath);

        if (!isInsideUploads) {
            return res.status(400).json({
                message: "Invalid document file path."
            });
        }

        // Remove the PDF file from storage first (ignoring ENOENT if already absent)
        try {
            await fs.unlink(resolvedFilePath);
        } catch (fileError) {
            if (fileError.code !== "ENOENT") {
                throw new Error("Failed to remove the PDF file from storage.");
            }
        }

        // Delete only chunks belonging to this document, then delete the document record
        const chunkDeleteResult = await Chunk.deleteMany({
            documentId: document._id,
            userId: req.user.userId
        });

        await Document.findOneAndDelete({
            _id: document._id,
            userId: req.user.userId
        });

        res.status(200).json({
            message: "Document deleted permanently.",
            deletedDocumentId: document._id,
            deletedChunksCount: chunkDeleteResult.deletedCount || 0
        });
    } catch (error) {
        console.error("Delete Document Error:", error);
        res.status(500).json({
            message: error.message || "Failed to delete document."
        });
    }
});

app.post(
    "/api/documents/upload",
    authMiddleware,
    upload.single("file"),
    async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({
                    message: "Please upload a PDF file."
                });
            }

            // Extract text from PDF
            const extractedText = await extractPDF(req.file.path);

            // Save document in MongoDB
            const newDocument = await Document.create({
                userId: req.user.userId,
                filename: req.file.filename,
                originalName: req.file.originalname,
                fileSize: req.file.size,
                filePath: toStoredDocumentPath(req.file.filename),
                extractedText: extractedText
            });

            // Split extracted text into chunks
            const chunks = chunkText(extractedText);

            // Generate embeddings and save chunks
            for (let i = 0; i < chunks.length; i++) {
                const embedding = await generateEmbedding(chunks[i]);

                await Chunk.create({
                    userId: req.user.userId,
                    documentId: newDocument._id,
                    text: chunks[i],
                    embedding: embedding,
                    chunkIndex: i
                });
            }

            res.status(201).json({
                message: "PDF uploaded and processed successfully!",
                document: newDocument,
                totalChunks: chunks.length
            });

        } catch (error) {
            console.error("Upload Error:", error);

            res.status(500).json({
                message: error.message
            });
        }
    });

app.post("/api/ai/chat", authMiddleware, async (req, res) => {
    try {
        const { prompt } = req.body;

        if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
            return res.status(400).json({
                message: "Please provide a prompt."
            });
        }

        const identityAnswer = handleIdentityQuestion(prompt);
        if (identityAnswer) {
            console.log("DocuMind mode: IDENTITY (chat)");
            return res.status(200).json({
                reply: identityAnswer
            });
        }

        const response = await fetch(
            `${process.env.OLLAMA_URL}/api/chat`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    model: process.env.LLM_MODEL,
                    messages: [
                        {
                            role: "user",
                            content: prompt
                        }
                    ],
                    stream: false
                })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Ollama request failed.");
        }

        res.status(200).json({
            reply: data.message.content
        });

    } catch (error) {
        console.error("AI Error:", error);

        res.status(500).json({
            message: error.message
        });
    }
});

app.post("/api/ai/ask", authMiddleware, async (req, res) => {
    const controller = new AbortController();
    const onClose = () => {
        if (!res.writableEnded) {
            controller.abort();
        }
    };
    res.on("close", onClose);

    try {
        const { question, history, documentIds, imageIds } = req.body;

        const safeImageIds = Array.isArray(imageIds) ? imageIds : [];
        if (
            imageIds !== undefined &&
            imageIds !== null &&
            !Array.isArray(imageIds)
        ) {
            return res.status(400).json({
                message: "imageIds must be an array of image IDs."
            });
        }

        if (
            (!question || typeof question !== "string" || !question.trim()) &&
            safeImageIds.length === 0
        ) {
            return res.status(400).json({
                message: "Please provide a question or attach an image."
            });
        }

        if (
            documentIds !== undefined &&
            documentIds !== null &&
            !Array.isArray(documentIds)
        ) {
            return res.status(400).json({
                message: "documentIds must be an array of document IDs."
            });
        }

        const safeHistory = Array.isArray(history) ? history : [];
        const safeDocumentIds = Array.isArray(documentIds) ? documentIds : [];
        const answer = await answerQuestion(
            typeof question === "string" ? question : "",
            safeHistory,
            safeDocumentIds,
            req.user.userId,
            { signal: controller.signal, imageIds: safeImageIds }
        );

        res.json({
            answer: answer
        });

    } catch (error) {
        if (error?.name === "AbortError" || controller.signal.aborted) {
            return;
        }
        console.error("AI Ask Error:", error);

        if (!res.headersSent) {
            res.status(error.statusCode || 500).json({
                message: error.message
            });
        }
    } finally {
        res.off("close", onClose);
    }
});

app.post("/api/ai/ask/stream", authMiddleware, async (req, res) => {
    const { question, history, documentIds, imageIds } = req.body;

    if (
        imageIds !== undefined &&
        imageIds !== null &&
        !Array.isArray(imageIds)
    ) {
        return res.status(400).json({
            message: "imageIds must be an array of image IDs."
        });
    }

    const safeImageIds = Array.isArray(imageIds) ? imageIds : [];

    if (
        (!question || typeof question !== "string" || !question.trim()) &&
        safeImageIds.length === 0
    ) {
        return res.status(400).json({
            message: "Please provide a question or attach an image."
        });
    }

    if (
        documentIds !== undefined &&
        documentIds !== null &&
        !Array.isArray(documentIds)
    ) {
        return res.status(400).json({
            message: "documentIds must be an array of document IDs."
        });
    }

    const safeHistory = Array.isArray(history) ? history : [];
    const safeDocumentIds = Array.isArray(documentIds) ? documentIds : [];

    res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const controller = new AbortController();
    const onClose = () => {
        if (!res.writableEnded) {
            controller.abort();
        }
    };
    res.on("close", onClose);

    const writeEvent = (payload) => {
        if (res.writableEnded || res.destroyed) return;
        res.write(`${JSON.stringify(payload)}\n`);
    };

    try {
        const result = await streamAnswerQuestion(
            typeof question === "string" ? question : "",
            safeHistory,
            safeDocumentIds,
            req.user.userId,
            {
                signal: controller.signal,
                imageIds: safeImageIds,
                onStatus: (stage, mode) => {
                    writeEvent({ type: "status", stage, mode });
                },
                onDelta: (content) => {
                    writeEvent({ type: "delta", content });
                }
            }
        );

        writeEvent({
            type: "done",
            answer: result.answer,
            mode: result.mode,
            limited: result.limited,
            cancelled: result.cancelled
        });
    } catch (error) {
        if (!(error?.name === "AbortError" || controller.signal.aborted)) {
            console.error("AI Stream Error:", error);
            writeEvent({
                type: "error",
                statusCode: error.statusCode || 500,
                message: error.message || "AI response generation failed."
            });
        }
    } finally {
        res.off("close", onClose);
        if (!res.writableEnded) {
            res.end();
        }
    }
});

// Authenticated chat image upload, retrieval, and deletion
app.post(
    "/api/images/upload",
    authMiddleware,
    (req, res, next) => {
        chatImageUpload.array("images", MAX_IMAGES_PER_MESSAGE)(req, res, (err) => {
            if (err) {
                return res.status(400).json({
                    message:
                        err.code === "LIMIT_FILE_SIZE"
                            ? "Image exceeds the 10 MB size limit."
                            : err.code === "LIMIT_FILE_COUNT"
                                ? `You can upload up to ${MAX_IMAGES_PER_MESSAGE} images per message.`
                                : err.message || "Invalid image upload."
                });
            }
            next();
        });
    },
    async (req, res) => {
        const writtenFilenames = [];
        try {
            const files = Array.isArray(req.files) ? req.files : [];
            if (files.length === 0) {
                return res.status(400).json({
                    message: "Please select at least one image to upload."
                });
            }

            let linkedChatId = null;
            if (req.body?.chatId) {
                if (!mongoose.Types.ObjectId.isValid(req.body.chatId)) {
                    return res.status(400).json({ message: "Invalid chat ID." });
                }
                const ownedChat = await Chat.findOne({
                    _id: req.body.chatId,
                    userId: req.user.userId
                }).select("_id");
                if (!ownedChat) {
                    return res.status(404).json({ message: "Conversation not found." });
                }
                linkedChatId = ownedChat._id;
            }

            const validated = [];
            for (const file of files) {
                const check = validateChatImageBuffer(file.buffer);
                if (!check.valid) {
                    return res.status(400).json({ message: check.message });
                }
                validated.push({ file, check });
            }

            await fs.mkdir(CHAT_IMAGES_DIR, { recursive: true });

            const savedImages = [];
            for (const { file, check } of validated) {
                const filename = generateChatImageFilename(req.user.userId, check.ext);
                const targetPath = resolveChatImagePath(filename);
                await fs.writeFile(targetPath, file.buffer);
                writtenFilenames.push(filename);

                const doc = await ChatImage.create({
                    userId: req.user.userId,
                    chatId: linkedChatId,
                    filename,
                    originalName: String(file.originalname || "image").slice(0, 180),
                    mimeType: check.mimeType,
                    size: file.buffer.length,
                    width: check.width,
                    height: check.height
                });

                savedImages.push({
                    id: String(doc._id),
                    originalName: doc.originalName,
                    mimeType: doc.mimeType,
                    size: doc.size,
                    width: doc.width,
                    height: doc.height
                });
            }

            res.status(201).json({ images: savedImages });
        } catch (error) {
            await safeDeleteChatImageFiles(writtenFilenames);
            console.error("Chat Image Upload Error:", error);
            res.status(500).json({
                message: "Failed to upload image."
            });
        }
    }
);

app.get("/api/images/:id/file", authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid image ID." });
        }

        const image = await ChatImage.findOne({
            _id: id,
            userId: req.user.userId
        }).lean();

        if (!image) {
            return res.status(404).json({ message: "Image not found." });
        }

        const filePath = resolveChatImagePath(image.filename);
        if (!filePath) {
            return res.status(404).json({ message: "Image file not found." });
        }

        res.setHeader("Content-Type", image.mimeType);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "private, no-store");

        res.sendFile(filePath, (err) => {
            if (err && !res.headersSent) {
                res.status(404).json({ message: "Image file not found." });
            }
        });
    } catch (error) {
        console.error("Get Chat Image Error:", error);
        res.status(500).json({ message: "Failed to load image." });
    }
});

app.delete("/api/images/:id", authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid image ID." });
        }

        const deleted = await ChatImage.findOneAndDelete({
            _id: id,
            userId: req.user.userId
        });

        if (!deleted) {
            return res.status(404).json({ message: "Image not found." });
        }

        await safeDeleteChatImageFiles([deleted.filename]);
        res.status(200).json({ message: "Image deleted.", deletedImageId: deleted._id });
    } catch (error) {
        console.error("Delete Chat Image Error:", error);
        res.status(500).json({ message: "Failed to delete image." });
    }
});

app.get("/api/chats", authMiddleware, async (req, res) => {
    try {
        const chats = await Chat.find({ //this means now only fetch the logged-in user's chats
            userId: req.user.userId
        }).sort({ updatedAt: -1 });

        res.status(200).json({
            chats: chats
        });
    } catch (error) {
        console.error("Fetch Chats Error:", error);
        res.status(500).json({
            message: error.message || "Failed to fetch conversations."
        });
    }
});

app.post("/api/chats", authMiddleware, async (req, res) => {
    try {
        const { title, documentName, messages, pinned, documentIds } = req.body;

        if (!title || typeof title !== "string" || !title.trim()) {
            return res.status(400).json({
                message: "Conversation title is required."
            });
        }

        if (messages !== undefined && !Array.isArray(messages)) {
            return res.status(400).json({
                message: "Messages must be an array."
            });
        }

        const now = new Date();
        const documentsAreOwned = await validateOwnedDocuments(
            documentIds ?? [],
            req.user.userId
        );

        if (!documentsAreOwned) {
            return res.status(400).json({
                message: "Invalid or inaccessible documents."
            });
        }

        const perMessageDocIds = collectMessageDocumentIds(messages);
        if (perMessageDocIds.length > 0) {
            const msgDocsOwned = await validateOwnedDocuments(
                perMessageDocIds,
                req.user.userId
            );
            if (!msgDocsOwned) {
                return res.status(400).json({
                    message: "Invalid or inaccessible message document references."
                });
            }
        }

        const newChat = await Chat.create({
            userId: req.user.userId,
            title: title.trim(),
            documentName:
                typeof documentName === "string" && documentName.trim()
                    ? documentName.trim()
                    : "General Study Workspace",
            documentIds: Array.isArray(documentIds) ? documentIds : [],
            pinned: Boolean(pinned),
            messages: Array.isArray(messages) ? messages : [],
            createdAt: now,
            updatedAt: now
        });

        res.status(201).json({
            chat: newChat
        });
    } catch (error) {
        console.error("Create Chat Error:", error);
        res.status(500).json({
            message: error.message || "Failed to save conversation."
        });
    }
});


app.patch("/api/chats/:id", authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "Invalid conversation ID."
            });
        }

        const { title, documentName, messages, pinned, documentIds } = req.body;
        const updates = {};

        if (typeof title === "string" && title.trim()) {
            updates.title = title.trim();
        }

        if (typeof documentName === "string" && documentName.trim()) {
            updates.documentName = documentName.trim();
        }

        if (typeof pinned === "boolean") {
            updates.pinned = pinned;
        }

        if (messages !== undefined) {
            if (!Array.isArray(messages)) {
                return res.status(400).json({
                    message: "Messages must be an array."
                });
            }

            const perMessageDocIds = collectMessageDocumentIds(messages);
            if (perMessageDocIds.length > 0) {
                if (
                    !perMessageDocIds.every((docId) =>
                        mongoose.Types.ObjectId.isValid(docId)
                    )
                ) {
                    return res.status(400).json({
                        message: "Invalid document ID in messages."
                    });
                }

                const existingChat = await Chat.findOne({
                    _id: id,
                    userId: req.user.userId
                }).select("documentIds messages.documentIds");

                if (!existingChat) {
                    return res.status(404).json({
                        message: "Conversation not found."
                    });
                }

                const alreadyLinkedIds = new Set([
                    ...(existingChat.documentIds || []).map((d) => String(d)),
                    ...collectMessageDocumentIds(existingChat.messages)
                ]);
                const newlyReferencedIds = perMessageDocIds.filter(
                    (docId) => !alreadyLinkedIds.has(docId)
                );

                if (newlyReferencedIds.length > 0) {
                    const msgDocsOwned = await validateOwnedDocuments(
                        newlyReferencedIds,
                        req.user.userId
                    );
                    if (!msgDocsOwned) {
                        return res.status(400).json({
                            message: "Invalid or inaccessible message document references."
                        });
                    }
                }
            }

            updates.messages = messages;
            updates.updatedAt = new Date();
        }

        if (documentIds !== undefined) {
            if (!Array.isArray(documentIds)) {
                return res.status(400).json({
                    message: "Document IDs must be an array."
                });
            }

            const validIds = [];

            for (const docId of documentIds) {
                if (!mongoose.Types.ObjectId.isValid(docId)) {
                    return res.status(400).json({
                        message: "Invalid document ID provided."
                    });
                }

                if (!validIds.includes(String(docId))) {
                    validIds.push(String(docId));
                }
            }

            const documentsAreOwned = await validateOwnedDocuments(
                validIds,
                req.user.userId
            );

            if (!documentsAreOwned) {
                return res.status(400).json({
                    message: "Invalid or inaccessible documents."
                });
            }

            updates.documentIds = validIds;
        }

        const updatedChat = await Chat.findOneAndUpdate({
            _id: id,
            userId: req.user.userId
        },
            { $set: updates },
            { returnDocument: "after", runValidators: true }
        );

        if (!updatedChat) {
            return res.status(404).json({
                message: "Conversation not found."
            });
        }

        res.status(200).json({
            chat: updatedChat
        });
    } catch (error) {
        console.error("Update Chat Error:", error);
        res.status(500).json({
            message: error.message || "Failed to update conversation."
        });
    }
});

app.delete("/api/chats/:id", authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "Invalid conversation ID."
            });
        }

        const deletedChat = await Chat.findOneAndDelete({
            _id: id,
            userId: req.user.userId
        });

        if (!deletedChat) {
            return res.status(404).json({
                message: "Conversation not found."
            });
        }

        // Clean up chat images belonging to this deleted conversation
        const referencedImageIds = collectMessageImageIds(deletedChat.messages);
        const ownedImages = await ChatImage.find({
            userId: req.user.userId,
            $or: [
                { chatId: deletedChat._id },
                ...(referencedImageIds.length > 0
                    ? [{ _id: { $in: referencedImageIds } }]
                    : [])
            ]
        }).lean();

        if (ownedImages.length > 0) {
            const imgIds = ownedImages.map((img) => img._id);
            const imgFiles = ownedImages.map((img) => img.filename);
            await ChatImage.deleteMany({
                _id: { $in: imgIds },
                userId: req.user.userId
            });
            await safeDeleteChatImageFiles(imgFiles);
        }

        res.status(200).json({
            message: "Conversation deleted.",
            deletedChatId: deletedChat._id
        });
    } catch (error) {
        console.error("Delete Chat Error:", error);
        res.status(500).json({
            message: error.message || "Failed to delete conversation."
        });
    }
});

const VALID_MATERIAL_CATEGORIES = new Set([
    "summaries",
    "flashcards",
    "quizzes",
    "notes"
]);

app.get("/api/study-materials", authMiddleware, async (req, res) => {
    try {
        const { category } = req.query;
        const filter = {
            userId: req.user.userId
        };

        if (category && category !== "all") {
            if (!VALID_MATERIAL_CATEGORIES.has(category)) {
                return res.status(400).json({
                    message: "Invalid study material category."
                });
            }
            filter.category = category;
        }

        const materials = await StudyMaterial.find(filter).sort({
            createdAt: -1
        });

        res.status(200).json({
            materials: materials
        });
    } catch (error) {
        console.error("Fetch Study Materials Error:", error);
        res.status(500).json({
            message: error.message || "Failed to fetch study materials."
        });
    }
});

app.post("/api/study-materials", authMiddleware, async (req, res) => {
    try {
        const {
            title,
            category,
            actionType,
            content,
            excerpt,
            sourceDocumentIds,
            sourceDocumentName,
            chatId,
            sourceMessageId
        } = req.body;

        if (!title || typeof title !== "string" || !title.trim()) {
            return res.status(400).json({
                message: "Study material title is required."
            });
        }

        if (!VALID_MATERIAL_CATEGORIES.has(category)) {
            return res.status(400).json({
                message: "Invalid study material category."
            });
        }

        if (!actionType || typeof actionType !== "string" || !actionType.trim()) {
            return res.status(400).json({
                message: "Action type is required."
            });
        }

        if (!content || typeof content !== "string" || !content.trim()) {
            return res.status(400).json({
                message: "Study material content is required."
            });
        }

        const validDocumentIds = [];
        if (sourceDocumentIds !== undefined) {
            if (!Array.isArray(sourceDocumentIds)) {
                return res.status(400).json({
                    message: "sourceDocumentIds must be an array."
                });
            }
            for (const docId of sourceDocumentIds) {
                if (!mongoose.Types.ObjectId.isValid(docId)) {
                    return res.status(400).json({
                        message: "Invalid source document ID."
                    });
                }
                const strId = String(docId);
                if (!validDocumentIds.includes(strId)) {
                    validDocumentIds.push(strId);
                }
            }
        }

        const documentsAreOwned = await validateOwnedDocuments(
            validDocumentIds,
            req.user.userId
        );

        if (!documentsAreOwned) {
            return res.status(400).json({
                message: "Invalid or inaccessible source documents."
            });
        }

        let validChatId = null;
        if (chatId) {
            if (!mongoose.Types.ObjectId.isValid(chatId)) {
                return res.status(400).json({
                    message: "Invalid chat ID."
                });
            }
            validChatId = String(chatId);
        }

        if (validChatId) {
            const ownedChat = await Chat.findOne({
                _id: validChatId,
                userId: req.user.userId
            }).select("_id");

            if (!ownedChat) {
                return res.status(400).json({
                    message: "Invalid or inaccessible chat."
                });
            }
        }

        const cleanSourceMessageId =
            typeof sourceMessageId === "string" && sourceMessageId.trim()
                ? sourceMessageId.trim()
                : null;

        const payload = {
            userId: req.user.userId,
            title: title.trim(),
            category,
            actionType: actionType.trim(),
            content: content.trim(),
            excerpt: typeof excerpt === "string" ? excerpt.trim() : "",
            sourceDocumentIds: validDocumentIds,
            sourceDocumentName:
                typeof sourceDocumentName === "string" && sourceDocumentName.trim()
                    ? sourceDocumentName.trim()
                    : "General Study Workspace",
            chatId: validChatId,
            sourceMessageId: cleanSourceMessageId,
            updatedAt: new Date()
        };

        // Prevent duplicate entries when retrying the same message in a conversation
        if (validChatId && cleanSourceMessageId) {
            const existingOrUpdated = await StudyMaterial.findOneAndUpdate({
                userId: req.user.userId,
                chatId: validChatId,
                sourceMessageId: cleanSourceMessageId
            },
                {
                    $set: payload,
                    $setOnInsert: { createdAt: new Date() }
                },
                { returnDocument: "after", upsert: true, runValidators: true }
            );

            return res.status(201).json({
                material: existingOrUpdated
            });
        }

        const created = await StudyMaterial.create({
            ...payload,
            createdAt: new Date()
        });

        res.status(201).json({
            material: created
        });
    } catch (error) {
        console.error("Create Study Material Error:", error);
        res.status(500).json({
            message: error.message || "Failed to save study material."
        });
    }
});

app.delete("/api/study-materials/:id", authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "Invalid study material ID."
            });
        }

        const deleted = await StudyMaterial.findOneAndDelete({
            _id: id,
            userId: req.user.userId
        });

        if (!deleted) {
            return res.status(404).json({
                message: "Study material not found."
            });
        }

        res.status(200).json({
            message: "Study material deleted.",
            deletedMaterialId: deleted._id
        });
    } catch (error) {
        console.error("Delete Study Material Error:", error);
        res.status(500).json({
            message: error.message || "Failed to delete study material."
        });
    }
});

app.get("/api/users/me", authMiddleware, async (req, res) => {
    try {
        const user = await User.findById(req.user.userId).select(
            "username email avatar createdAt"
        );

        if (!user) {
            return res.status(404).json({
                message: "User not found."
            });
        }

        res.status(200).json({
            user: {
                id: user._id,
                username: user.username,
                email: user.email || null,
                avatar: formatAvatarResponse(user.avatar)
            }
        });
    } catch (error) {
        console.error("Fetch Current User Error:", error);
        res.status(500).json({
            message: "Failed to load user profile."
        });
    }
});

app.get("/api/users/me/avatar", authMiddleware, async (req, res) => {
    try {
        const user = await User.findById(req.user.userId).select("avatar");
        if (!user || !user.avatar || !user.avatar.filename) {
            return res.status(404).json({
                message: "Profile picture not found."
            });
        }

        const wantsSource = req.query.variant === "source";
        const targetFilename =
            wantsSource && user.avatar.sourceFilename
                ? user.avatar.sourceFilename
                : user.avatar.filename;
        const targetMime =
            wantsSource && user.avatar.sourceFilename
                ? user.avatar.sourceMimeType || user.avatar.mimeType
                : user.avatar.mimeType;

        const filePath = resolveAvatarPath(targetFilename);
        if (!filePath) {
            return res.status(404).json({
                message: "Profile picture not found."
            });
        }

        if (targetMime) {
            res.setHeader("Content-Type", targetMime);
        }
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "private, no-store");

        res.sendFile(filePath, (err) => {
            if (err && !res.headersSent) {
                res.status(404).json({
                    message: "Profile picture file not found."
                });
            }
        });
    } catch (error) {
        console.error("Get Avatar Error:", error);
        res.status(500).json({
            message: "Failed to retrieve profile picture."
        });
    }
});

app.put(
    "/api/users/me/avatar",
    authMiddleware,
    (req, res, next) => {
        avatarUpload.fields([
            { name: "avatar", maxCount: 1 },
            { name: "source", maxCount: 1 }
        ])(req, res, (err) => {
            if (err) {
                const status = err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE" ? 400 : 400;
                return res.status(status).json({
                    message:
                        err.code === "LIMIT_FILE_SIZE"
                            ? "Image exceeds the 10 MB size limit."
                            : err.message || "Invalid avatar upload."
                });
            }
            next();
        });
    },
    async (req, res) => {
        const newlyWrittenFiles = [];

        try {
            const avatarFile = req.files?.avatar?.[0];
            if (!avatarFile) {
                return res.status(400).json({
                    message: "Processed profile image is required."
                });
            }

            const avatarCheck = validateImageBuffer(avatarFile.buffer, {
                maxBytes: MAX_PROCESSED_FILE_BYTES,
                maxDimension: MAX_PROCESSED_DIMENSION
            });

            if (!avatarCheck.valid) {
                return res.status(400).json({
                    message: avatarCheck.message
                });
            }

            const sourceFile = req.files?.source?.[0] || null;
            let sourceCheck = null;
            if (sourceFile) {
                sourceCheck = validateImageBuffer(sourceFile.buffer, {
                    maxBytes: MAX_SOURCE_FILE_BYTES,
                    maxDimension: MAX_IMAGE_DIMENSION
                });
                if (!sourceCheck.valid) {
                    return res.status(400).json({
                        message: sourceCheck.message
                    });
                }
            }

            const rawCornerRadius = Number(req.body?.cornerRadius);
            const cornerRadius = Number.isFinite(rawCornerRadius)
                ? Math.min(50, Math.max(0, Math.round(rawCornerRadius)))
                : 25;

            let parsedEdits = null;
            if (typeof req.body?.edits === "string" && req.body.edits.trim()) {
                try {
                    parsedEdits = sanitizeAvatarEdits(
                        JSON.parse(req.body.edits),
                        cornerRadius
                    );
                } catch {
                    return res.status(400).json({
                        message: "Invalid image editing parameters."
                    });
                }
            }

            const user = await User.findById(req.user.userId).select("avatar");
            if (!user) {
                return res.status(404).json({
                    message: "User not found."
                });
            }

            await fs.mkdir(AVATARS_DIR, { recursive: true });

            const newAvatarFilename = generateAvatarFilename(
                req.user.userId,
                "avatar",
                avatarCheck.ext
            );
            const newAvatarPath = resolveAvatarPath(newAvatarFilename);
            await fs.writeFile(newAvatarPath, avatarFile.buffer);
            newlyWrittenFiles.push(newAvatarFilename);

            let newSourceFilename = user.avatar?.sourceFilename || null;
            let newSourceMimeType = user.avatar?.sourceMimeType || null;
            let previousSourceToRemove = null;

            if (sourceFile && sourceCheck) {
                newSourceFilename = generateAvatarFilename(
                    req.user.userId,
                    "source",
                    sourceCheck.ext
                );
                const newSourcePath = resolveAvatarPath(newSourceFilename);
                await fs.writeFile(newSourcePath, sourceFile.buffer);
                newlyWrittenFiles.push(newSourceFilename);

                if (user.avatar?.sourceFilename) {
                    previousSourceToRemove = user.avatar.sourceFilename;
                }
                newSourceMimeType = sourceCheck.mimeType;
            }

            const previousAvatarToRemove = user.avatar?.filename || null;

            user.avatar = {
                filename: newAvatarFilename,
                mimeType: avatarCheck.mimeType,
                size: avatarFile.buffer.length,
                width: avatarCheck.width,
                height: avatarCheck.height,
                cornerRadius,
                sourceFilename: newSourceFilename,
                sourceMimeType: newSourceMimeType,
                edits: parsedEdits,
                updatedAt: new Date()
            };

            await user.save();

            // Clean up replaced files only after the database update succeeds
            const toDelete = [previousAvatarToRemove, previousSourceToRemove].filter(Boolean);
            if (toDelete.length > 0) {
                await safeDeleteAvatarFiles(toDelete);
            }

            res.status(200).json({
                message: "Profile picture updated successfully.",
                avatar: formatAvatarResponse(user.avatar)
            });
        } catch (error) {
            await safeDeleteAvatarFiles(newlyWrittenFiles);
            console.error("Update Avatar Error:", error);
            res.status(500).json({
                message: "Failed to save profile picture."
            });
        }
    }
);

app.delete("/api/users/me/avatar", authMiddleware, async (req, res) => {
    try {
        const user = await User.findById(req.user.userId).select("avatar");
        if (!user) {
            return res.status(404).json({
                message: "User not found."
            });
        }

        const filesToRemove = [
            user.avatar?.filename,
            user.avatar?.sourceFilename
        ].filter(Boolean);

        user.avatar = null;
        await user.save();

        if (filesToRemove.length > 0) {
            await safeDeleteAvatarFiles(filesToRemove);
        }

        res.status(200).json({
            message: "Profile picture removed.",
            avatar: formatAvatarResponse(null)
        });
    } catch (error) {
        console.error("Delete Avatar Error:", error);
        res.status(500).json({
            message: "Failed to remove profile picture."
        });
    }
});

if (FRONTEND_DIST_DIR) {
    // SPA fallback for client-side routes (Express 5 regex syntax; excludes /api)
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
        res.sendFile(path.join(FRONTEND_DIST_DIR, "index.html"));
    });
}

let activeHttpServer = null;
let isShuttingDown = false;

const shutdownServer = async () => {
    if (isShuttingDown) return;
    isShuttingDown = true;

    try {
        if (activeHttpServer) {
            await new Promise((resolve) => {
                activeHttpServer.close(() => resolve());
            });
        }
        if (mongoose.connection.readyState !== 0) {
            await mongoose.connection.close();
        }
    } catch {
        // Ignore shutdown errors during exit
    } finally {
        process.exit(0);
    }
};

process.on("SIGTERM", shutdownServer);
process.on("SIGINT", shutdownServer);

if (process.parentPort) {
    process.parentPort.on("message", (event) => {
        const data = event?.data ?? event;
        if (data && data.type === "shutdown") {
            shutdownServer();
        } else if (data && data.type === "retry-db") {
            connectDB({ allowFailure: true, serverSelectionTimeoutMS: 3500 }).then((result) => {
                try {
                    process.parentPort.postMessage({
                        type: "db-status",
                        connected: result.connected,
                        error: result.error
                    });
                } catch {
                    // Ignore closed port
                }
            });
        }
    });
}

const startServer = async () => {
    const moduleLoadMs = Date.now() - SERVER_ENTRY_TIME_MS;
    const allowDegraded = process.env.DOCUMIND_ALLOW_DEGRADED_START === "true";
    const dbResult = await connectDB({ allowFailure: allowDegraded });
    const dbConnectMs = dbResult.durationMs ?? 0;

    const listenPort = process.env.PORT !== undefined && process.env.PORT !== ""
        ? Number(process.env.PORT)
        : Number(PORT);

    const listenStartMs = Date.now();
    activeHttpServer = app.listen(listenPort, HOST, () => {
        const listenMs = Date.now() - listenStartMs;
        const backendTotalMs = Date.now() - SERVER_ENTRY_TIME_MS;
        const address = activeHttpServer.address();
        const actualPort = typeof address === "object" && address ? address.port : listenPort;
        const origin = `http://${HOST}:${actualPort}`;
        activeAllowedOrigins.add(origin);

        console.log(
            `[STARTUP_TIMING] backend moduleLoad=${moduleLoadMs}ms dbConnect=${dbConnectMs}ms listen=${listenMs}ms total=${backendTotalMs}ms`
        );
        console.log(`Server running on ${origin}`);

        if (process.parentPort) {
            try {
                process.parentPort.postMessage({
                    type: "ready",
                    host: HOST,
                    port: actualPort,
                    url: origin,
                    dbConnected: dbResult.connected,
                    dbError: dbResult.error,
                    timings: {
                        moduleLoadMs,
                        dbConnectMs,
                        listenMs,
                        backendTotalMs
                    }
                });
            } catch {
                // Ignore closed port
            }
        }

        // Run nonessential Ollama model preload asynchronously in the background
        // so it never blocks Express readiness or workspace opening.
        if (dbResult.connected) {
            setImmediate(() => {
                preloadModel().catch((err) => {
                    console.error("DocuMind preload unexpected error:", err?.message || err);
                });
            });
        }
    });

    activeHttpServer.on("error", (err) => {
        console.error("Server listen error:", err?.message || err);
        if (process.parentPort) {
            try {
                process.parentPort.postMessage({
                    type: "error",
                    message: err?.message || "Failed to start local backend server."
                });
            } catch {
                // Ignore closed port
            }
        }
        process.exit(1);
    });
};

startServer();
