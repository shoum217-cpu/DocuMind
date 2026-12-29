const {
    APP_IDENTITY,
    CREATOR_PROFILE,
    UNAVAILABLE_INFO_MESSAGE,
    getConfiguredModel,
    getConfiguredEmbeddingModel
} = require("../config/aiIdentity");

// ======================================================
// REUSABLE RESPONSE BUILDERS (DATA FROM aiIdentity.js)
// ======================================================

function formatProjectsList() {
    return CREATOR_PROFILE.projects
        .map((p) => (p.contribution ? `- **${p.name}** (${p.contribution})` : `- **${p.name}**`))
        .join("\n");
}

function formatLinksList() {
    return [
        `- **GitHub:** [${CREATOR_PROFILE.links.github}](${CREATOR_PROFILE.links.github})`,
        `- **LinkedIn:** [${CREATOR_PROFILE.links.linkedin}](${CREATOR_PROFILE.links.linkedin})`,
        `- **Portfolio:** [${CREATOR_PROFILE.links.portfolio}](${CREATOR_PROFILE.links.portfolio})`
    ].join("\n");
}

function buildCreatorAttributionResponse() {
    return (
        `I was independently designed and developed by **${CREATOR_PROFILE.fullName}**, ` +
        `a ${CREATOR_PROFILE.degree} student at ${CREATOR_PROFILE.college}. ` +
        `${CREATOR_PROFILE.motivation}`
    );
}

function buildAppIdentityResponse() {
    return (
        `I'm **${APP_IDENTITY.name}**, a ${APP_IDENTITY.type.toLowerCase()} independently developed by **${CREATOR_PROFILE.fullName}**. ` +
        `I can help you with general AI conversations, PDF question answering, summaries, quizzes, flashcards, and revision notes using locally running AI.`
    );
}

function buildCapabilitiesResponse() {
    const features = APP_IDENTITY.features.map((f) => `- ${f}`).join("\n");
    return `Here is what **${APP_IDENTITY.name}** can help you with:\n\n${features}`;
}

function buildCreatorBiographyResponse() {
    return [
        `### About ${CREATOR_PROFILE.fullName}`,
        `${CREATOR_PROFILE.about} His preferred name is **${CREATOR_PROFILE.preferredName}**, and he is from **${CREATOR_PROFILE.hometown}**.`,
        "",
        "### Education",
        `- **College:** ${CREATOR_PROFILE.college}`,
        `- **Degree:** ${CREATOR_PROFILE.degree} (${CREATOR_PROFILE.academicYear} as of ${CREATOR_PROFILE.academicYearAsOf}, expected graduation ${CREATOR_PROFILE.expectedGraduation})`,
        `- **School:** ${CREATOR_PROFILE.school}`,
        "",
        "### Technical skills",
        `- **Languages:** ${CREATOR_PROFILE.languages.join(", ")}`,
        `- **Technologies:** ${CREATOR_PROFILE.technologies.join(", ")}`,
        "",
        "### Projects",
        formatProjectsList(),
        "",
        "### Interests",
        CREATOR_PROFILE.interests.map((item) => `- ${item}`).join("\n"),
        "",
        "### Leadership",
        `${CREATOR_PROFILE.fullName} serves as **${CREATOR_PROFILE.leadership.role}** (as of ${CREATOR_PROFILE.leadership.asOf}) and has ${CREATOR_PROFILE.leadership.summary.charAt(0).toLowerCase()}${CREATOR_PROFILE.leadership.summary.slice(1)}`,
        "",
        "### Career aspirations",
        CREATOR_PROFILE.careerGoal,
        "",
        "### Professional links",
        formatLinksList()
    ].join("\n");
}

function buildEducationResponse(subType = "all") {
    if (subType === "school") {
        return `${CREATOR_PROFILE.fullName} attended **${CREATOR_PROFILE.school}**.`;
    }
    if (subType === "hometown") {
        return `${CREATOR_PROFILE.fullName} is from **${CREATOR_PROFILE.hometown}**.`;
    }
    if (subType === "graduation") {
        return `${CREATOR_PROFILE.fullName} is expected to graduate in **${CREATOR_PROFILE.expectedGraduation}** (${CREATOR_PROFILE.academicYear} as of ${CREATOR_PROFILE.academicYearAsOf}).`;
    }
    return [
        `**${CREATOR_PROFILE.fullName}** studies at **${CREATOR_PROFILE.college}**.`,
        `- **Degree:** ${CREATOR_PROFILE.degree}`,
        `- **Academic year:** ${CREATOR_PROFILE.academicYear} as of ${CREATOR_PROFILE.academicYearAsOf}`,
        `- **Expected graduation:** ${CREATOR_PROFILE.expectedGraduation}`,
        `- **School:** ${CREATOR_PROFILE.school}`,
        `- **Hometown:** ${CREATOR_PROFILE.hometown}`
    ].join("\n");
}

