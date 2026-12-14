const Chunk = require("../models/Chunk");
const generateEmbedding = require("./generateEmbedding");
const cosineSimilarity = require("./cosineSimilarity");

const searchChunks = async (query, limit = 3) => {
    // Convert user's question into an embedding
    const queryEmbedding = await generateEmbedding(query);

    // Fetch all stored chunks
    const chunks = await Chunk.find();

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
