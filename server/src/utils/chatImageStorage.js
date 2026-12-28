const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");
const { validateImageBuffer, ALLOWED_MIME_TYPES } = require("./avatarValidation");

const CHAT_IMAGES_DIR = process.env.CHAT_IMAGES_DIR
    ? path.resolve(process.env.CHAT_IMAGES_DIR)
    : path.resolve(__dirname, "../../uploads/images");

const MAX_IMAGES_PER_MESSAGE = 4;
const MAX_IMAGE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per image
const MAX_IMAGE_DIMENSION = 4096;
const MAX_TOTAL_PIXELS = 16000000; // 16 MP decoded cap

function validateChatImageBuffer(buffer) {
    const baseCheck = validateImageBuffer(buffer, {
        maxBytes: MAX_IMAGE_FILE_BYTES,
        maxDimension: MAX_IMAGE_DIMENSION
    });
    if (!baseCheck.valid) {
        return baseCheck;
    }

    const totalPixels = baseCheck.width * baseCheck.height;
    if (totalPixels > MAX_TOTAL_PIXELS) {
        return {
            valid: false,
            message: `Image resolution exceeds the ${Math.round(MAX_TOTAL_PIXELS / 1e6)} MP limit.`
        };
    }

    return baseCheck;
}

function resolveChatImagePath(filename) {
    if (!filename || typeof filename !== "string") return null;
    const baseName = path.basename(filename);
    if (baseName !== filename) return null;
    const resolved = path.resolve(CHAT_IMAGES_DIR, baseName);
    const rel = path.relative(CHAT_IMAGES_DIR, resolved);
    if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
        return null;
    }
    return resolved;
}

function generateChatImageFilename(userId, ext) {
    const token = crypto.randomBytes(14).toString("hex");
    const safeUserId = String(userId).replace(/[^a-zA-Z0-9_-]/g, "");
    return `${safeUserId}-img-${Date.now()}-${token}${ext}`;
}

async function safeDeleteChatImageFiles(filenames) {
    for (const name of filenames) {
        const filePath = resolveChatImagePath(name);
        if (!filePath) continue;
        try {
            await fs.unlink(filePath);
        } catch (err) {
            if (err.code !== "ENOENT") {
                console.error("Failed to delete chat image file:", err.message);
            }
        }
    }
}

async function readImageAsBase64(imageRecord) {
    const filePath = resolveChatImagePath(imageRecord?.filename);
    if (!filePath) {
        throw new Error("Invalid image file reference.");
    }
    const buffer = await fs.readFile(filePath);
    return buffer.toString("base64");
}

module.exports = {
    CHAT_IMAGES_DIR,
    ALLOWED_MIME_TYPES,
    MAX_IMAGES_PER_MESSAGE,
    MAX_IMAGE_FILE_BYTES,
    MAX_IMAGE_DIMENSION,
    MAX_TOTAL_PIXELS,
    validateChatImageBuffer,
    resolveChatImagePath,
    generateChatImageFilename,
    safeDeleteChatImageFiles,
    readImageAsBase64
};
