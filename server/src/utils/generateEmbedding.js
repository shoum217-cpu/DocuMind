const generateEmbedding = async (text) => {
    const response = await fetch(
        `${process.env.OLLAMA_URL}/api/embed`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model: process.env.EMBEDDING_MODEL,
                input: text
            })
        }
    );

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error || "Embedding generation failed.");
    }

    return data.embeddings[0];
};

module.exports = generateEmbedding;
