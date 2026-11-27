const axios = require('axios');

const DEFAULT_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes (well under Render's 15-minute sleep threshold)

const state = {
  enabled: false,
  targetUrl: null,
  intervalMs: DEFAULT_INTERVAL_MS,
  startedAt: null,
  lastPingAt: null,
  lastStatus: 'pending',
  lastStatusCode: null,
  lastLatencyMs: null,
  lastError: null,
  pingCount: 0,
  failureCount: 0,
};

let intervalHandle = null;
let warmupHandle = null;

function resolveTargetUrl(port) {
  const raw =
    process.env.KEEP_ALIVE_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    process.env.APP_URL ||
    `http://127.0.0.1:${port}`;

  return raw.replace(/\/+$/, '');
}

async function pingSelf(healthUrl) {
  const start = Date.now();
  try {
    const response = await axios.get(healthUrl, {
      timeout: 10000,
      headers: {
        'User-Agent': 'Parot-KeepAlive/1.0',
        'X-Parot-KeepAlive': '1',
      },
      validateStatus: () => true,
    });

    const latency = Date.now() - start;
    state.lastPingAt = new Date().toISOString();
    state.lastStatusCode = response.status;
    state.lastLatencyMs = latency;
    state.pingCount += 1;

    if (response.status >= 200 && response.status < 400) {
      state.lastStatus = 'ok';
      state.lastError = null;
      console.log(`[KeepAlive] Ping OK (${response.status}) -> ${healthUrl} [${latency}ms]`);
    } else {
      state.lastStatus = 'degraded';
      state.failureCount += 1;
      state.lastError = `HTTP ${response.status}`;
      console.warn(`[KeepAlive] Unexpected status ${response.status} from ${healthUrl}`);
    }
  } catch (err) {
    const latency = Date.now() - start;
    state.lastPingAt = new Date().toISOString();
    state.lastStatus = 'error';
    state.lastStatusCode = null;
    state.lastLatencyMs = latency;
    state.lastError = err.message;
    state.pingCount += 1;
    state.failureCount += 1;
    console.warn(`[KeepAlive] Ping failed (${healthUrl}): ${err.message}`);
  }
}

function startKeepAlive({ port = 3000 } = {}) {
  if (process.env.DISABLE_KEEP_ALIVE === 'true') {
    console.log('[KeepAlive] Disabled via DISABLE_KEEP_ALIVE=true');
    return getKeepAliveStatus();
  }

  stopKeepAlive();

  const parsedInterval = Number(process.env.KEEP_ALIVE_INTERVAL_MS);
  const intervalMs =
    Number.isFinite(parsedInterval) && parsedInterval >= 10000
      ? parsedInterval
      : DEFAULT_INTERVAL_MS;

  const baseUrl = resolveTargetUrl(port);
  const healthUrl = `${baseUrl}/health`;

  state.enabled = true;
  state.targetUrl = healthUrl;
  state.intervalMs = intervalMs;
  state.startedAt = new Date().toISOString();
  state.lastStatus = 'scheduled';

  console.log(
    `[KeepAlive] Active -> pinging ${healthUrl} every ${Math.round(intervalMs / 1000)}s to prevent Render sleep`
  );

  // Initial warmup ping shortly after startup
  warmupHandle = setTimeout(() => {
    pingSelf(healthUrl);
  }, 5000);
  if (warmupHandle.unref) warmupHandle.unref();

  // Periodic self-ping well below Render's 15-minute idle sleep timeout
  intervalHandle = setInterval(() => {
    pingSelf(healthUrl);
  }, intervalMs);
  if (intervalHandle.unref) intervalHandle.unref();

  return getKeepAliveStatus();
}

function stopKeepAlive() {
  if (warmupHandle) {
    clearTimeout(warmupHandle);
    warmupHandle = null;
  }
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
  state.enabled = false;
}

function getKeepAliveStatus() {
  return { ...state };
}

module.exports = {
  startKeepAlive,
  stopKeepAlive,
  getKeepAliveStatus,
  pingSelf,
};
