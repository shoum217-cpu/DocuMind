const answerQuestion = require("./utils/answerQuestion");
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
require("dotenv").config();

const connectDB = require("./config/db");
const Document = require("./models/Document");
const Chat = require("./models/Chat");
const StudyMaterial = require("./models/StudyMaterial");

const app = express();

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, path.join(__dirname, "../uploads"));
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

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
    res.send("DocuMind Backend is running!");
});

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

const PORT = process.env.PORT || 5000;


app.get("/api/documents", async (req, res) => {
    try {
        const documents = await Document.find().sort({ uploadedAt: -1 });

        res.status(200).json({
            documents: documents
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

app.get("/api/documents/:id/file", async (req, res) => {
    try {
        const document = await Document.findById(req.params.id);

        if (!document) {
            return res.status(404).json({
                message: "Document not found."
            });
        }

        const filePath = path.join(__dirname, "..", document.filePath);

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

app.delete("/api/documents/:id", async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "Invalid document ID."
            });
        }

        const document = await Document.findById(id);

        if (!document) {
            return res.status(404).json({
                message: "Document not found."
            });
        }

        // Resolve the stored file path and verify it stays strictly inside server/uploads
        const uploadsDir = path.resolve(__dirname, "../uploads");
        const resolvedFilePath = path.resolve(__dirname, "..", document.filePath || "");
        const relativePath = path.relative(uploadsDir, resolvedFilePath);
        const isInsideUploads =
            Boolean(relativePath) &&
            !relativePath.startsWith("..") &&
            !path.isAbsolute(relativePath);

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
        const chunkDeleteResult = await Chunk.deleteMany({ documentId: document._id });
        await Document.findByIdAndDelete(document._id);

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

app.post("/api/documents/upload", upload.single("file"), async (req, res) => {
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
            filename: req.file.filename,
            originalName: req.file.originalname,
            fileSize: req.file.size,
            filePath: `uploads/${req.file.filename}`,
            extractedText: extractedText
        });

        // Split extracted text into chunks
        const chunks = chunkText(extractedText);

        // Generate embeddings and save chunks
        for (let i = 0; i < chunks.length; i++) {
            const embedding = await generateEmbedding(chunks[i]);

            await Chunk.create({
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

app.post("/api/ai/chat", async (req, res) => {
    try {
        const { prompt } = req.body;

        if (!prompt) {
            return res.status(400).json({
                message: "Please provide a prompt."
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

app.post("/api/ai/ask", async (req, res) => {
    try {
        const { question, history, documentIds } = req.body;

        if (!question || !question.trim()) {
            return res.status(400).json({
                message: "Please provide a question."
            });
        }

        const safeHistory = Array.isArray(history) ? history : [];
        const safeDocumentIds = Array.isArray(documentIds) ? documentIds : [];
        const answer = await answerQuestion(question, safeHistory, safeDocumentIds);

        res.json({
            answer: answer
        });

    } catch (error) {
        console.error("AI Ask Error:", error);

        res.status(500).json({
            message: error.message
        });
    }
});

app.get("/api/chats", async (req, res) => {
    try {
        const chats = await Chat.find().sort({ updatedAt: -1 });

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

app.post("/api/chats", async (req, res) => {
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
        const newChat = await Chat.create({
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


app.patch("/api/chats/:id", async (req, res) => {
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

            updates.documentIds = validIds;
        }

        const updatedChat = await Chat.findByIdAndUpdate(
            id,
            { $set: updates },
            { new: true, runValidators: true }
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

app.delete("/api/chats/:id", async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "Invalid conversation ID."
            });
        }

        const deletedChat = await Chat.findByIdAndDelete(id);

        if (!deletedChat) {
            return res.status(404).json({
                message: "Conversation not found."
            });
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

app.get("/api/study-materials", async (req, res) => {
    try {
        const { category } = req.query;
        const filter = {};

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

app.post("/api/study-materials", async (req, res) => {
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

        let validChatId = null;
        if (chatId) {
            if (!mongoose.Types.ObjectId.isValid(chatId)) {
                return res.status(400).json({
                    message: "Invalid chat ID."
                });
            }
            validChatId = String(chatId);
        }

        const cleanSourceMessageId =
            typeof sourceMessageId === "string" && sourceMessageId.trim()
                ? sourceMessageId.trim()
                : null;

        const payload = {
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
            const existingOrUpdated = await StudyMaterial.findOneAndUpdate(
                { chatId: validChatId, sourceMessageId: cleanSourceMessageId },
                {
                    $set: payload,
                    $setOnInsert: { createdAt: new Date() }
                },
                { new: true, upsert: true, runValidators: true }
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

app.delete("/api/study-materials/:id", async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "Invalid study material ID."
            });
        }

        const deleted = await StudyMaterial.findByIdAndDelete(id);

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

const startServer = async () => {
    await connectDB();

    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });
};

startServer();