function buildSkillsResponse(subType = "all") {
    if (subType === "languages") {
        return `**${CREATOR_PROFILE.fullName}** works with the following programming languages:\n\n${CREATOR_PROFILE.languages.map((l) => `- ${l}`).join("\n")}`;
    }
    if (subType === "interests") {
        return `**${CREATOR_PROFILE.fullName}**'s areas of interest include:\n\n${CREATOR_PROFILE.interests.map((i) => `- ${i}`).join("\n")}`;
    }
    if (subType === "career") {
        return `**${CREATOR_PROFILE.fullName}**'s career goal is to ${CREATOR_PROFILE.careerGoal.charAt(0).toLowerCase()}${CREATOR_PROFILE.careerGoal.slice(1)}`;
    }
    return [
        `**${CREATOR_PROFILE.fullName}**'s technical background:`,
        `- **Programming languages:** ${CREATOR_PROFILE.languages.join(", ")}`,
        `- **Technologies:** ${CREATOR_PROFILE.technologies.join(", ")}`,
        `- **Areas of interest:** ${CREATOR_PROFILE.interests.join(", ")}`,
        `- **Career goal:** ${CREATOR_PROFILE.careerGoal}`
    ].join("\n");
}

function buildProjectsResponse(subType = "all") {
    if (subType === "team") {
        const teamProjects = CREATOR_PROFILE.projects
            .filter((p) => p.contribution)
            .map((p) => `- **${p.name}** (${p.contribution})`)
            .join("\n");
        return `Yes — in his public developer profile, the following project is noted as a team contribution:\n\n${teamProjects}`;
    }
    if (subType === "motivation") {
        return CREATOR_PROFILE.motivation;
    }
    return `Here are the projects listed in **${CREATOR_PROFILE.fullName}**'s developer profile:\n\n${formatProjectsList()}`;
}

function buildLeadershipResponse() {
    return (
        `**${CREATOR_PROFILE.fullName}** serves as **${CREATOR_PROFILE.leadership.role}** (as of ${CREATOR_PROFILE.leadership.asOf}). ` +
        `He has ${CREATOR_PROFILE.leadership.summary.charAt(0).toLowerCase()}${CREATOR_PROFILE.leadership.summary.slice(1)}`
    );
}

function buildLinksResponse(platform = "all") {
    if (platform === "github") {
        return `You can find **${CREATOR_PROFILE.fullName}**'s GitHub here: [${CREATOR_PROFILE.links.github}](${CREATOR_PROFILE.links.github})`;
    }
    if (platform === "linkedin") {
        return `You can connect with **${CREATOR_PROFILE.fullName}** on LinkedIn here: [${CREATOR_PROFILE.links.linkedin}](${CREATOR_PROFILE.links.linkedin})`;
    }
    if (platform === "portfolio") {
        return `You can view **${CREATOR_PROFILE.fullName}**'s portfolio here: [${CREATOR_PROFILE.links.portfolio}](${CREATOR_PROFILE.links.portfolio})`;
    }
    return `Here are **${CREATOR_PROFILE.fullName}**'s professional links:\n\n${formatLinksList()}`;
}

function buildAppTechnologyResponse(subType = "all") {
    const llmModel = getConfiguredModel();
    const embeddingModel = getConfiguredEmbeddingModel();

    if (subType === "offline") {
        return (
            `Yes — **${APP_IDENTITY.name}** is designed to work **offline after initial setup**. ` +
            `It runs the local \`${llmModel}\` language model and \`${embeddingModel}\` embeddings through Ollama on your device.`
        );
    }
    if (subType === "storage") {
        return (
            `**${APP_IDENTITY.name}** stores your application data **locally on your device** using MongoDB and private local upload directories — ` +
            `including your documents, conversations, profile picture, and preferences.`
        );
    }
    if (subType === "model") {
        return (
            `**${APP_IDENTITY.name}** currently uses the local **\`${llmModel}\`** language model (and **\`${embeddingModel}\`** for embeddings) running through **Ollama**.\n\n` +
            `- **Application developer:** ${CREATOR_PROFILE.fullName} (independently built ${APP_IDENTITY.name}; he did not train the underlying model)\n` +
            `- **Local AI runtime:** Ollama`
        );
    }
    return [
        `**${APP_IDENTITY.name}** is built with ${APP_IDENTITY.technology.join(", ")}.`,
        "",
        `- **Application developer:** ${CREATOR_PROFILE.fullName}`,
        `- **Language model:** \`${llmModel}\` (run locally via Ollama — separate from the ${APP_IDENTITY.name} application)`,
        `- **Embedding model:** \`${embeddingModel}\` (used for document Retrieval-Augmented Generation)`,
        `- **Data storage:** Local MongoDB and local file storage (offline after initial setup)`
    ].join("\n");
}

