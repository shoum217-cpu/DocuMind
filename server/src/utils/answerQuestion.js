const searchChunks = require("./searchChunks");

const answerQuestion = async (question) => {
    // Retrieve relevant PDF chunks
    const relevantChunks = await searchChunks(question);

    if (relevantChunks.length === 0) {
        return "I couldn't find relevant information in your uploaded documents.";
    }

    // Combine retrieved text
    const context = relevantChunks
        .map((chunk) => chunk.text)
        .join("\n\n");

    // Ask Qwen using retrieved context
    const response = await fetch(
        `${process.env.OLLAMA_URL}/api/chat`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model: process.env.LLM_MODEL,
                messages: [
                    {
                        role: "system",
                        content: `You are DocuMind, an AI study assistant.

Answer the user's question using the provided document context.

Instructions:
- Use information from the document as your primary source.
- You may explain concepts demonstrated through code examples, even if the document does not explicitly define them.
- Clearly distinguish between information explicitly stated in the document and explanations inferred from its examples.
- If the document does not contain enough information to answer something, mention that limitation.
- Do not invent document content or make unsupported claims.
- Explain concepts clearly and in a student-friendly manner.

Document context:
${context}`
                    },
                    {
                        role: "user",
                        content: question
                    }
                ],
                stream: false
            })
        }
    );

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error || "AI response generation failed.");
    }

    return data.message.content;
};

module.exports = answerQuestion;
