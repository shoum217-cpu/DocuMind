const path = require("path");
const extractPDF = require("./utils/extractPDF");

const testExtraction = async () => {
    try {
        const filePath = path.join(
            __dirname,
            "../uploads/1796977556829.pdf"
        );

        const extractedText = await extractPDF(filePath);

        console.log("PDF TEXT EXTRACTED SUCCESSFULLY!");
        console.log(extractedText);

    } catch (error) {
        console.error("PDF extraction failed:", error.message);
    }
};

testExtraction();