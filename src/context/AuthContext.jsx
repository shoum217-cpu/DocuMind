import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  API_BASE_URL,
  apiFetch,
  configureApiAuth,
  isConnectionError,
} from '../services/api';
import {
  deleteUserAvatar,
  fetchAvatarBlobUrl,
  fetchCurrentUserProfile,
  saveUserAvatar,
} from '../services/avatarService';

const AUTH_STORAGE_KEY = 'documind_auth_session';

const AuthContext = createContext(null);

function decodeJwtPayload(token) {
  try {
    const parts = String(token).split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      '='
    );
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

function isTokenExpired(token) {
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.exp !== 'number') {
    return !payload;
  }
  return payload.exp * 1000 <= Date.now();
}

function readStoredSession() {
  const storages = [
    { type: 'local', store: window.localStorage },
    { type: 'session', store: window.sessionStorage },
  ];

  for (const { type, store } of storages) {
    try {
      const raw = store.getItem(AUTH_STORAGE_KEY);
      if (!raw) continue;

      const parsed = JSON.parse(raw);
      if (
        !parsed ||
        typeof parsed.token !== 'string' ||
        !parsed.token ||
        !parsed.user ||
        !parsed.user.id ||
        !parsed.user.username
      ) {
        store.removeItem(AUTH_STORAGE_KEY);
        continue;
      }

      if (isTokenExpired(parsed.token)) {
        store.removeItem(AUTH_STORAGE_KEY);
        return { expired: true, session: null };
      }

      return {
        expired: false,
        session: {
          token: parsed.token,
          user: {
            id: String(parsed.user.id),
            username: String(parsed.user.username),
            email: parsed.user.email ? String(parsed.user.email) : null,
          },
          persist: type === 'local',
        },
      };
    } catch {
      try {
        store.removeItem(AUTH_STORAGE_KEY);
      } catch {
        // Ignore storage access errors
      }
    }
  }

  return { expired: false, session: null };
}

