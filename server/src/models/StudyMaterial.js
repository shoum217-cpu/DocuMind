const mongoose = require("mongoose");

const studyMaterialSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true,
    },

    title: {
        type: String,
        required: true,
        trim: true
    },
    category: {
        type: String,
        enum: ["summaries", "flashcards", "quizzes", "notes"],
        required: true
    },
    actionType: {
        type: String,
        required: true,
        trim: true
    },
    content: {
        type: String,
        required: true
    },
    excerpt: {
        type: String,
        default: ""
    },
    sourceDocumentIds: {
        type: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Document"
            }
        ],
        default: []
    },
    sourceDocumentName: {
        type: String,
        default: "General Study Workspace"
    },
    chatId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Chat",
        default: null
    },
    sourceMessageId: {
        type: String,
        default: null
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model("StudyMaterial", studyMaterialSchema);
