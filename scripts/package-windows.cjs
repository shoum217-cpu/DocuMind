const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const MODE = process.argv.includes('--dist') ? 'dist' : 'dir';
const PROJECT_ROOT = path.resolve(__dirname, '..');
const RELEASE_DIR = path.join(PROJECT_ROOT, 'release');
const BUILD_BASE_DIR = path.join(
  process.env.LOCALAPPDATA || os.tmpdir(),
  'DocuMind-Build'
);
const LOCK_FILE = path.join(BUILD_BASE_DIR, 'package.lock');
const STAGING_DIR = path.join(BUILD_BASE_DIR, `staging-${Date.now()}`);

const REQUIRED_RUNTIME_FILES = [
  'DocuMind.exe',
  'icudtl.dat',
  'resources.pak',
  'chrome_100_percent.pak',
  'chrome_200_percent.pak',
  'v8_context_snapshot.bin',
  path.join('resources', 'app.asar'),
  path.join('resources', 'dist', 'index.html'),
  path.join('resources', 'logo.png'),
  path.join('resources', 'server', 'src', 'server.js'),
  path.join('resources', 'server', 'node_modules', '@napi-rs', 'canvas', 'package.json'),
  path.join(
    'resources',
    'server',
    'node_modules',
    '@napi-rs',
    'canvas-win32-x64-msvc',
    'skia.win32-x64-msvc.node'
  ),
  path.join(
    'resources',
    'server',
    'node_modules',
    'pdf-parse',
    'dist',
    'pdf-parse',
    'cjs',
    'pdf.worker.mjs'
  ),
];

function acquireLock() {
  fs.mkdirSync(BUILD_BASE_DIR, { recursive: true });
  if (fs.existsSync(LOCK_FILE)) {
    const existingPid = fs.readFileSync(LOCK_FILE, 'utf8').trim();
    throw new Error(
      `Another packaging operation appears to be running (lock: ${LOCK_FILE}, pid: ${existingPid || 'unknown'}). Wait for it to finish or remove the stale lock file.`
    );
  }
  fs.writeFileSync(LOCK_FILE, String(process.pid), 'utf8');
}

function releaseLock() {
  try {
    if (fs.existsSync(LOCK_FILE)) {
      fs.unlinkSync(LOCK_FILE);
    }
  } catch {
    // Ignore cleanup errors
  }
}