function writeStoredSession({ token, user, persist }) {
  const payload = JSON.stringify({
    token,
    user: {
      id: String(user.id),
      username: String(user.username),
      email: user.email ? String(user.email) : null,
    },
  });

  try {
    if (persist) {
      window.localStorage.setItem(AUTH_STORAGE_KEY, payload);
      window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(AUTH_STORAGE_KEY, payload);
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function clearStoredSession() {
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  try {
    window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

const DEFAULT_AVATAR_META = {
  hasAvatar: false,
  cornerRadius: 25,
  edits: null,
  width: 0,
  height: 0,
  updatedAt: null,
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authNotice, setAuthNotice] = useState('');
  const [avatarMeta, setAvatarMeta] = useState(DEFAULT_AVATAR_META);
  const [avatarUrl, setAvatarUrl] = useState(null);
  const [isAvatarLoading, setIsAvatarLoading] = useState(false);

  const tokenRef = useRef(null);
  const sessionEpochRef = useRef(0);
  const avatarBlobUrlRef = useRef(null);
  tokenRef.current = token;

  const revokeCurrentAvatarBlob = useCallback(() => {
    if (avatarBlobUrlRef.current) {
      URL.revokeObjectURL(avatarBlobUrlRef.current);
      avatarBlobUrlRef.current = null;
    }
    setAvatarUrl(null);
  }, []);

  const clearAuthNotice = useCallback(() => {
    setAuthNotice('');
  }, []);

  const logout = useCallback(
    (noticeMessage = '') => {
      sessionEpochRef.current += 1;
      clearStoredSession();
      revokeCurrentAvatarBlob();
      setAvatarMeta(DEFAULT_AVATAR_META);
      tokenRef.current = null;
      setToken(null);
      setUser(null);
      setAuthNotice(typeof noticeMessage === 'string' ? noticeMessage : '');
    },
    [revokeCurrentAvatarBlob]
  );

  const handleUnauthorized = useCallback(
    (rejectedToken) => {
      if (!rejectedToken || rejectedToken !== tokenRef.current) {
        return;
      }
      logout('Your session has expired. Please sign in again.');
    },
    [logout]
  );

  useEffect(() => {
    configureApiAuth({
      getToken: () => tokenRef.current,
      onUnauthorized: handleUnauthorized,
    });
  }, [handleUnauthorized]);

  const applyAuthenticatedSession = useCallback(
    ({ token: nextToken, user: nextUser, persist }) => {
      const normalizedUser = {
        id: String(nextUser.id || nextUser._id),
        username: String(nextUser.username),
        email: nextUser.email ? String(nextUser.email) : null,
      };
      sessionEpochRef.current += 1;
      revokeCurrentAvatarBlob();
      setAvatarMeta(DEFAULT_AVATAR_META);
      writeStoredSession({
        token: nextToken,
        user: normalizedUser,
        persist: Boolean(persist),
      });
      tokenRef.current = nextToken;
      setToken(nextToken);
      setUser(normalizedUser);
      setAuthNotice('');
    },
    [revokeCurrentAvatarBlob]
  );

  const restoreSession = useCallback(async (signal) => {
    const epochAtStart = sessionEpochRef.current;
    setIsLoading(true);

    const { expired, session } = readStoredSession();

    if (!session) {
      if (epochAtStart === sessionEpochRef.current) {
        tokenRef.current = null;
        setToken(null);
        setUser(null);
        if (expired) {
          setAuthNotice('Your session has expired. Please sign in again.');
        }
        setIsLoading(false);
      }
      return;
    }

    // Optimistically set stored session while verifying against backend
    tokenRef.current = session.token;
    setToken(session.token);
    setUser(session.user);

    try {
      const response = await fetch(`${API_BASE_URL}/api/documents`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${session.token}`,
        },
        signal,
      });

      if (signal?.aborted || epochAtStart !== sessionEpochRef.current) {
        return;
      }

      if (response.status === 401) {
        clearStoredSession();
        tokenRef.current = null;
        setToken(null);
        setUser(null);
        setAuthNotice('Your session has expired. Please sign in again.');
      }
      // For 200 or 5xx, keep the restored session active (backend availability is checked gently)
    } catch (error) {
      if (error?.name === 'AbortError') {
        return;
      }
      // Do not log out if local backend is temporarily unreachable
    } finally {
      if (!signal?.aborted && epochAtStart === sessionEpochRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    restoreSession(controller.signal);
    return () => controller.abort();
  }, [restoreSession]);

  const login = useCallback(
    async ({ login: loginIdentifier, password, keepSignedIn = true }) => {
      try {
        const data = await apiFetch('/api/auth/login', {
          method: 'POST',
          skipAuth: true,
          body: {
            login: loginIdentifier,
            password,
          },
        });

        if (!data?.token || !data?.user) {
          throw new Error('Invalid authentication response from server.');
        }

        applyAuthenticatedSession({
          token: data.token,
          user: data.user,
          persist: keepSignedIn,
        });

        return data;
      } catch (error) {
        if (isConnectionError(error)) {
          throw new Error(
            "Unable to connect to DocuMind's backend. Make sure the server is running."
          );
        }
        throw error;
      }
    },
    [applyAuthenticatedSession]
  );

  const register = useCallback(
    async ({ username, email, password }) => {
      try {
        const payload = {
          username,
          password,
          ...(email ? { email } : {}),
        };

        const data = await apiFetch('/api/auth/register', {
          method: 'POST',
          skipAuth: true,
          body: payload,
        });

        if (data?.token && data?.user) {
          applyAuthenticatedSession({
            token: data.token,
            user: data.user,
            persist: true,
          });
          return { authenticated: true, data };
        }

        return { authenticated: false, data };
      } catch (error) {
        if (isConnectionError(error)) {
          throw new Error(
            "Unable to connect to DocuMind's backend. Make sure the server is running."
          );
        }
        throw error;
      }
    },
    [applyAuthenticatedSession]
  );

  const loadUserAvatar = useCallback(
    async (signal) => {
      if (!tokenRef.current) {
        revokeCurrentAvatarBlob();
        setAvatarMeta(DEFAULT_AVATAR_META);
        return;
      }

      const epochAtStart = sessionEpochRef.current;
      setIsAvatarLoading(true);
      try {
        const profile = await fetchCurrentUserProfile(signal);
        if (signal?.aborted || epochAtStart !== sessionEpochRef.current) {
          return;
        }

        const nextMeta = profile?.avatar || DEFAULT_AVATAR_META;
        setAvatarMeta(nextMeta);

        if (nextMeta.hasAvatar) {
          const nextBlobUrl = await fetchAvatarBlobUrl('avatar', signal);
          if (signal?.aborted || epochAtStart !== sessionEpochRef.current) {
            if (nextBlobUrl) URL.revokeObjectURL(nextBlobUrl);
            return;
          }
          if (avatarBlobUrlRef.current) {
            URL.revokeObjectURL(avatarBlobUrlRef.current);
          }
          avatarBlobUrlRef.current = nextBlobUrl;
          setAvatarUrl(nextBlobUrl);
        } else {
          revokeCurrentAvatarBlob();
        }
      } catch (error) {
        if (error?.name === 'AbortError') return;
        // Keep existing initials fallback gracefully if offline
      } finally {
        if (!signal?.aborted && epochAtStart === sessionEpochRef.current) {
          setIsAvatarLoading(false);
        }
      }
    },
    [revokeCurrentAvatarBlob]
  );

  useEffect(() => {
    if (!token || !user?.id) {
      revokeCurrentAvatarBlob();
      setAvatarMeta(DEFAULT_AVATAR_META);
      return undefined;
    }

    const controller = new AbortController();
    loadUserAvatar(controller.signal);
    return () => controller.abort();
  }, [token, user?.id, loadUserAvatar, revokeCurrentAvatarBlob]);

  useEffect(() => {
    return () => {
      if (avatarBlobUrlRef.current) {
        URL.revokeObjectURL(avatarBlobUrlRef.current);
        avatarBlobUrlRef.current = null;
      }
    };
  }, []);

  const updateAvatar = useCallback(
    async ({ avatarBlob, sourceBlob, cornerRadius, edits }) => {
      const response = await saveUserAvatar({
        avatarBlob,
        sourceBlob,
        cornerRadius,
        edits,
      });

      const nextMeta = response.avatar || {
        ...DEFAULT_AVATAR_META,
        hasAvatar: true,
        cornerRadius,
        edits,
      };
      setAvatarMeta(nextMeta);

      // Update visible avatar across the whole app immediately from the saved blob
      const nextBlobUrl = URL.createObjectURL(avatarBlob);
      if (avatarBlobUrlRef.current) {
        URL.revokeObjectURL(avatarBlobUrlRef.current);
      }
      avatarBlobUrlRef.current = nextBlobUrl;
      setAvatarUrl(nextBlobUrl);

      return response;
    },
    []
  );

  const removeAvatar = useCallback(async () => {
    const response = await deleteUserAvatar();
    revokeCurrentAvatarBlob();
    setAvatarMeta(response.avatar || DEFAULT_AVATAR_META);
    return response;
  }, [revokeCurrentAvatarBlob]);

  const value = {
    user,
    token,
    isAuthenticated: Boolean(token && user),
    isLoading,
    authNotice,
    clearAuthNotice,
    avatarMeta,
    avatarUrl,
    isAvatarLoading,
    refreshAvatar: () => loadUserAvatar(),
    updateAvatar,
    removeAvatar,
    login,
    register,
    logout,
    restoreSession,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
