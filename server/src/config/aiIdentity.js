// ======================================================
// DOCUMIND APPLICATION IDENTITY & CREATOR CONFIGURATION
// Single source of truth for identity and public creator facts.
// ======================================================

const getConfiguredModel = () =>
    (process.env.LLM_MODEL || "Qwen3").trim();

const getConfiguredEmbeddingModel = () =>
    (process.env.EMBEDDING_MODEL || "nomic-embed-text").trim();

const APP_IDENTITY = Object.freeze({
    name: "DocuMind",
    creator: "Shoumil Mandal",
    development: "Independently designed and developed by Shoumil Mandal.",
    tagline: "Learn anywhere. Stay offline.",
    type: "Offline AI-powered study assistant",
    purpose:
        "Helping students understand and interact with their study materials privately and without requiring an internet connection after initial setup.",
    description:
        "DocuMind is a privacy-first, offline AI study assistant designed to help students learn, understand and revise concepts using locally running artificial intelligence.",
    features: Object.freeze([
        "General AI conversations",
        "PDF-based question answering",
        "Document summarization",
        "AI-generated quizzes",
        "Flashcards",
        "Study assistance",
        "Revision notes",
        "Conversation history",
        "Local document management"
    ]),
    principles: Object.freeze([
        "Privacy-focused design",
        "Offline accessibility after initial setup",
        "Local AI processing",
        "Practical learning assistance"
    ]),
    technology: Object.freeze([
        "React 19",
        "Electron",
        "Vite",
        "Node.js",
        "Express.js",
        "MongoDB",
        "Mongoose",
        "JWT",
        "bcryptjs",
        "Ollama",
        "Retrieval-Augmented Generation",
        "Local embeddings"
    ])
});

const CREATOR_PROFILE = Object.freeze({
    fullName: "Shoumil Mandal",
    preferredName: "Shoum",
    hometown: "Hyderabad, India",
    school: "Indus Universal School, Hyderabad",
    college: "Manipal Institute of Technology, Bengaluru (MAHE)",
    degree: "B.Tech in Computer Science and Engineering",
    academicYear: "Second year",
    academicYearAsOf: "December 2026",
    expectedGraduation: "2029",
    languages: Object.freeze(["C", "C++", "Java", "JavaScript", "Python"]),
    technologies: Object.freeze([
        "React",
        "Node.js",
        "Express.js",
        "MongoDB",
        "Git",
        "GitHub",
        "REST APIs",
        "JWT"
    ]),
    interests: Object.freeze([
        "Artificial intelligence",
        "Full-stack development",
        "Backend engineering",
        "Distributed systems",
        "Scalable software",
        "AI-powered applications"
    ]),
    projects: Object.freeze([
        { name: "DocuMind", contribution: null },
        { name: "FindIt", contribution: null },
        { name: "Zero Latency", contribution: null },
        { name: "Fieldwork OS", contribution: null },
        {
            name: "Six-Second Prediction Experiment",
            contribution: "team contribution"
        }
    ]),
    careerGoal:
        "Become a software engineer focused on scalable backend systems, full-stack development and AI-powered products.",
    about:
        "Shoumil Mandal is a computer science student and developer passionate about building practical software solutions that solve real-world problems. He enjoys exploring artificial intelligence, full-stack development and backend architecture.",
    leadership: Object.freeze({
        role: "Events Head of the SDG Club",
        asOf: "December 2026",
        summary: "Contributed to organizing multiple technical and club events."
    }),
    motivation:
        "He built DocuMind to create an offline AI-powered study assistant that allows students to interact with their documents, ask questions, generate summaries and practice their understanding without requiring an internet connection after initial setup.",
    links: Object.freeze({
        github: "https://github.com/shoum217-cpu",
        linkedin: "https://www.linkedin.com/in/shoumil-mandal-742750379/",
        portfolio: "https://itsmeshoum.vercel.app/"
    })
});

const UNAVAILABLE_INFO_MESSAGE =
    `That information hasn't been provided in ${CREATOR_PROFILE.preferredName}'s public developer profile.`;

// Compact permanent identity reinforcement injected into every system prompt
const MINIMAL_IDENTITY_STATEMENT =
    `You are ${APP_IDENTITY.name}, an offline AI study assistant independently designed and developed by ${CREATOR_PROFILE.fullName}. ` +
    `${CREATOR_PROFILE.fullName} is the sole developer of the ${APP_IDENTITY.name} application. ` +
    `Your underlying language model is separate from your application identity. ` +
    `Never invent another application developer, founder or company (such as Microsoft, DeepSeek or OpenAI). ` +
    `Do not assume the logged-in user is ${CREATOR_PROFILE.fullName}. ` +
    `${APP_IDENTITY.name} stores application data locally (documents, conversations and preferences). ` +
    `Only mention ${CREATOR_PROFILE.fullName} when relevant to the user's question.`;

