const fs = require("fs/promises");
const path = require("path");
const { pathToFileURL } = require("url");

let cachedPDFParse = null;
let loadError = null;

/**
 * Ensures genuine canvas globals (DOMMatrix, ImageData, Path2D) are available
 * before loading pdf-parse / pdfjs-dist.
 *
 * Inside Electron's utilityProcess (process.versions.electron && process.type === "utility"),
 * pdfjs-dist skips its built-in Node.js detection and fails to load @napi-rs/canvas
 * automatically, causing `ReferenceError: DOMMatrix is not defined` at module evaluation.
 * Initializing the real constructors from @napi-rs/canvas fixes this permanently.
 */
function ensureCanvasGlobals() {
    const needsGlobals =
        typeof globalThis.DOMMatrix === "undefined" ||
        typeof globalThis.ImageData === "undefined" ||
        typeof globalThis.Path2D === "undefined";

    if (!needsGlobals) {
        return;
    }

    let canvasModule;
    try {
        canvasModule = require("@napi-rs/canvas");
    } catch (err) {
        const error = new Error(
            `PDF graphics dependency (@napi-rs/canvas) failed to load: ${err.message}`
        );
        error.cause = err;
        throw error;
    }

    if (typeof globalThis.DOMMatrix === "undefined" && canvasModule.DOMMatrix) {
        globalThis.DOMMatrix = canvasModule.DOMMatrix;
    }
    if (typeof globalThis.ImageData === "undefined" && canvasModule.ImageData) {
        globalThis.ImageData = canvasModule.ImageData;
    }
    if (typeof globalThis.Path2D === "undefined" && canvasModule.Path2D) {
        globalThis.Path2D = canvasModule.Path2D;
    }

    if (typeof globalThis.DOMMatrix === "undefined") {
        throw new Error(
            "PDF graphics dependency (@napi-rs/canvas) did not provide a valid DOMMatrix implementation."
        );
    }
}

/**
 * Lazily loads pdf-parse so a PDF dependency issue never crashes server startup.
 */
function getPDFParse() {
    if (cachedPDFParse) {
        return cachedPDFParse;
    }
    if (loadError) {
        throw loadError;
    }

    try {
        ensureCanvasGlobals();
        const pdfParseModule = require("pdf-parse");
        if (!pdfParseModule || typeof pdfParseModule.PDFParse !== "function") {
            throw new Error("pdf-parse module did not export a valid PDFParse class.");
        }
        const PDFParse = pdfParseModule.PDFParse;

        // Inside Electron's utilityProcess (process.type === "utility"), pdfjs-dist also
        // skips its automatic workerSrc setup. Point it explicitly at the bundled worker.
        if (typeof PDFParse.setWorker === "function") {
            const pdfParseEntry = require.resolve("pdf-parse");
            const workerPath = path.join(path.dirname(pdfParseEntry), "pdf.worker.mjs");
            PDFParse.setWorker(pathToFileURL(workerPath).href);
        }

        cachedPDFParse = PDFParse;
        return cachedPDFParse;
    } catch (err) {
        const wrapped = new Error(
            `PDF processing engine could not be initialized: ${err.message}`
        );
        wrapped.cause = err;
        loadError = wrapped;
        throw wrapped;
    }
}

const extractPDF = async (filePath) => {
    const PDFParse = getPDFParse();
    const fileBuffer = await fs.readFile(filePath);

    const parser = new PDFParse({
        data: new Uint8Array(fileBuffer)
    });

    try {
        const result = await parser.getText();
        return result.text;
    } finally {
        await parser.destroy();
    }
};

module.exports = extractPDF;
