const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { safeStorage } = require('electron');

const DEFAULT_RUNTIME_SETTINGS = Object.freeze({
  OLLAMA_URL: 'http://127.0.0.1:11434',
  LLM_MODEL: 'qwen3:4b-instruct-2507-q4_K_M',
  EMBEDDING_MODEL: 'nomic-embed-text',
  VISION_MODEL: 'qwen2.5vl:3b',
  MONGO_URI: 'mongodb://127.0.0.1:27017/DocuMind',
  JWT_EXPIRES_IN: '30d',
  AI_PRELOAD: 'true',
});

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
  return dirPath;
}

function createProductionPaths(userDataPath) {
  const root = path.resolve(userDataPath);
  const paths = {
    root,
    uploadsDir: path.join(root, 'uploads'),
    documentsDir: path.join(root, 'uploads', 'documents'),
    imagesDir: path.join(root, 'uploads', 'images'),
    avatarsDir: path.join(root, 'uploads', 'avatars'),
    configDir: path.join(root, 'config'),
    logsDir: path.join(root, 'logs'),
    configFile: path.join(root, 'config', 'runtime.json'),
    mainLogFile: path.join(root, 'logs', 'main.log'),
    backendLogFile: path.join(root, 'logs', 'backend.log'),
  };

  ensureDir(paths.documentsDir);
  ensureDir(paths.imagesDir);
  ensureDir(paths.avatarsDir);
  ensureDir(paths.configDir);
  ensureDir(paths.logsDir);

  return paths;
}

const MAX_LOG_LINE_LENGTH = 600;
const MAX_LOG_MESSAGE_LENGTH = 4000;

function sanitizeLogMessage(message) {
  const raw = String(message || '').replace(/\r\n/g, '\n').trim();
  if (!raw) return '';

  const lines = raw.split('\n').map((line) => {
    if (line.length > MAX_LOG_LINE_LENGTH) {
      return `${line.slice(0, MAX_LOG_LINE_LENGTH)} ... [truncated ${line.length - MAX_LOG_LINE_LENGTH} chars]`;
    }
    return line;
  });

  const joined = lines.join('\n');
  if (joined.length > MAX_LOG_MESSAGE_LENGTH) {
    return `${joined.slice(0, MAX_LOG_MESSAGE_LENGTH)}\n... [truncated]`;
  }
  return joined;
}

function appendLog(logFile, level, message) {
  try {
    const cleaned = sanitizeLogMessage(message);
    if (!cleaned) return;
    const timestamp = new Date().toISOString();
    const line = `[${timestamp}] [${level}] ${cleaned}\n`;
    fs.appendFileSync(logFile, line, 'utf8');
  } catch {
    // Logging must never crash startup
  }
}

function readJsonFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return {};
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeJsonFile(filePath, data) {
  const tempPath = `${filePath}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tempPath, filePath);
}

async function isSafeStorageAvailable() {
  if (typeof safeStorage?.isAsyncEncryptionAvailable === 'function') {
    try {
      return await safeStorage.isAsyncEncryptionAvailable();
    } catch {
      return false;
    }
  }
  return (
    typeof safeStorage?.isEncryptionAvailable === 'function' &&
    safeStorage.isEncryptionAvailable()
  );
}

async function encryptSecret(plainText) {
  if (typeof safeStorage?.encryptStringAsync === 'function') {
    return safeStorage.encryptStringAsync(plainText);
  }
  return safeStorage.encryptString(plainText);
}

async function decryptSecret(buffer) {
  if (typeof safeStorage?.decryptStringAsync === 'function') {
    try {
      const out = await safeStorage.decryptStringAsync(buffer);
      // Electron 45+ returns { shouldReEncrypt: boolean, result: string }
      if (out && typeof out === 'object' && typeof out.result === 'string') {
        return { value: out.result, shouldReEncrypt: Boolean(out.shouldReEncrypt) };
      }
      if (typeof out === 'string') {
        return { value: out, shouldReEncrypt: false };
      }
      throw new Error(`Unexpected decryptStringAsync return type: ${typeof out}`);
    } catch (asyncErr) {
      // Compatibility fallback if the secret was originally encrypted with the sync API
      if (typeof safeStorage?.decryptString === 'function') {
        const syncValue = safeStorage.decryptString(buffer);
        if (typeof syncValue === 'string') {
          return { value: syncValue, shouldReEncrypt: false };
        }
      }
      throw asyncErr;
    }
  }
  const syncValue = safeStorage.decryptString(buffer);
  return { value: syncValue, shouldReEncrypt: false };
}

async function loadOrCreateJwtSecret(configFile, logFile) {
  const config = readJsonFile(configFile);
  const encryptionAvailable = await isSafeStorageAvailable();

  // Attempt to recover existing encrypted secret — never silently regenerate it if it exists
  if (config.jwtSecretEncrypted) {
    if (!encryptionAvailable) {
      appendLog(
        logFile,
        'ERROR',
        'An encrypted JWT secret exists in config/runtime.json, but OS safeStorage encryption is currently unavailable.'
      );
      throw new Error(
        'Existing secure authentication key cannot be decrypted right now. Restart DocuMind or check OS credential storage.'
      );
    }

    try {
      const buf = Buffer.from(config.jwtSecretEncrypted, 'base64');
      const { value: decrypted, shouldReEncrypt } = await decryptSecret(buf);
      if (typeof decrypted !== 'string' || decrypted.length < 32) {
        throw new Error('Decrypted JWT secret is empty or shorter than expected.');
      }
      if (shouldReEncrypt) {
        try {
          const reEncrypted = await encryptSecret(decrypted);
          writeJsonFile(configFile, {
            ...config,
            jwtSecretEncrypted: reEncrypted.toString('base64'),
          });
          appendLog(logFile, 'INFO', 'Re-encrypted existing JWT secret with updated OS key.');
        } catch (reErr) {
          appendLog(logFile, 'WARN', `Failed to re-encrypt JWT secret: ${reErr?.message}`);
        }
      }
      appendLog(logFile, 'INFO', 'Loaded existing encrypted JWT secret.');
      return decrypted;
    } catch (err) {
      appendLog(
        logFile,
        'ERROR',
        `Failed to decrypt existing JWT secret (refusing to overwrite it): ${err?.message}`
      );
      throw new Error(
        'Failed to decrypt the existing authentication key. Refusing to overwrite it so existing sessions are not invalidated.'
      );
    }
  }

  // Attempt to recover existing fallback secret (only used if OS encryption unavailable)
  if (config.jwtSecretFallback && typeof config.jwtSecretFallback === 'string') {
    if (config.jwtSecretFallback.length >= 32) {
      // Upgrade to encrypted storage if safeStorage is now available
      if (encryptionAvailable) {
        try {
          const encrypted = await encryptSecret(config.jwtSecretFallback);
          const next = { ...config, jwtSecretEncrypted: encrypted.toString('base64') };
          delete next.jwtSecretFallback;
          writeJsonFile(configFile, next);
          appendLog(logFile, 'INFO', 'Upgraded existing JWT secret to encrypted OS storage.');
        } catch {
          // Keep existing fallback if encryption fails
        }
      } else {
        appendLog(logFile, 'INFO', 'Loaded existing fallback JWT secret.');
      }
      return config.jwtSecretFallback;
    }
  }

  // First production launch: generate a cryptographically random unique secret
  const generated = crypto.randomBytes(48).toString('hex');
  const nextConfig = {
    ...config,
    createdAt: config.createdAt || new Date().toISOString(),
  };

  if (encryptionAvailable) {
    const encrypted = await encryptSecret(generated);
    nextConfig.jwtSecretEncrypted = encrypted.toString('base64');
    delete nextConfig.jwtSecretFallback;
    appendLog(logFile, 'INFO', 'Generated and securely encrypted new JWT secret.');
  } else {
    nextConfig.jwtSecretFallback = generated;
    appendLog(
      logFile,
      'WARN',
      'OS safeStorage unavailable; stored generated JWT secret in userData config.'
    );
  }

  writeJsonFile(configFile, nextConfig);
  return generated;
}

const LEGACY_LOWERCASE_DEFAULT_MONGO_URI = 'mongodb://127.0.0.1:27017/documind';

function normalizeLegacyMongoUriSetting(configFile, logFile) {
  const config = readJsonFile(configFile);
  if (
    config.settings &&
    typeof config.settings === 'object' &&
    config.settings.MONGO_URI === LEGACY_LOWERCASE_DEFAULT_MONGO_URI
  ) {
    const nextConfig = {
      ...config,
      settings: {
        ...config.settings,
        MONGO_URI: DEFAULT_RUNTIME_SETTINGS.MONGO_URI,
      },
    };
    writeJsonFile(configFile, nextConfig);
    appendLog(
      logFile,
      'INFO',
      'Updated legacy default MongoDB database name from "documind" to "DocuMind".'
    );
    return nextConfig;
  }
  return config;
}

const REQUIRED_BACKEND_ENV_KEYS = Object.freeze([
  'NODE_ENV',
  'DOCUMIND_PACKAGED',
  'DOCUMIND_ALLOW_DEGRADED_START',
  'DOCUMIND_DATA_DIR',
  'DOCUMENTS_DIR',
  'CHAT_IMAGES_DIR',
  'AVATARS_DIR',
  'DOCUMIND_FRONTEND_DIST',
  'HOST',
  'PORT',
  'OLLAMA_URL',
  'LLM_MODEL',
  'EMBEDDING_MODEL',
  'VISION_MODEL',
  'MONGO_URI',
  'JWT_EXPIRES_IN',
  'AI_PRELOAD',
  'JWT_SECRET',
]);

const FORBIDDEN_PLACEHOLDER_VALUES = new Set([
  '[object Object]',
  '[object Promise]',
  'undefined',
  'null',
]);

function describeValueType(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (value && typeof value.then === 'function') return 'Promise';
  return typeof value;
}

function coerceSettingToString(key, value, fallback) {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed && !FORBIDDEN_PLACEHOLDER_VALUES.has(trimmed) ? trimmed : fallback;
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  throw new Error(
    `Invalid configuration value for "${key}": expected string, received ${describeValueType(value)}.`
  );
}

function validateAndSanitizeEnv(rawEnv, logFile) {
  const sanitized = {};

  for (const [key, value] of Object.entries(rawEnv)) {
    if (typeof key !== 'string' || !key || key.includes('=') || key.includes('\0')) {
      if (logFile) {
        appendLog(logFile, 'WARN', `Skipping invalid environment variable key (type=${typeof key}).`);
      }
      continue;
    }

    if (value === undefined || value === null) {
      continue;
    }

    if (typeof value === 'string') {
      sanitized[key] = value;
      continue;
    }

    if (logFile) {
      appendLog(
        logFile,
        'WARN',
        `Omitting non-string environment variable "${key}" (type=${describeValueType(value)}).`
      );
    }
  }

  for (const reqKey of REQUIRED_BACKEND_ENV_KEYS) {
    const val = sanitized[reqKey];
    if (typeof val !== 'string' || val.length === 0 || FORBIDDEN_PLACEHOLDER_VALUES.has(val)) {
      const actualType = describeValueType(rawEnv[reqKey]);
      if (logFile) {
        appendLog(
          logFile,
          'ERROR',
          `Required backend environment variable "${reqKey}" is invalid or missing (type=${actualType}).`
        );
      }
      throw new Error(
        `Invalid backend configuration: "${reqKey}" is missing or invalid (type=${actualType}).`
      );
    }
  }

  return sanitized;
}

async function buildProductionBackendEnv(paths, options = {}) {
  const savedConfig = normalizeLegacyMongoUriSetting(paths.configFile, paths.mainLogFile);
  const jwtSecret = await loadOrCreateJwtSecret(paths.configFile, paths.mainLogFile);

  if (typeof jwtSecret !== 'string' || jwtSecret.length < 32) {
    throw new Error(
      `Invalid authentication key returned by secure storage (type=${describeValueType(jwtSecret)}).`
    );
  }

  const overrides = savedConfig.settings && typeof savedConfig.settings === 'object' && !Array.isArray(savedConfig.settings)
    ? savedConfig.settings
    : {};

  const rawEnv = {
    ...process.env,
    NODE_ENV: 'production',
    DOCUMIND_PACKAGED: 'true',
    DOCUMIND_ALLOW_DEGRADED_START: 'true',
    DOCUMIND_DATA_DIR: paths.root,
    DOCUMENTS_DIR: paths.documentsDir,
    CHAT_IMAGES_DIR: paths.imagesDir,
    AVATARS_DIR: paths.avatarsDir,
    DOCUMIND_FRONTEND_DIST: options.frontendDistDir || '',
    HOST: '127.0.0.1',
    // Port 0 lets the OS assign an available loopback port with no conflicts
    PORT: '0',
    OLLAMA_URL: coerceSettingToString('OLLAMA_URL', overrides.OLLAMA_URL, DEFAULT_RUNTIME_SETTINGS.OLLAMA_URL),
    LLM_MODEL: coerceSettingToString('LLM_MODEL', overrides.LLM_MODEL, DEFAULT_RUNTIME_SETTINGS.LLM_MODEL),
    EMBEDDING_MODEL: coerceSettingToString('EMBEDDING_MODEL', overrides.EMBEDDING_MODEL, DEFAULT_RUNTIME_SETTINGS.EMBEDDING_MODEL),
    VISION_MODEL: coerceSettingToString('VISION_MODEL', overrides.VISION_MODEL, DEFAULT_RUNTIME_SETTINGS.VISION_MODEL),
    MONGO_URI: coerceSettingToString('MONGO_URI', overrides.MONGO_URI, DEFAULT_RUNTIME_SETTINGS.MONGO_URI),
    JWT_EXPIRES_IN: coerceSettingToString('JWT_EXPIRES_IN', overrides.JWT_EXPIRES_IN, DEFAULT_RUNTIME_SETTINGS.JWT_EXPIRES_IN),
    AI_PRELOAD: coerceSettingToString('AI_PRELOAD', overrides.AI_PRELOAD, DEFAULT_RUNTIME_SETTINGS.AI_PRELOAD),
    JWT_SECRET: jwtSecret,
  };

  return validateAndSanitizeEnv(rawEnv, paths.mainLogFile);
}

module.exports = {
  DEFAULT_RUNTIME_SETTINGS,
  createProductionPaths,
  appendLog,
  validateAndSanitizeEnv,
  buildProductionBackendEnv,
};