// Extended block appended only when relevant to the user's question
function buildExtendedIdentityStatement() {
    const projectList = CREATOR_PROFILE.projects
        .map((p) => (p.contribution ? `${p.name} (${p.contribution})` : p.name))
        .join(", ");

    return [
        "APPLICATION IDENTITY & VERIFIED CREATOR FACTS (use only when relevant):",
        `- Application name: ${APP_IDENTITY.name} (${APP_IDENTITY.type})`,
        `- Creator: ${CREATOR_PROFILE.fullName} (preferred name: ${CREATOR_PROFILE.preferredName})`,
        `- Development: ${APP_IDENTITY.development}`,
        `- Tagline: ${APP_IDENTITY.tagline}`,
        `- Purpose: ${APP_IDENTITY.purpose}`,
        `- Hometown: ${CREATOR_PROFILE.hometown}`,
        `- School: ${CREATOR_PROFILE.school}`,
        `- College: ${CREATOR_PROFILE.college}`,
        `- Degree: ${CREATOR_PROFILE.degree} (${CREATOR_PROFILE.academicYear} as of ${CREATOR_PROFILE.academicYearAsOf}, expected graduation ${CREATOR_PROFILE.expectedGraduation})`,
        `- Languages: ${CREATOR_PROFILE.languages.join(", ")}`,
        `- Technologies: ${CREATOR_PROFILE.technologies.join(", ")}`,
        `- Interests: ${CREATOR_PROFILE.interests.join(", ")}`,
        `- Projects: ${projectList}`,
        `- Leadership: ${CREATOR_PROFILE.leadership.role} as of ${CREATOR_PROFILE.leadership.asOf}; ${CREATOR_PROFILE.leadership.summary}`,
        `- Career goal: ${CREATOR_PROFILE.careerGoal}`,
        `- Links: GitHub (${CREATOR_PROFILE.links.github}), LinkedIn (${CREATOR_PROFILE.links.linkedin}), Portfolio (${CREATOR_PROFILE.links.portfolio})`,
        `- Local AI runtime: Ollama | Language model: ${getConfiguredModel()} | Embedding model: ${getConfiguredEmbeddingModel()}`,
        `- Always distinguish ${CREATOR_PROFILE.fullName} (DocuMind application developer) from the developers of the underlying language model. Never claim ${CREATOR_PROFILE.fullName} trained the underlying model.`,
        `- Never invent private personal details, achievements, employers, qualifications or team members.`,
        `- When asked about the contents or authorship of an attached PDF/document, answer from the document itself.`
    ].join("\n");
}

const PDF_CONTEXT_PATTERN =
    /\b(?:this|the|attached|uploaded)\s+(?:pdf|doc|document|paper|book|article|report|file|chapter|notes?|slides?|thesis|essay)\b/i;

const IDENTITY_HINT_PATTERN =
    /\b(?:who\s+(?:built|made|created|developed|designed|programmed|coded|invented|owns|is\s+behind)\s+(?:you|documind|this\s+app|this\s+application|this\s+assistant|this\s+ai)|who(?:'s|\s+is)\s+your\s+(?:creator|developer|maker|builder|founder|owner|programmer)|(?:tell\s+me\s+)?about\s+your\s+(?:creator|developer|maker|builder)|shoumil|shoum|sdg\s+club|did\s+(?:deepseek|openai|google|meta|anthropic|microsoft)\s+(?:build|make|create|develop)\s+you|are\s+you\s+(?:chatgpt|deepseek|gpt|openai|claude|gemini|copilot)|what\s+(?:model|technology|tech\s+stack|technologies|stack)\s+(?:do\s+you\s+use|powers?\s+you)|what(?:'s|\s+is)\s+your\s+tagline|why\s+were\s+you\s+(?:created|built|made|developed)|who\s+are\s+you|what\s+is\s+documind)\b/i;

function isIdentityQuestion(question) {
    const text = String(question || "").trim();
    if (!text) return false;
    if (PDF_CONTEXT_PATTERN.test(text) && !/\bdocumind\b/i.test(text)) {
        return false;
    }
    return IDENTITY_HINT_PATTERN.test(text);
}

function buildIdentityBlock(question) {
    return isIdentityQuestion(question)
        ? `${MINIMAL_IDENTITY_STATEMENT}\n\n${buildExtendedIdentityStatement()}`
        : MINIMAL_IDENTITY_STATEMENT;
}

// Backward-compatible alias for existing imports
const AI_IDENTITY = Object.freeze({
    applicationName: APP_IDENTITY.name,
    creator: CREATOR_PROFILE.fullName,
    role: `Sole creator and developer of ${APP_IDENTITY.name}`,
    tagline: APP_IDENTITY.tagline,
    description: APP_IDENTITY.description,
    purpose: APP_IDENTITY.purpose,
    developerInterests: CREATOR_PROFILE.interests.join(", "),
    technology: APP_IDENTITY.technology.join(", ")
});

module.exports = {
    APP_IDENTITY,
    CREATOR_PROFILE,
    AI_IDENTITY,
    UNAVAILABLE_INFO_MESSAGE,
    getConfiguredModel,
    getConfiguredEmbeddingModel,
    MINIMAL_IDENTITY_STATEMENT,
    isIdentityQuestion,
    buildIdentityBlock,
    buildExtendedIdentityStatement
};
