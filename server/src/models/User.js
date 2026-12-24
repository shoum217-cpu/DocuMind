const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
    username: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true
    },

    email: {
        type: String,
        trim: true,
        lowercase: true,
        sparse: true,
        unique: true
    },

    passwordHash: {
        type: String,
        required: true
    },

    recoveryKeyHash: {
        type: String,
        default: null
    },

    avatar: {
        type: {
            filename: { type: String, default: null },
            mimeType: { type: String, default: null },
            size: { type: Number, default: 0 },
            width: { type: Number, default: 0 },
            height: { type: Number, default: 0 },
            cornerRadius: { type: Number, min: 0, max: 50, default: 25 },
            sourceFilename: { type: String, default: null },
            sourceMimeType: { type: String, default: null },
            edits: { type: mongoose.Schema.Types.Mixed, default: null },
            updatedAt: { type: Date, default: null }
        },
        default: null
    }

}, {
    timestamps: true
});

module.exports = mongoose.model("User", userSchema);