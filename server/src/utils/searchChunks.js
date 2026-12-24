const mongoose = require("mongoose");
const Chunk = require("../models/Chunk");
const generateEmbedding = require("./generateEmbedding");
const cosineSimilarity = require("./cosineSimilarity");

// Extract unique words containing at least three characters
const words = (text) =>
    new Set(
        text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []
    );

module.exports = async function searchChunks(
    query,
    limitOrOptions = 3,
    optionsArg = {}
) {
    // Maintain compatibility with existing function calls
    const opts =
        typeof limitOrOptions === "number"
            ? optionsArg
            : limitOrOptions || {};

    const limit =
        typeof limitOrOptions === "number"
            ? limitOrOptions
            : opts.limit ?? 3;

    const {
        userId,
        documentIds = []
    } = opts;

    const valid = (id) =>
        id != null &&
        mongoose.Types.ObjectId.isValid(id);

    // Ensure a valid authenticated user is provided
    if (!valid(userId)) {
        throw new Error("Valid user ID required.");
    }

    // Validate document IDs
    if (
        !Array.isArray(documentIds) ||
        !documentIds.every(valid)
    ) {
        return [];
    }

    // Preserve user-specific data isolation
    const filter = {
        userId
    };

    if (documentIds.length) {
        filter.documentId = {
            $in: documentIds
        };
    }

    // Retrieve only the required fields
    const rows = await Chunk.find(filter)
        .select("text documentId chunkIndex embedding")
        .lean();

    if (!rows.length) {
        return [];
    }

    // Generate the question embedding
    const vector = await generateEmbedding(query);

    // Extract query keywords
    const terms = [...words(query)];

    // Calculate combined semantic and keyword scores
    const ranked = rows
        .map(
            ({
                text,
                documentId,
                chunkIndex,
                embedding
            }) => {
                const tokens = words(text);

                const hits = terms.filter(
                    (t) => tokens.has(t)
                ).length;

                // Semantic similarity
                const semanticScore =
                    cosineSimilarity(vector, embedding);

                // Keyword matching bonus
                const keywordBonus =
                    0.2 * hits / Math.max(1, terms.length);

                const score =
                    semanticScore + keywordBonus;

                return {
                    text,
                    documentId,
                    chunkIndex,
                    score
                };
            }
        )
        .sort((a, b) => b.score - a.score);

    // Give each selected PDF a chance to contribute
    const chosen = new Set();

    const seen = new Set();

    for (const row of ranked) {
        const key = String(row.documentId);

        if (!seen.has(key)) {
            chosen.add(row);
        }

        seen.add(key);
    }

    // Include highest-scoring chunks
    ranked.slice(0, 3).forEach(
        (row) => chosen.add(row)
    );

    // Retrieve neighbouring chunks for additional context
    if (opts.neighbours) {
        const first = ranked[0];

        for (const row of ranked) {
            if (
                String(row.documentId) ===
                    String(first.documentId) &&
                Math.abs(
                    row.chunkIndex - first.chunkIndex
                ) === 1
            ) {
                chosen.add(row);
            }
        }
    }

    // Combine selected chunks with remaining ranked results
    // and remove duplicate references
    return [
        ...new Set([
            ...chosen,
            ...ranked
        ])
    ].slice(0, limit);
};