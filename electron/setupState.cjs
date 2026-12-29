const fs = require('fs');
const path = require('path');

const SETUP_VERSION = 1;

const DEFAULT_OLLAMA_URL = 'http://127.0.0.1:11434';
const DEFAULT_MONGO_URI = 'mongodb://127.0.0.1:27017/DocuMind';

const MODEL_CATALOG = Object.freeze([
  Object.freeze({
    id: 'qwen3:4b-instruct-2507-q4_K_M',
    displayName: 'DocuMind Chat',
    purpose: 'General conversations, explanations, summaries, notes and quizzes.',
    approximateSizeLabel: '2.5 GB',
    approximateBytes: 2500 * 1024 * 1024,
    required: true,
  }),
  Object.freeze({
    id: 'nomic-embed-text:latest',
    displayName: 'Document Understanding',
    purpose: 'Indexes your PDFs locally so DocuMind can search and answer in context.',
    approximateSizeLabel: '274 MB',
    approximateBytes: 274 * 1024 * 1024,
    required: true,
  }),
  Object.freeze({
    id: 'qwen2.5vl:3b',
    displayName: 'Image Understanding',
    purpose: 'Reads diagrams, screenshots and handwritten notes attached to messages.',
    approximateSizeLabel: '3.2 GB',
    approximateBytes: 3200 * 1024 * 1024,
    required: false,
  }),
]);

const ALLOWED_MODEL_IDS = new Set(MODEL_CATALOG.map((m) => m.id));

const OFFICIAL_COMPONENTS = Object.freeze({
  mongodb: Object.freeze({
    id: 'mongodb',
    name: 'MongoDB Community Server',
    purpose: 'Local database that stores your account, documents, embeddings and chat history privately on your computer.',
    officialDownloadUrl: 'https://www.mongodb.com/try/download/community',
    wingetId: 'MongoDB.Server',
    serviceName: 'MongoDB',
  }),
  ollama: Object.freeze({
    id: 'ollama',
    name: 'Ollama',
    purpose: 'Local AI engine that runs DocuMind models offline directly on your device.',
    officialDownloadUrl: 'https://ollama.com/download/windows',
    wingetId: 'Ollama.Ollama',
    serviceName: 'Ollama',
  }),
});

const ALLOWED_COMPONENT_IDS = new Set(Object.keys(OFFICIAL_COMPONENTS));

function createDefaultSetupState() {
  return {
    setupVersion: SETUP_VERSION,
    completed: false,
    completedAt: null,
    currentStep: 'welcome',
    skippedOptionalModels: [],
    pendingDownloads: [],
    lastCheckedAt: null,
  };
}

function sanitizeSetupState(raw) {
  const base = createDefaultSetupState();
  if (!raw || typeof raw !== 'object') return base;

  const validSteps = new Set([
    'welcome',
    'check',
    'components',
    'models',
    'install',
    'complete',
  ]);

  const skipped = Array.isArray(raw.skippedOptionalModels)
    ? [...new Set(raw.skippedOptionalModels.filter((id) => typeof id === 'string' && ALLOWED_MODEL_IDS.has(id)))]
    : [];

  const pending = Array.isArray(raw.pendingDownloads)
    ? [...new Set(raw.pendingDownloads.filter((id) => typeof id === 'string' && ALLOWED_MODEL_IDS.has(id)))]
    : [];

  return {
    setupVersion:
      typeof raw.setupVersion === 'number' ? raw.setupVersion : SETUP_VERSION,
    completed: Boolean(raw.completed),
    completedAt: typeof raw.completedAt === 'string' ? raw.completedAt : null,
    currentStep: validSteps.has(raw.currentStep) ? raw.currentStep : 'welcome',
    skippedOptionalModels: skipped,
    pendingDownloads: pending,
    lastCheckedAt: typeof raw.lastCheckedAt === 'string' ? raw.lastCheckedAt : null,
  };
}

function getSetupStatePath(userDataPath) {
  return path.join(path.resolve(userDataPath), 'config', 'setup-state.json');
}

function loadSetupState(userDataPath, { preview = false } = {}) {
  if (preview) {
    return createDefaultSetupState();
  }
  const filePath = getSetupStatePath(userDataPath);
  try {
    if (!fs.existsSync(filePath)) {
      return createDefaultSetupState();
    }
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return sanitizeSetupState(raw);
  } catch {
    return createDefaultSetupState();
  }
}

function saveSetupState(userDataPath, partialState, { preview = false } = {}) {
  if (preview) {
    return sanitizeSetupState(partialState);
  }
  const filePath = getSetupStatePath(userDataPath);
  const current = loadSetupState(userDataPath);
  const next = sanitizeSetupState({ ...current, ...partialState });
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(next, null, 2), 'utf8');
  fs.renameSync(tempPath, filePath);
  return next;
}

function modelTagsMatch(installedName, targetTag) {
  if (!installedName || !targetTag) return false;
  const norm = (value) => {
    const s = String(value).trim().toLowerCase();
    return s.endsWith(':latest') ? s.slice(0, -7) : s;
  };
  return norm(installedName) === norm(targetTag);
}

function getModelById(modelId) {
  return MODEL_CATALOG.find((m) => m.id === modelId) || null;
}

module.exports = {
  SETUP_VERSION,
  DEFAULT_OLLAMA_URL,
  DEFAULT_MONGO_URI,
  MODEL_CATALOG,
  ALLOWED_MODEL_IDS,
  OFFICIAL_COMPONENTS,
  ALLOWED_COMPONENT_IDS,
  createDefaultSetupState,
  sanitizeSetupState,
  getSetupStatePath,
  loadSetupState,
  saveSetupState,
  modelTagsMatch,
  getModelById,
};
