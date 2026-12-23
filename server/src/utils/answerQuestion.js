const mongoose = require("mongoose");
const Document = require("../models/Document");
const searchChunks = require("./searchChunks");

const MAX_HISTORY_MESSAGES = 5;

const sanitizeHistory = (history) => {
    if (!Array.isArray(history)) return [];

    return history
        .filter(
            (msg) =>
                msg &&
                (msg.role === "user" || msg.role === "assistant") &&
                typeof msg.content === "string" &&
                msg.content.trim().length > 0
        )
        .slice(-MAX_HISTORY_MESSAGES)
        .map((msg) => ({
            role: msg.role,
            content: msg.content.trim().slice(0, 600)
        }));
};

const sanitizeDocumentIds = (documentIds) => {
    if (!Array.isArray(documentIds)) return [];

    const uniqueIds = [];
    for (const id of documentIds) {
        const strId = id ? String(id).trim() : "";
        if (!strId) continue;
        if (!mongoose.Types.ObjectId.isValid(strId)) {
            const err = new Error("Invalid document ID provided.");
            err.statusCode = 400;
            throw err;
        }
        if (!uniqueIds.includes(strId)) {
            uniqueIds.push(strId);
        }
    }

    return uniqueIds;
};

const buildRetrievalQuery = (question, history) => {
    const recentUserMessages = history
        .filter((msg) => msg.role === "user")
        .slice(-2)
        .map((msg) => msg.content.slice(0, 220));

    if (recentUserMessages.length === 0) {
        return question;
    }

    return `${recentUserMessages.join("\n")}\n${question}`;
};

const answerQuestion = async (question, history = [], documentIds = []) => {
    const cleanHistory = sanitizeHistory(history);
    const cleanDocumentIds = sanitizeDocumentIds(documentIds);
    const isScoped = cleanDocumentIds.length > 0;

    if (!isScoped) {
        return "No document is attached to this conversation. Please upload a PDF first.";
    }

    const existingDocs = await Document.find({
        _id: { $in: cleanDocumentIds }
    }).select("_id");

    if (existingDocs.length === 0) {
        return "The selected document could not be found. Please upload or select a valid document.";
    }

    const validDocumentIds = existingDocs.map((doc) => doc._id.toString());
    console.log("RAG scope:", validDocumentIds);

    const retrievalQuery = buildRetrievalQuery(question, cleanHistory);

    // Retrieve relevant PDF chunks (scoped to selected documentIds when provided)
    const relevantChunks = await searchChunks(retrievalQuery, 3, {
        documentIds: validDocumentIds
    });

    if (relevantChunks.length === 0) {
        return isScoped
            ? "I couldn't find relevant information in the selected document."
            : "I couldn't find relevant information in your uploaded documents.";
    }

    // Combine retrieved text
    const context = relevantChunks
        .map((chunk) => chunk.text)
        .join("\n\n");

    // Ask Qwen using retrieved context and previous conversation turns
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

Answer the user's question using the provided document context and conversation history.

Instructions:
- Use the provided document as the primary source for answering questions.
- Use conversation history to understand follow-up questions and references.
- Preserve the terminology and explanations used in the document.
- You may explain concepts demonstrated through examples or code, even if they are not explicitly defined. Clearly label such explanations as interpretations or additional explanations.
- Do not invent document content or make unsupported claims.
- If the document only partly answers the question, first state briefly what the document says, then add a section titled "General Explanation (Outside the Document)" that answers the question concisely using your own knowledge.
- If the document says nothing relevant, say so in one sentence, then give the answer under "General Explanation (Outside the Document)".
- Never refuse to answer just because the document lacks a direct comparison or opinion.
- Never reveal internal reasoning, analysis, planning, or thought processes.
- Never narrate what you are checking or what you intend to do.
- Respond directly to the user's question without unnecessary introductions.
- Explain concepts clearly and in a student-friendly manner.
- Keep answers focused and avoid unnecessary repetition.
- Format responses using clean Markdown, including headings, bullet points, tables, and fenced code blocks where appropriate.
- Keep answers under 250 words unless the user asks for more detail. Always finish your last sentence.

Document context:
${context}`
                    },
                    ...cleanHistory,
                    {
                        role: "user",
                        content: question
                    }
                ],

                stream: false,
                think: false,
                keep_alive: "30m",

                options: {
                    num_predict: 700
                }
            })
        }
    );

    const data = await response.json();
    
    console.log(
        "prompt tokens:", data.prompt_eval_count,
        "| output tokens:", data.eval_count,
        "| total sec:", (data.total_duration / 1e9).toFixed(1)
    );

    if (!response.ok) {
        throw new Error(data.error || "AI response generation failed.");
    }

    let answer = data.message.content || "";

    // Remove any leaked reasoning: everything up to a closing </think>, plus any <think>...</think> blocks
    answer = answer.replace(/^[\s\S]*?<\/think>/i, "");
    answer = answer.replace(/<think>[\s\S]*?<\/think>/gi, "");

    if (data.done_reason === "length") {
        const lastEnd = Math.max(
            answer.lastIndexOf(". "),
            answer.lastIndexOf(".\n"),
            answer.lastIndexOf("? "),
            answer.lastIndexOf("! ")
        );
        if (lastEnd > 0) {
            answer = answer.slice(0, lastEnd + 1);
        }
        answer += "\n\n*(Answer shortened. Ask me to continue for more.)*";
    }

    return answer.trim();
};

module.exports = answerQuestion;
