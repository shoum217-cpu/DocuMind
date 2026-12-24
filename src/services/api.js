export const API_BASE_URL = 'http://localhost:5000';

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
