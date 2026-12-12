const extractPDF = require("./utils/extractPDF");
const multer = require("multer");
const path = require("path");
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const connectDB = require("./config/db");
const Document = require("./models/Document");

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

app.get("/api/health", (req, res) => {
    res.json({
        status: "OK",
        message: "Backend is working!"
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

app.post("/api/documents/upload", upload.single("file"), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                message: "Please upload a PDF file."
            });
        }

        const extractedText = await extractPDF(req.file.path);

        const newDocument = await Document.create({
            filename: req.file.filename,
            originalName: req.file.originalname,
            fileSize: req.file.size,
            filePath: `uploads/${req.file.filename}`,
            extractedText: extractedText
        });

        res.status(201).json({
            message: "PDF uploaded successfully!",
            document: newDocument
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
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
