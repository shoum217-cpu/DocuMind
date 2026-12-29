function resolveDefaultApiBaseUrl() {
  if (typeof window !== 'undefined' && window.location) {
    const { protocol, port, origin } = window.location;
    // In production Electron (served from loopback Express on a dynamic port),
    // the frontend and backend share the exact same origin.
    // Only fall back to localhost:5000 during Vite dev (5173) / preview (4173).
    if (
      (protocol === 'http:' || protocol === 'https:') &&
      port !== '5173' &&
      port !== '4173'
    ) {
      return origin;
    }
  }
  return 'http://localhost:5000';
}

export const API_BASE_URL = resolveDefaultApiBaseUrl();

let getTokenFn = () => null;
let onUnauthorizedFn = () => {};

export function configureApiAuth({ getToken, onUnauthorized }) {
  getTokenFn = typeof getToken === 'function' ? getToken : () => null;
  onUnauthorizedFn =
    typeof onUnauthorized === 'function' ? onUnauthorized : () => {};
}

function resolveUrl(pathOrUrl) {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const normalizedPath = pathOrUrl.startsWith('/')
    ? pathOrUrl
    : `/${pathOrUrl}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

function isInternalApiUrl(url) {
  return url.startsWith(`${API_BASE_URL}/`) || url === API_BASE_URL;
}

export async function apiFetch(pathOrUrl, options = {}) {
  const {
    skipAuth = false,
    skipUnauthorizedHandler = false,
    rawResponse = false,
    headers: customHeaders = {},
    body,
    ...restOptions
  } = options;

  const url = resolveUrl(pathOrUrl);
  const attachAuth = !skipAuth && isInternalApiUrl(url);
  const requestToken = attachAuth ? getTokenFn() : null;

  const headers = new Headers(customHeaders);
  if (attachAuth && requestToken) {
    headers.set('Authorization', `Bearer ${requestToken}`);
  }

  let preparedBody = body;
  if (
    body !== undefined &&
    body !== null &&
    !(body instanceof FormData) &&
    typeof body === 'object' &&
    !(body instanceof Blob)
  ) {
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    preparedBody = JSON.stringify(body);
  }

  const response = await fetch(url, {
    ...restOptions,
    headers,
    body: preparedBody,
  });

  if (response.status === 401 && attachAuth && !skipUnauthorizedHandler) {
    onUnauthorizedFn(requestToken);
    const errorData = await response.json().catch(() => ({}));
    const err = new Error(
      errorData.message || 'Your session has expired. Please sign in again.'
    );
    err.status = 401;
    throw err;
  }

  if (rawResponse) {
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const err = new Error(
        errorData.message || `Request failed with status ${response.status}`
      );
      err.status = response.status;
      throw err;
    }
    return response;
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const err = new Error(
      data.message || `Request failed with status ${response.status}`
    );
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

export function isConnectionError(error) {
  if (!error) return false;
  if (error.name === 'AbortError') return false;
  return (
    error.name === 'TypeError' ||
    error.name === 'TimeoutError' ||
    /failed to fetch|networkerror|network request failed/i.test(
      error.message || ''
    )
  );
}

export async function apiStreamNdjson(
  pathOrUrl,
  { body, signal, onEvent } = {}
) {
  const url = resolveUrl(pathOrUrl);
  const attachAuth = isInternalApiUrl(url);
  const requestToken = attachAuth ? getTokenFn() : null;

  const headers = new Headers({
    'Content-Type': 'application/json',
    Accept: 'application/x-ndjson',
  });
  if (attachAuth && requestToken) {
    headers.set('Authorization', `Bearer ${requestToken}`);
  }

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body ?? {}),
    signal,
  });

  if (response.status === 401 && attachAuth) {
    onUnauthorizedFn(requestToken);
    const errorData = await response.json().catch(() => ({}));
    const err = new Error(
      errorData.message || 'Your session has expired. Please sign in again.'
    );
    err.status = 401;
    throw err;
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const err = new Error(
      errorData.message || `Request failed with status ${response.status}`
    );
    err.status = response.status;
    err.data = errorData;
    throw err;
  }

  if (!response.body) {
    throw new Error('Streaming is not supported in this browser environment.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let finalEvent = null;

  const handleLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const evt = JSON.parse(trimmed);
    if (evt.type === 'error') {
      const err = new Error(evt.message || 'AI response generation failed.');
      err.status = evt.statusCode || 500;
      throw err;
    }
    if (evt.type === 'done') {
      finalEvent = evt;
    }
    onEvent?.(evt);
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        handleLine(line);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      handleLine(buffer);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Ignore already released lock
    }
  }

  return finalEvent;
}
