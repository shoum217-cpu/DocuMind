const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  SETUP_VERSION,
  MODEL_CATALOG,
  ALLOWED_MODEL_IDS,
  ALLOWED_COMPONENT_IDS,
  loadSetupState,
  saveSetupState,
  modelTagsMatch,
} = require('../electron/setupState.cjs');
const { createPreviewDetector } = require('../electron/dependencyManager.cjs');
const { createModelDownloadManager } = require('../electron/modelDownloadManager.cjs');

async function run() {
  const results = [];
  const check = async (name, fn) => {
    await fn();
    results.push({ name, ok: true });
    console.log(`PASS: ${name}`);
  };

  const tmpUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'dm-setup-test-'));

  try {
    await check('Model catalog matches required & optional allowlist', () => {
      assert.strictEqual(MODEL_CATALOG.length, 3);
      assert.ok(ALLOWED_MODEL_IDS.has('qwen3:4b-instruct-2507-q4_K_M'));
      assert.ok(ALLOWED_MODEL_IDS.has('nomic-embed-text:latest'));
      assert.ok(ALLOWED_MODEL_IDS.has('qwen2.5vl:3b'));
      assert.ok(!ALLOWED_MODEL_IDS.has('malicious/model:latest'));
      assert.ok(ALLOWED_COMPONENT_IDS.has('mongodb'));
      assert.ok(ALLOWED_COMPONENT_IDS.has('ollama'));
      assert.ok(!ALLOWED_COMPONENT_IDS.has('powershell'));
    });

    await check('Model tag matching handles :latest normalization', () => {
      assert.strictEqual(modelTagsMatch('nomic-embed-text', 'nomic-embed-text:latest'), true);
      assert.strictEqual(modelTagsMatch('qwen2.5vl:3b', 'qwen2.5vl:3b'), true);
      assert.strictEqual(modelTagsMatch('qwen3:4b', 'qwen3:4b-instruct-2507-q4_K_M'), false);
    });

    await check('Fresh install defaults to incomplete setup state', () => {
      const state = loadSetupState(tmpUserData);
      assert.strictEqual(state.setupVersion, SETUP_VERSION);
      assert.strictEqual(state.completed, false);
      assert.strictEqual(state.currentStep, 'welcome');
    });

    await check('Interrupted setup persists currentStep and skipped optional models without secrets', () => {
      saveSetupState(tmpUserData, {
        currentStep: 'models',
        skippedOptionalModels: ['qwen2.5vl:3b', 'untrusted-id'],
        pendingDownloads: ['nomic-embed-text:latest'],
        jwtSecret: 'should-be-dropped',
      });
      const loaded = loadSetupState(tmpUserData);
      assert.strictEqual(loaded.currentStep, 'models');
      assert.deepStrictEqual(loaded.skippedOptionalModels, ['qwen2.5vl:3b']);
      assert.deepStrictEqual(loaded.pendingDownloads, ['nomic-embed-text:latest']);
      assert.strictEqual('jwtSecret' in loaded, false);
    });

    await check('Preview mode never writes to userData', () => {
      const previewTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dm-setup-preview-'));
      saveSetupState(previewTmp, { completed: true }, { preview: true });
      const exists = fs.existsSync(path.join(previewTmp, 'config', 'setup-state.json'));
      assert.strictEqual(exists, false);
      fs.rmSync(previewTmp, { recursive: true, force: true });
    });

    await check('Simulated fresh install detects missing MongoDB, stopped Ollama, missing models', async () => {
      const detector = createPreviewDetector();
      const s = await detector.detect({ includeInternet: false });
      assert.strictEqual(s.mongodb.status, 'missing');
      assert.strictEqual(s.ollama.status, 'stopped');
      assert.strictEqual(s.requiredReady, false);
      assert.strictEqual(s.allRequiredReady, false);
    });

    await check('Simulated install/start + sequential model download reaches ready state', async () => {
      const detector = createPreviewDetector();
      await detector.installComponent('mongodb');
      await detector.startComponent('ollama');

      const events = [];
      const downloader = createModelDownloadManager({
        previewDetector: detector,
        onProgress: (evt) => events.push(evt),
      });

      assert.throws(() => downloader.enqueueDownload('evil-model:latest'));

      downloader.enqueueDownload('nomic-embed-text:latest');
      downloader.enqueueDownload('qwen3:4b-instruct-2507-q4_K_M');

      for (let i = 0; i < 60; i += 1) {
        const doneCount = events.filter((e) => e.state === 'completed').length;
        if (doneCount === 2) break;
        await new Promise((r) => setTimeout(r, 150));
      }

      const after = await detector.detect({ includeInternet: false });
      assert.strictEqual(after.allRequiredReady, true);
      const vision = after.models.find((m) => m.id === 'qwen2.5vl:3b');
      assert.strictEqual(vision.installed, false);
      assert.strictEqual(vision.required, false);
    });

    await check('Completed setup persists across simulated restart', () => {
      saveSetupState(tmpUserData, {
        completed: true,
        completedAt: '2026-12-29T00:00:00.000Z',
        currentStep: 'complete',
      });
      const reloaded = loadSetupState(tmpUserData);
      assert.strictEqual(reloaded.completed, true);
      assert.strictEqual(reloaded.setupVersion, SETUP_VERSION);
    });

    console.log(`\nALL ${results.length} SIMULATION TESTS PASSED.`);
  } finally {
    fs.rmSync(tmpUserData, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
