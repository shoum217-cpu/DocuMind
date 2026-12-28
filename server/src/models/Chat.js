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
        },
        imageId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "ChatImage",
            default: undefined
        },
        mimeType: {
            type: String,
            default: undefined
        },
        width: {
            type: Number,
            default: undefined
        },
        height: {
            type: Number,
            default: undefined
        }
    },
    { _id: false }
);

const messageSchema = new mongoose.Schema({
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
    },
    versions: {
        type: [String],
        default: undefined
    },
    activeVersionIndex: {
        type: Number,
        default: undefined
    },
    documentIds: {
        type: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Document"
            }
        ],
        default: undefined
    },
    imageIds: {
        type: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "ChatImage"
            }
        ],
        default: undefined
    },
    userMessageId: {
        type: String,
        default: undefined
    }
},
    { _id: false }
);

const chatSchema = new mongoose.Schema({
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
