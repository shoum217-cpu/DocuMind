const fs = require("fs/promises");
const { PDFParse } = require("pdf-parse");

const extractPDF = async (filePath) => {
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

// fs.readFile() -> Reads the PDF from your uploads folder.
// new PDFParse() -> Creates a PDF parser.
// parser.getText() -> Extracts the text from the PDF.
// result.text -> Contains the extracted text.
// parser.destroy() -> Releases parser resources.
// module.exports -> Makes the function available to other files.