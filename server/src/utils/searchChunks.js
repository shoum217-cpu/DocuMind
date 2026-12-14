const mongoose = require("mongoose");
const Chunk = require("../models/Chunk");
const generateEmbedding = require("./generateEmbedding");
const cosineSimilarity = require("./cosineSimilarity");

const searchChunks = async (query, limitOrOptions = 3, optionsArg = {}) => {
    const limit = typeof limitOrOptions === "number" ? limitOrOptions : (limitOrOptions?.limit ?? 3);
    const options = typeof limitOrOptions === "object" && limitOrOptions !== null ? limitOrOptions : optionsArg;
    const rawDocumentIds = Array.isArray(options?.documentIds) ? options.documentIds : [];

    let chunkFilter = {};

    if (rawDocumentIds.length > 0) {
        const validObjectIds = rawDocumentIds
            .filter((id) => mongoose.Types.ObjectId.isValid(id))
            .map((id) => new mongoose.Types.ObjectId(id));

        if (validObjectIds.length === 0) {
            return [];
        }

        chunkFilter = { documentId: { $in: validObjectIds } };
    }

    // Fetch matching chunks (filtered by documentId when scoped, or all chunks for general questions)
    const chunks = await Chunk.find(chunkFilter);

    if (chunks.length === 0) {
        return [];
    }

    // Convert user's question into an embedding
    const queryEmbedding = await generateEmbedding(query);

    // Calculate similarity scores
    const results = chunks.map((chunk) => ({
        text: chunk.text,
        documentId: chunk.documentId,
        chunkIndex: chunk.chunkIndex,
        score: cosineSimilarity(queryEmbedding, chunk.embedding)
    }));

    // Sort by highest similarity
    results.sort((a, b) => b.score - a.score);

    // Return the top matching chunks
    return results.slice(0, limit);
};

module.exports = searchChunks;
