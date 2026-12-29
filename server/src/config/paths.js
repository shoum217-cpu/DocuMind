const fs = require("fs");
const path = require("path");

const IS_PACKAGED = process.env.DOCUMIND_PACKAGED === "true";
const SERVER_ROOT = path.resolve(__dirname, "../..");

// In production, Electron passes DOCUMIND_DATA_DIR = app.getPath("userData").
// In development, keep the existing server/uploads layout untouched.
const DATA_ROOT = process.env.DOCUMIND_DATA_DIR
    ? path.resolve(process.env.DOCUMIND_DATA_DIR)
    : SERVER_ROOT;

const DOCUMENTS_DIR = process.env.DOCUMENTS_DIR
    ? path.resolve(process.env.DOCUMENTS_DIR)
    : IS_PACKAGED || process.env.DOCUMIND_DATA_DIR
      ? path.join(DATA_ROOT, "uploads", "documents")
      : path.join(SERVER_ROOT, "uploads");

const CHAT_IMAGES_DIR = process.env.CHAT_IMAGES_DIR
    ? path.resolve(process.env.CHAT_IMAGES_DIR)
    : path.join(DATA_ROOT, "uploads", "images");

const AVATARS_DIR = process.env.AVATARS_DIR
    ? path.resolve(process.env.AVATARS_DIR)
    : path.join(DATA_ROOT, "uploads", "avatars");

const CONFIG_DIR = path.join(DATA_ROOT, "config");
const LOGS_DIR = path.join(DATA_ROOT, "logs");

function ensureDataDirectories() {
    for (const dir of [DOCUMENTS_DIR, CHAT_IMAGES_DIR, AVATARS_DIR, CONFIG_DIR, LOGS_DIR]) {
        fs.mkdirSync(dir, { recursive: true });
    }
}

function isStrictlyInsideDir(baseDir, candidatePath) {
    const resolvedBase = path.resolve(baseDir);
    const resolvedCandidate = path.resolve(candidatePath);
    const rel = path.relative(resolvedBase, resolvedCandidate);
    return Boolean(rel) && !rel.startsWith("..") && !path.isAbsolute(rel);
}

/**
 * Safely resolve a stored document file path inside DOCUMENTS_DIR.
 * Supports:
 * - "uploads/documents/<file>" (production relative format)
 * - "uploads/<file>" (development relative format)
 * - "<file>" (filename-only fallback)
 */
function resolveDocumentPath(storedFilePath) {
    if (!storedFilePath || typeof storedFilePath !== "string") {
        return null;
    }

    const normalized = storedFilePath.replace(/\\/g, "/").trim();
    const baseName = path.basename(normalized);
    if (!baseName || baseName === "." || baseName === "..") {
        return null;
    }

    // Try exact relative resolution under DATA_ROOT first when inside DOCUMENTS_DIR
    const candidateFromRoot = path.resolve(DATA_ROOT, normalized);
    if (isStrictlyInsideDir(DOCUMENTS_DIR, candidateFromRoot)) {
        return candidateFromRoot;
    }

    // Fall back to resolving the basename strictly inside DOCUMENTS_DIR
    const candidateInDocsDir = path.resolve(DOCUMENTS_DIR, baseName);
    if (isStrictlyInsideDir(DOCUMENTS_DIR, candidateInDocsDir)) {
        return candidateInDocsDir;
    }

    return null;
}

function toStoredDocumentPath(filename) {
    const safeName = path.basename(String(filename || ""));
    if (IS_PACKAGED || process.env.DOCUMIND_DATA_DIR) {
        return `uploads/documents/${safeName}`;
    }
    return `uploads/${safeName}`;
}

module.exports = {
    IS_PACKAGED,
    DATA_ROOT,
    DOCUMENTS_DIR,
    CHAT_IMAGES_DIR,
    AVATARS_DIR,
    CONFIG_DIR,
    LOGS_DIR,
    ensureDataDirectories,
    isStrictlyInsideDir,
    resolveDocumentPath,
    toStoredDocumentPath
};
