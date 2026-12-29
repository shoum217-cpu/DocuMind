const CONTEXT = 8192;
const KEEP_ALIVE = "30m";

let activePreloadPromise = null;

function isPreloadEnabled() {
    return String(process.env.AI_PRELOAD || "false").trim().toLowerCase() === "true";
}

function modelsMatch(installedName, targetName) {
    if (!installedName || !targetName) return false;
    if (installedName === targetName) return true;
    const normInstalled = installedName.includes(":") ? installedName : `${installedName}:latest`;
    const normTarget = targetName.includes(":") ? targetName : `${targetName}:latest`;
    return normInstalled === normTarget;
}

async function runPreload() {
    if (!isPreloadEnabled()) {
        console.log("DocuMind preload: Disabled (AI_PRELOAD is not true).");
        return { status: "disabled" };
    }

    const ollamaUrl = (process.env.OLLAMA_URL || "").replace(/\/+$/, "");
    const model = (process.env.LLM_MODEL || "").trim();

    if (!ollamaUrl || !model) {
        console.log("DocuMind preload: Skipped (OLLAMA_URL or LLM_MODEL not configured).");
        return { status: "unconfigured" };
    }

    // 1. Check Ollama availability & confirm model is installed locally
    let tagsData;
    try {
        const tagsRes = await fetch(`${ollamaUrl}/api/tags`, {
            signal: AbortSignal.timeout(3000)
        });
        if (!tagsRes.ok) {
            console.log(`DocuMind preload: Ollama unavailable (HTTP ${tagsRes.status}).`);
            return { status: "unavailable" };
        }
        tagsData = await tagsRes.json();
    } catch {
        console.log("DocuMind preload: Ollama is not reachable; skipping preload.");
        return { status: "unavailable" };
    }

    const installedModels = Array.isArray(tagsData?.models) ? tagsData.models : [];
    const isInstalled = installedModels.some((entry) =>
        modelsMatch(entry?.name || entry?.model, model)
    );

    if (!isInstalled) {
        console.log(`DocuMind preload: Model "${model}" is not installed locally; skipping preload.`);
        return { status: "not_installed" };
    }

    // 2. Check whether the configured model is already loaded
    try {
        const psRes = await fetch(`${ollamaUrl}/api/ps`, {
            signal: AbortSignal.timeout(3000)
        });
        if (psRes.ok) {
            const psData = await psRes.json();
            const runningModels = Array.isArray(psData?.models) ? psData.models : [];
            const alreadyLoaded = runningModels.some((entry) =>
                modelsMatch(entry?.name || entry?.model, model)
            );
            if (alreadyLoaded) {
                console.log(`DocuMind preload: Model "${model}" is already loaded in memory.`);
                return { status: "already_loaded" };
            }
        }
    } catch {
        // Proceed to preload if /api/ps is unavailable
    }

    // 3. Trigger lightweight model preload with matching num_ctx and keep_alive
    const startMs = Date.now();
    console.log(`DocuMind preload: Loading "${model}" (num_ctx=${CONTEXT}, keep_alive=${KEEP_ALIVE})...`);

    try {
        const loadRes = await fetch(`${ollamaUrl}/api/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                model,
                messages: [],
                stream: false,
                keep_alive: KEEP_ALIVE,
                options: {
                    num_ctx: CONTEXT
                }
            }),
            signal: AbortSignal.timeout(120000)
        });

        if (!loadRes.ok) {
            console.log(`DocuMind preload: Failed to preload "${model}" (HTTP ${loadRes.status}).`);
            return { status: "failed" };
        }

        const loadData = await loadRes.json().catch(() => ({}));
        const elapsedSec = ((Date.now() - startMs) / 1000).toFixed(1);
        const reportedLoadSec = loadData?.load_duration
            ? `${(loadData.load_duration / 1e9).toFixed(1)}s`
            : `${elapsedSec}s`;

        console.log(`DocuMind preload: Model "${model}" ready (load: ${reportedLoadSec}, total: ${elapsedSec}s).`);
        return { status: "loaded", durationMs: Date.now() - startMs };
    } catch (error) {
        console.log(`DocuMind preload: Skipped due to error (${error?.message || "unknown"}).`);
        return { status: "error" };
    }
}

function preloadModel() {
    if (activePreloadPromise) {
        return activePreloadPromise;
    }

    activePreloadPromise = runPreload().finally(() => {
        activePreloadPromise = null;
    });

    return activePreloadPromise;
}

module.exports = preloadModel;
