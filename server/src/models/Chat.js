const mongoose = require("mongoose");

const attachmentSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true
        },
        size: {
            type: String,
            default: ""
        },
        kind: {
            type: String,
            enum: ["image", "document"],
            default: "document"
        }
    },
    { _id: false }
);

const messageSchema = new mongoose.Schema(
    {
        id: {
            type: String,
            required: true
        },
        role: {
            type: String,
            enum: ["user", "assistant"],
            required: true
        },
        content: {
            type: String,
            default: ""
        },
        attachments: {
            type: [attachmentSchema],
            default: undefined
        },
        timestamp: {
            type: String,
            default: "Just now"
        }
    },
    { _id: false }
);

const chatSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true,
        trim: true
    },
    documentName: {
        type: String,
        default: "General Study Workspace"
    },
    documentIds: {
        type: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Document"
            }
        ],
        default: []
    },
    pinned: {
        type: Boolean,
        default: false
    },
    messages: {
        type: [messageSchema],
        default: []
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

module.exports = mongoose.model("Chat", chatSchema);
