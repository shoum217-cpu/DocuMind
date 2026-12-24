const crypto = require("crypto");
const path = require("path");

const AVATARS_DIR = path.resolve(__dirname, "../../uploads/avatars");

const MAX_SOURCE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_PROCESSED_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_IMAGE_DIMENSION = 4096;
const MAX_PROCESSED_DIMENSION = 1024;

const ALLOWED_MIME_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp"
]);

function isPngSignature(buf) {
    if (!buf || buf.length < 24) return false;
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    for (let i = 0; i < sig.length; i += 1) {
        if (buf[i] !== sig[i]) return false;
    }
    return buf.toString("ascii", 12, 16) === "IHDR";
}

function parsePngDimensions(buf) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (!width || !height) {
        return null;
    }
    return {
        mimeType: "image/png",
        ext: ".png",
        width,
        height
    };
}

function isJpegSignature(buf) {
    return Boolean(buf && buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff);
}

function parseJpegDimensions(buf) {
    let offset = 2;
    const len = buf.length;

    while (offset < len) {
        if (buf[offset] !== 0xff) {
            offset += 1;
            continue;
        }
        while (offset < len && buf[offset] === 0xff) {
            offset += 1;
        }
        if (offset >= len) break;

        const marker = buf[offset];
        offset += 1;

        if (marker === 0xd9 || marker === 0xda) {
            break;
        }
        if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
            continue;
        }

        if (offset + 2 > len) break;
        const segmentLength = buf.readUInt16BE(offset);
        if (segmentLength < 2 || offset + segmentLength > len) {
            break;
        }

        const isSofMarker =
            marker >= 0xc0 &&
            marker <= 0xcf &&
            marker !== 0xc4 &&
            marker !== 0xc8 &&
            marker !== 0xcc;

        if (isSofMarker) {
            if (offset + 7 > len) return null;
            const height = buf.readUInt16BE(offset + 3);
            const width = buf.readUInt16BE(offset + 5);
            if (!width || !height) return null;
            return {
                mimeType: "image/jpeg",
                ext: ".jpg",
                width,
                height
            };
        }

        offset += segmentLength;
    }

    return null;
}

function isWebpSignature(buf) {
    return Boolean(
        buf &&
            buf.length >= 16 &&
            buf.toString("ascii", 0, 4) === "RIFF" &&
            buf.toString("ascii", 8, 12) === "WEBP"
    );
}

function parseWebpDimensions(buf) {
    const fourCC = buf.toString("ascii", 12, 16);

    if (fourCC === "VP8X" && buf.length >= 30) {
        const width = 1 + buf.readUIntLE(24, 3);
        const height = 1 + buf.readUIntLE(27, 3);
        if (!width || !height) return null;
        return { mimeType: "image/webp", ext: ".webp", width, height };
    }

    if (fourCC === "VP8L" && buf.length >= 25 && buf[20] === 0x2f) {
        const bits = buf.readUInt32LE(21);
        const width = (bits & 0x3fff) + 1;
        const height = ((bits >> 14) & 0x3fff) + 1;
        if (!width || !height) return null;
        return { mimeType: "image/webp", ext: ".webp", width, height };
    }

    if (
        fourCC === "VP8 " &&
        buf.length >= 30 &&
        buf[23] === 0x9d &&
        buf[24] === 0x01 &&
        buf[25] === 0x2a
    ) {
        const width = buf.readUInt16LE(26) & 0x3fff;
        const height = buf.readUInt16LE(28) & 0x3fff;
        if (!width || !height) return null;
        return { mimeType: "image/webp", ext: ".webp", width, height };
    }

    return null;
}

function validateImageBuffer(buffer, { maxBytes, maxDimension }) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        return { valid: false, message: "Uploaded image file is empty." };
    }

    if (buffer.length > maxBytes) {
        const maxMb = Math.round(maxBytes / (1024 * 1024));
        return {
            valid: false,
            message: `Image exceeds the ${maxMb} MB size limit.`
        };
    }

    let parsed = null;
    if (isPngSignature(buffer)) {
        parsed = parsePngDimensions(buffer);
    } else if (isJpegSignature(buffer)) {
        parsed = parseJpegDimensions(buffer);
    } else if (isWebpSignature(buffer)) {
        parsed = parseWebpDimensions(buffer);
    } else {
        return {
            valid: false,
            message: "Unsupported image format. Please upload a JPG, PNG, or WEBP image."
        };
    }

    if (!parsed) {
        return {
            valid: false,
            message: "The uploaded image appears corrupted or unreadable."
        };
    }

    if (parsed.width > maxDimension || parsed.height > maxDimension) {
        return {
            valid: false,
            message: `Image dimensions exceed the maximum allowed ${maxDimension}x${maxDimension}px.`
        };
    }

    return {
        valid: true,
        ...parsed
    };
}

function resolveAvatarPath(filename) {
    if (!filename || typeof filename !== "string") return null;
    const baseName = path.basename(filename);
    if (baseName !== filename) return null;
    const resolved = path.resolve(AVATARS_DIR, baseName);
    const rel = path.relative(AVATARS_DIR, resolved);
    if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
        return null;
    }
    return resolved;
}

function generateAvatarFilename(userId, suffix, ext) {
    const token = crypto.randomBytes(12).toString("hex");
    const safeUserId = String(userId).replace(/[^a-zA-Z0-9_-]/g, "");
    return `${safeUserId}-${suffix}-${Date.now()}-${token}${ext}`;
}

function sanitizeAvatarEdits(rawEdits, fallbackCornerRadius = 25) {
    if (!rawEdits || typeof rawEdits !== "object") {
        return null;
    }

    const clampNum = (value, min, max, def) => {
        const n = Number(value);
        if (!Number.isFinite(n)) return def;
        return Math.min(max, Math.max(min, n));
    };

    const allowedFilters = new Set([
        "original",
        "bw",
        "warm",
        "cool",
        "vintage",
        "vivid"
    ]);
    const filterId = allowedFilters.has(rawEdits.filterId)
        ? rawEdits.filterId
        : "original";

    const adj =
        rawEdits.adjustments && typeof rawEdits.adjustments === "object"
            ? rawEdits.adjustments
            : {};

    return {
        zoom: clampNum(rawEdits.zoom, 1, 4, 1),
        normPanX: clampNum(rawEdits.normPanX, -2, 2, 0),
        normPanY: clampNum(rawEdits.normPanY, -2, 2, 0),
        rotate90: [0, 90, 180, 270].includes(Number(rawEdits.rotate90))
            ? Number(rawEdits.rotate90)
            : 0,
        fineRotation: clampNum(rawEdits.fineRotation, -45, 45, 0),
        flipH: Boolean(rawEdits.flipH),
        flipV: Boolean(rawEdits.flipV),
        cornerRadius: Math.round(
            clampNum(rawEdits.cornerRadius, 0, 50, fallbackCornerRadius)
        ),
        filterId,
        filterIntensity: Math.round(clampNum(rawEdits.filterIntensity, 0, 100, 100)),
        adjustments: {
            brightness: Math.round(clampNum(adj.brightness, -50, 50, 0)),
            contrast: Math.round(clampNum(adj.contrast, -50, 50, 0)),
            saturation: Math.round(clampNum(adj.saturation, -50, 50, 0)),
            exposure: Math.round(clampNum(adj.exposure, -50, 50, 0)),
            warmth: Math.round(clampNum(adj.warmth, -50, 50, 0))
        }
    };
}

module.exports = {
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
};