function assertNonEmptyFile(filePath, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required file: ${label}`);
  }
  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size === 0) {
    throw new Error(`Required file is empty or invalid: ${label}`);
  }
}

function validateUnpackedRuntime(unpackedDir, label) {
  console.log(`[package-windows] Validating ${label}: ${unpackedDir}`);
  for (const relPath of REQUIRED_RUNTIME_FILES) {
    assertNonEmptyFile(path.join(unpackedDir, relPath), relPath);
  }

  const localesDir = path.join(unpackedDir, 'locales');
  if (!fs.existsSync(localesDir) || !fs.statSync(localesDir).isDirectory()) {
    throw new Error('Missing required directory: locales');
  }
  const pakFiles = fs
    .readdirSync(localesDir)
    .filter((name) => name.toLowerCase().endsWith('.pak'));
  if (pakFiles.length === 0) {
    throw new Error('Required directory locales/ contains no .pak files.');
  }

  console.log(
    `[package-windows] Validation passed (${REQUIRED_RUNTIME_FILES.length} required files + ${pakFiles.length} locale paks).`
  );
}

function ensureTargetExecutableNotLocked(exePath) {
  if (!fs.existsSync(exePath)) return;
  try {
    const fd = fs.openSync(exePath, 'r+');
    fs.closeSync(fd);
  } catch (err) {
    throw new Error(
      `Cannot update ${exePath} because it is currently running or locked (${err.code || err.message}). Close DocuMind and re-run the command. Your existing build was left untouched.`
    );
  }
}

function copyDirectoryVerified(srcDir, destDir) {
  fs.cpSync(srcDir, destDir, { recursive: true, force: true, errorOnExist: false });
}

function removeDirQuietly(dirPath) {
  try {
    if (fs.existsSync(dirPath)) {
      fs.rmSync(dirPath, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
    }
  } catch (err) {
    console.warn(`[package-windows] Warning: failed to remove ${dirPath}: ${err.message}`);
  }
}

function runElectronBuilder() {
  const args = [
    '--config',
    'electron-builder.json',
    '--win',
    '--x64',
    `--config.directories.output="${STAGING_DIR}"`,
  ];
  if (MODE === 'dir') {
    args.push('--dir');
  }

  const binPath = path.join(
    PROJECT_ROOT,
    'node_modules',
    '.bin',
    process.platform === 'win32' ? 'electron-builder.cmd' : 'electron-builder'
  );

  console.log(`[package-windows] Building outside OneDrive into: ${STAGING_DIR}`);
  const result = spawnSync(`"${binPath}"`, args, {
    cwd: PROJECT_ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  if (result.status !== 0) {
    throw new Error(`electron-builder exited with code ${result.status}`);
  }
}

function publishUnpacked(stagedUnpacked) {
  fs.mkdirSync(RELEASE_DIR, { recursive: true });
  const targetDir = path.join(RELEASE_DIR, 'win-unpacked');
  const targetExe = path.join(targetDir, 'DocuMind.exe');
  const nextDir = path.join(RELEASE_DIR, 'win-unpacked.next');
  const prevDir = path.join(RELEASE_DIR, 'win-unpacked.prev');

  // Abort BEFORE touching anything inside release/ if DocuMind.exe is running/locked
  ensureTargetExecutableNotLocked(targetExe);

  removeDirQuietly(nextDir);
  removeDirQuietly(prevDir);

  console.log(`[package-windows] Copying validated build to ${nextDir}`);
  copyDirectoryVerified(stagedUnpacked, nextDir);
  validateUnpackedRuntime(nextDir, 'staged publish copy');

  if (fs.existsSync(targetDir)) {
    fs.renameSync(targetDir, prevDir);
  }

  try {
    fs.renameSync(nextDir, targetDir);
  } catch (swapErr) {
    // Roll back previous working build if final rename fails
    if (fs.existsSync(prevDir) && !fs.existsSync(targetDir)) {
      fs.renameSync(prevDir, targetDir);
    }
    throw new Error(`Failed to publish new build (previous build restored): ${swapErr.message}`);
  }

  removeDirQuietly(prevDir);
  console.log(`[package-windows] Published complete runtime to ${targetDir}`);
}

function publishInstaller() {
  const stagedSetup = path.join(STAGING_DIR, 'DocuMind-Setup.exe');
  assertNonEmptyFile(stagedSetup, 'staged DocuMind-Setup.exe');

  fs.mkdirSync(RELEASE_DIR, { recursive: true });
  const targetSetup = path.join(RELEASE_DIR, 'DocuMind-Setup.exe');
  const tempSetup = path.join(RELEASE_DIR, 'DocuMind-Setup.exe.next');

  fs.copyFileSync(stagedSetup, tempSetup);
  assertNonEmptyFile(tempSetup, 'DocuMind-Setup.exe.next');
  fs.renameSync(tempSetup, targetSetup);
  console.log(`[package-windows] Published installer to ${targetSetup}`);

  const stagedBlockmap = path.join(STAGING_DIR, 'DocuMind-Setup.exe.blockmap');
  if (fs.existsSync(stagedBlockmap)) {
    fs.copyFileSync(stagedBlockmap, path.join(RELEASE_DIR, 'DocuMind-Setup.exe.blockmap'));
  }
}

function main() {
  acquireLock();
  try {
    runElectronBuilder();

    const stagedUnpacked = path.join(STAGING_DIR, 'win-unpacked');
    validateUnpackedRuntime(stagedUnpacked, 'staging directory');

    publishUnpacked(stagedUnpacked);

    if (MODE === 'dist') {
      publishInstaller();
    }

    validateUnpackedRuntime(path.join(RELEASE_DIR, 'win-unpacked'), 'published release');
    console.log(`[package-windows] Done (mode=${MODE}).`);
  } finally {
    removeDirQuietly(STAGING_DIR);
    releaseLock();
  }
}

try {
  main();
} catch (err) {
  console.error(`[package-windows] ERROR: ${err?.message || err}`);
  process.exit(1);
}