function buildFalseAttributionResponse(claimedEntity) {
    const llmModel = getConfiguredModel();
    const prefix = claimedEntity
        ? `No, I wasn't built by **${claimedEntity}**. `
        : "No, I wasn't built by a company. ";
    return (
        `${prefix}I'm **${APP_IDENTITY.name}**, independently designed and developed by **${CREATOR_PROFILE.fullName}**. ` +
        `I run the local \`${llmModel}\` language model through Ollama under the hood, which is separate from the ${APP_IDENTITY.name} application itself.`
    );
}

// ======================================================
// INPUT NORMALIZATION & CONVERSATION CONTEXT
// ======================================================

const CONVERSATIONAL_PREFIX_PATTERN =
    /^(?:(?:hey|hi|hello|yo|ok|okay|nice|cool|great|awesome|wow|hmm|well|btw|bro|dude|mate|sir|buddy|friend|actually|wait|so|oh|ah|haha|heh|thanks|thank you|thx)[\s,!.?:-]*)+/i;

function normalizeInput(raw) {
    let text = String(raw || "")
        .toLowerCase()
        .replace(/[’‘]/g, "'")
        .replace(/[“”]/g, '"')
        .replace(/[^\w\s'?]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    text = text
        .replace(/\bwhats\b/g, "what is")
        .replace(/\bwhat's\b/g, "what is")
        .replace(/\bwhos\b/g, "who is")
        .replace(/\bwho's\b/g, "who is")
        .replace(/\bwhere's\b/g, "where is")
        .replace(/\bur\b/g, "your")
        .replace(/\bu\b/g, "you")
        .replace(/\br\b/g, "are")
        .replace(/\bpls\b/g, "please")
        .replace(/\bplz\b/g, "please")
        .replace(/\babt\b/g, "about")
        .replace(/\bdev\b/g, "developer")
        .replace(/\bgrad\b/g, "graduate")
        .replace(/\buni\b/g, "college")
        .replace(/\buniversity\b/g, "college")
        .replace(/\bprog\b/g, "programming")
        .replace(/\bbuilt\b/g, "built")
        .replace(/\bbuillt\b/g, "built")
        .replace(/\bbult\b/g, "built")
        .replace(/\bcreatd\b/g, "created")
        .replace(/\bdevelopd\b/g, "developed");

    text = text
        .replace(/\?/g, "")
        .replace(/\s+/g, " ")
        .trim();

    text = text.replace(CONVERSATIONAL_PREFIX_PATTERN, "").trim();

    return text;
}

const CREATOR_NAME_PATTERN = /\b(?:shoumil|shoum)\b/i;

function hasRecentCreatorContext(history) {
    if (!Array.isArray(history) || history.length === 0) {
        return false;
    }

    const recent = history.slice(-6).reverse();
    for (const msg of recent) {
        const content = String(msg?.content || "");
        if (!content.trim()) continue;
        if (CREATOR_NAME_PATTERN.test(content)) {
            return true;
        }
        // If a recent user turn mentions a clearly different famous person, stop resolving pronouns to Shoumil
        if (
            msg.role === "user" &&
            /\b(?:einstein|newton|tesla|turing|guido|gosling|linus|jobs|gates|musk|pichai|altman|zuckerberg|shah\s+jahan)\b/i.test(
                content
            )
        ) {
            return false;
        }
    }
    return false;
}

// ======================================================
// NEGATIVE GUARDS (NEVER INTERCEPT)
// ======================================================

const PDF_OR_DOC_PATTERN =
    /\b(?:this|the|attached|uploaded|my)\s+(?:pdf|doc|document|paper|book|article|report|file|chapter|notes?|slides?|thesis|essay)\b/i;

const MIXED_SUBSTANTIVE_PATTERN =
    /\b(?:and|also|plus|then)\s+(?:explain|solve|write|code|summarize|summarise|create|generate|list|compare|calculate|tell me how|how does|help me|debug|show me|give me)\b/i;

const WHO_AM_I_PATTERN = /^who\s+am\s+i$/;

// ======================================================
// INTENT MATCHING ENGINE
// ======================================================

function detectIdentityIntent(rawQuestion, history = []) {
    const raw = String(rawQuestion || "").trim();
    if (!raw) return null;

    // Never hijack questions about an attached PDF / document
    if (PDF_OR_DOC_PATTERN.test(raw) && !/\bdocumind\b/i.test(raw)) {
        return null;
    }

    // Never hijack mixed academic requests ("Who built you and explain binary search?")
    if (MIXED_SUBSTANTIVE_PATTERN.test(raw)) {
        return null;
    }

    const normalized = normalizeInput(raw);
    if (!normalized) return null;

    // Keep authenticated user identity separate from creator identity
    if (WHO_AM_I_PATTERN.test(normalized)) {
        return null;
    }

    const mentionsCreatorDirectly =
        /\b(?:shoumil(?:\s+mandal)?|shoum|your\s+(?:creator|developer|maker|builder|founder))\b/.test(
            normalized
        );
    const hasPronounRef = /\b(?:he|him|his)\b/.test(normalized);
    const creatorContextActive =
        mentionsCreatorDirectly ||
        (hasPronounRef && hasRecentCreatorContext(history));

    // A. CREATOR ATTRIBUTION (must always credit Shoumil Mandal)
    const creatorAttributionPatterns = [
        /^who\s+(?:actually\s+|really\s+)?(?:built|made|created|developed|designed|programmed|coded|invented|owns|authored)\s+(?:you|documind|this\s+app|this\s+application|this\s+assistant|this\s+ai|the\s+app|the\s+documind\s+app)$/,
        /^who\s+is\s+(?:behind|the\s+(?:creator|developer|maker|builder|founder|owner|author|programmer)\s+(?:of|behind))\s+(?:you|documind|this\s+app|this\s+application|this\s+assistant|this\s+ai)$/,
        /^who\s+is\s+(?:your|documind'?s?)\s+(?:creator|developer|maker|builder|founder|owner|programmer)$/,
        /^(?:can\s+you\s+)?tell\s+me\s+who\s+(?:built|made|created|developed|designed|programmed|invented)\s+(?:you|documind|this\s+app|this\s+application)$/,
        /^who\s+(?:is|are)\s+the\s+(?:developer|developers|creator|creators|maker|makers|founder|founders|team)\s+(?:of|behind)\s+(?:you|documind|this\s+app|this\s+application)$/
    ];
    if (creatorAttributionPatterns.some((re) => re.test(normalized))) {
        return {
            intent: "CREATOR_ATTRIBUTION",
            answer: buildCreatorAttributionResponse()
        };
    }

    // J. FALSE ATTRIBUTION CORRECTION
    const falseAttrRules = [
        { entity: "Microsoft", re: /^(?:did\s+microsoft\s+(?:build|make|create|develop)\s+(?:you|documind)|are\s+you\s+copilot|were\s+you\s+(?:built|made|created|developed)\s+by\s+microsoft)$/ },
        { entity: "DeepSeek", re: /^(?:did\s+deepseek\s+(?:build|make|create|develop)\s+(?:you|documind)|are\s+you\s+deepseek|were\s+you\s+(?:built|made|created|developed)\s+by\s+deepseek)$/ },
        { entity: "OpenAI", re: /^(?:did\s+openai\s+(?:build|make|create|develop)\s+(?:you|documind)|are\s+you\s+(?:chatgpt|gpt|openai)|were\s+you\s+(?:built|made|created|developed)\s+by\s+openai)$/ },
        { entity: "Google", re: /^(?:did\s+google\s+(?:build|make|create|develop)\s+(?:you|documind)|are\s+you\s+(?:gemini|bard|google)|were\s+you\s+(?:built|made|created|developed)\s+by\s+google)$/ },
        { entity: "Anthropic", re: /^(?:did\s+anthropic\s+(?:build|make|create|develop)\s+(?:you|documind)|are\s+you\s+claude|were\s+you\s+(?:built|made|created|developed)\s+by\s+anthropic)$/ },
        { entity: null, re: /^(?:were\s+you\s+(?:built|made|created|developed)\s+by\s+a\s+company|did\s+a\s+company\s+(?:build|make|create|develop)\s+(?:you|documind))$/ }
    ];
    for (const rule of falseAttrRules) {
        if (rule.re.test(normalized)) {
            return {
                intent: "FALSE_ATTRIBUTION",
                answer: buildFalseAttributionResponse(rule.entity)
            };
        }
    }

    // B. APPLICATION IDENTITY
    if (
        /^(?:who\s+are\s+you|what\s+are\s+you|what\s+is\s+your\s+name|who\s+are\s+you\s+and\s+what\s+is\s+your\s+name|what\s+is\s+your\s+name\s+and\s+who\s+are\s+you|(?:please\s+)?introduce\s+yourself|(?:please\s+)?tell\s+me\s+about\s+yourself|what\s+is\s+documind|tell\s+me\s+about\s+documind)$/.test(
            normalized
        )
    ) {
        return {
            intent: "APP_IDENTITY",
            answer: buildAppIdentityResponse()
        };
    }

    if (/^what\s+can\s+you\s+do$/.test(normalized)) {
        return {
            intent: "APP_CAPABILITIES",
            answer: buildCapabilitiesResponse()
        };
    }

    if (/^what\s+is\s+(?:your|documind'?s?)\s+(?:tagline|slogan)$/.test(normalized)) {
        return {
            intent: "APP_TAGLINE",
            answer: `${APP_IDENTITY.name}'s tagline is: **${APP_IDENTITY.tagline}**`
        };
    }

    if (
        /^(?:what\s+is\s+(?:your|documind'?s?)\s+purpose|why\s+were\s+you\s+(?:created|built|made|developed)|why\s+was\s+documind\s+(?:created|built|made|developed))$/.test(
            normalized
        )
    ) {
        return {
            intent: "APP_PURPOSE",
            answer: `${APP_IDENTITY.purpose} ${CREATOR_PROFILE.motivation}`
        };
    }

    // I. APPLICATION TECHNOLOGY
    if (/^(?:do\s+you\s+work\s+offline|are\s+you\s+offline|can\s+you\s+work\s+without\s+internet)$/.test(normalized)) {
        return {
            intent: "APP_TECHNOLOGY",
            answer: buildAppTechnologyResponse("offline")
        };
    }
    if (/^(?:where\s+is\s+my\s+data\s+stored|do\s+you\s+store\s+(?:my\s+)?data)$/.test(normalized)) {
        return {
            intent: "APP_TECHNOLOGY",
            answer: buildAppTechnologyResponse("storage")
        };
    }
    if (
        /^(?:what\s+(?:ai\s+|language\s+)?model\s+(?:do\s+you\s+use|powers?\s+you|are\s+you\s+using)|are\s+you\s+powered\s+by\s+ollama)$/.test(
            normalized
        )
    ) {
        return {
            intent: "APP_TECHNOLOGY",
            answer: buildAppTechnologyResponse("model")
        };
    }
    if (
        /^(?:how\s+do\s+you\s+work|what\s+(?:technology|technologies|tech\s+stack|stack)\s+(?:are\s+you\s+built\s+with|do\s+you\s+use)|what\s+is\s+your\s+architecture|do\s+you\s+use\s+rag)$/.test(
            normalized
        )
    ) {
        return {
            intent: "APP_TECHNOLOGY",
            answer: buildAppTechnologyResponse("all")
        };
    }

    // Creator-specific intents (require direct mention OR verified recent creator context)
    if (creatorContextActive) {
        // Privacy guard: never invent unavailable private details
        if (
            /\b(?:phone|mobile|number|email|address|age|birthday|birth\s+date|dob|salary|income|password|family|parents|girlfriend|wife)\b/.test(
                normalized
            )
        ) {
            return {
                intent: "CREATOR_UNAVAILABLE_INFO",
                answer: UNAVAILABLE_INFO_MESSAGE
            };
        }

        // H. PROFESSIONAL LINKS
        if (/\bgithub\b/.test(normalized)) {
            return {
                intent: "CREATOR_LINKS",
                answer: buildLinksResponse("github")
            };
        }
        if (/\blinkedin\b/.test(normalized)) {
            return {
                intent: "CREATOR_LINKS",
                answer: buildLinksResponse("linkedin")
            };
        }
        if (/\bportfolio\b/.test(normalized)) {
            return {
                intent: "CREATOR_LINKS",
                answer: buildLinksResponse("portfolio")
            };
        }
        if (
            /\b(?:professional\s+links|all\s+(?:his|your\s+creator'?s?|shoumil'?s?)\s+links|where\s+can\s+i\s+find\s+(?:his|shoumil'?s?)\s+work|how\s+can\s+i\s+connect\s+with\s+(?:him|shoumil)|links)\b/.test(
                normalized
            )
        ) {
            return {
                intent: "CREATOR_LINKS",
                answer: buildLinksResponse("all")
            };
        }

        // G. LEADERSHIP
        if (/\b(?:sdg\s+club|leadership|college\s+activities|club\s+events|clubs?)\b/.test(normalized)) {
            return {
                intent: "CREATOR_LEADERSHIP",
                answer: buildLeadershipResponse()
            };
        }

        // F. PROJECTS
        if (/\b(?:team\s+projects?|worked\s+on\s+(?:a\s+)?team)\b/.test(normalized)) {
            return {
                intent: "CREATOR_PROJECTS",
                answer: buildProjectsResponse("team")
            };
        }
        if (/\bwhy\s+did\s+(?:he|shoumil|shoum|your\s+creator)\s+(?:create|build|make|develop)\s+documind\b/.test(normalized)) {
            return {
                intent: "CREATOR_PROJECTS",
                answer: buildProjectsResponse("motivation")
            };
        }
        if (/\b(?:other\s+projects?|projects?|worked\s+on|what\s+else\s+has\s+(?:he|shoumil|shoum)\s+(?:built|made|worked\s+on))\b/.test(normalized)) {
            return {
                intent: "CREATOR_PROJECTS",
                answer: buildProjectsResponse("all")
            };
        }

        // E. TECHNICAL SKILLS
        if (/\b(?:programming\s+languages?|languages?)\b/.test(normalized)) {
            return {
                intent: "CREATOR_SKILLS",
                answer: buildSkillsResponse("languages")
            };
        }
        if (/\b(?:career\s+goal|career|goal|aspiration|aspirations)\b/.test(normalized)) {
            return {
                intent: "CREATOR_SKILLS",
                answer: buildSkillsResponse("career")
            };
        }
        if (/\b(?:interests?|specialize|specialise|focus\s+on)\b/.test(normalized)) {
            return {
                intent: "CREATOR_SKILLS",
                answer: buildSkillsResponse("interests")
            };
        }
        if (/\b(?:tech\s+stack|technology\s+stack|technical\s+skills|skills|technologies)\b/.test(normalized)) {
            return {
                intent: "CREATOR_SKILLS",
                answer: buildSkillsResponse("all")
            };
        }

        // D. EDUCATION
        if (/\b(?:school|high\s+school)\b/.test(normalized)) {
            return {
                intent: "CREATOR_EDUCATION",
                answer: buildEducationResponse("school")
            };
        }
        if (/\b(?:from|hometown|city|live|lives)\b/.test(normalized)) {
            return {
                intent: "CREATOR_EDUCATION",
                answer: buildEducationResponse("hometown")
            };
        }
        if (/\b(?:graduate|graduation)\b/.test(normalized)) {
            return {
                intent: "CREATOR_EDUCATION",
                answer: buildEducationResponse("graduation")
            };
        }
        if (/\b(?:study|studies|college|degree|branch|major|attend|pursuing)\b/.test(normalized)) {
            return {
                intent: "CREATOR_EDUCATION",
                answer: buildEducationResponse("all")
            };
        }

        // C. CREATOR BIOGRAPHY (direct or pronoun follow-up)
        if (
            /\b(?:who\s+is\s+(?:shoumil(?:\s+mandal)?|shoum)|tell\s+me\s+(?:more\s+|everything\s+)?about\s+(?:him|shoumil(?:\s+mandal)?|shoum|your\s+(?:creator|developer|maker|builder))|what\s+do\s+you\s+know\s+about\s+(?:him|shoumil(?:\s+mandal)?|shoum|your\s+(?:creator|developer|maker|builder))|biography)\b/.test(
                normalized
            )
        ) {
            return {
                intent: "CREATOR_BIOGRAPHY",
                answer: buildCreatorBiographyResponse()
            };
        }
    }

    return null;
}

function handleIdentityQuestion(rawQuestion, history = []) {
    const matched = detectIdentityIntent(rawQuestion, history);
    return matched ? matched.answer : null;
}

module.exports = handleIdentityQuestion;
module.exports.detectIdentityIntent = detectIdentityIntent;
module.exports.normalizeInput = normalizeInput;
module.exports.hasRecentCreatorContext = hasRecentCreatorContext;
