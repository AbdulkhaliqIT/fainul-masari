/**
 * api.js — عميل الاتصال المركزي وتدوير التوكن الأحادي (Single-Use Refresh Token Rotation)
 */
const API = (() => {
  const BASE = '/api/v1';
  let accessToken = localStorage.getItem('masari_access_token');
  let refreshToken = localStorage.getItem('masari_refresh_token');
  let isRefreshing = false;
  let refreshQueue = [];

  const setTokens = (access, refresh) => {
    if (access) {
      accessToken = access;
      localStorage.setItem('masari_access_token', access);
    }
    if (refresh) {
      refreshToken = refresh;
      localStorage.setItem('masari_refresh_token', refresh);
    }
    window.dispatchEvent(new Event('masari:tokens'));
  };

  const clearTokens = () => {
    accessToken = null;
    refreshToken = null;
    localStorage.removeItem('masari_access_token');
    localStorage.removeItem('masari_refresh_token');
    localStorage.removeItem('masari_user');
  };

  const request = async (method, path, body = null, options = {}) => {
    const headers = { 'Content-Type': 'application/json' };
    if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;
    if (options.binary) headers.Accept = 'application/octet-stream';

    const config = { method, headers };
    if (options.signal) config.signal = options.signal;
    if (options.cache) config.cache = options.cache;
    if (body && method !== 'GET') config.body = JSON.stringify(body);

    let res;
    try {
      res = await fetch(`${BASE}${path}`, config);
    } catch (err) {
      if (!options.binary || !options.signal?.aborted) {
        window.dispatchEvent(new Event('masari:network-error'));
      }
      return {
        success: false,
        error: { code: 'NETWORK_ERROR', message: 'تعذر الاتصال بخادم مساري، يرجى التحقق من الشبكة' }
      };
    }

    // في حال تم تعليق الحساب أثناء الجلسة (403 ACCOUNT_NOT_ACTIVE) أو إبطال الجلسة فوراً (401 TOKEN_REVOKED)
    if (res.status === 403 || (res.status === 401 && path !== '/auth/login' && path !== '/auth/refresh')) {
      const cloned = res.clone();
      const errBody = await cloned.json().catch(() => ({}));
      const errCode = errBody?.error?.code;

      if (errCode === 'ACCOUNT_NOT_ACTIVE' || errCode === 'TOKEN_REVOKED') {
        clearTokens();
        if (typeof Auth !== 'undefined') {
          Auth.forceLogout(errBody?.error?.message || 'تم تعليق الحساب أو إبطال الجلسة من قِبل الإدارة');
        }
        return { success: false, status: res.status, ...errBody };
      }
    }

    // تدوير التوكن تلقائياً عند انتهاء صلاحية access_token (401)
    if (
      res.status === 401 &&
      refreshToken &&
      !options._retried &&
      path !== '/auth/login' &&
      path !== '/auth/refresh'
    ) {
      if (!isRefreshing) {
        isRefreshing = true;
        try {
          const refreshRes = await fetch(`${BASE}/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh_token: refreshToken })
          });

          if (refreshRes.ok) {
            const data = await refreshRes.json();
            const newAccess = data.data?.tokens?.access_token || data.data?.accessToken;
            const newRefresh = data.data?.tokens?.refresh_token || data.data?.refreshToken;
            setTokens(newAccess, newRefresh);
            refreshQueue.forEach((cb) => cb(true));
          } else {
            const refreshErr = await refreshRes.json().catch(() => ({}));
            clearTokens();
            refreshQueue.forEach((cb) => cb(false));
            if (typeof Auth !== 'undefined') {
              Auth.forceLogout(
                refreshErr?.error?.message || 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً'
              );
            }
            return {
              success: false,
              status: 401,
              error: { code: 'SESSION_EXPIRED', message: 'انتهت صلاحية الجلسة' }
            };
          }
        } catch (refreshError) {
          refreshQueue.forEach((cb) => cb(null));
          window.dispatchEvent(new Event('masari:network-error'));
          return {
            success: false,
            error: { code: 'NETWORK_ERROR', message: 'الاتصال منقطع؛ لا تعاود العملية قبل التحقق من حالتها' }
          };
        } finally {
          isRefreshing = false;
          refreshQueue = [];
        }
        return request(method, path, body, { ...options, _retried: true });
      } else {
        return new Promise((resolve) => {
          refreshQueue.push((ok) => {
            if (ok) resolve(request(method, path, body, { ...options, _retried: true }));
            else if (ok === null) resolve({
              success: false,
              error: { code: 'NETWORK_ERROR', message: 'تعذر الاتصال؛ تحقق من حالته قبل إعادة الإجراء' }
            });
            else
              resolve({
                success: false,
                status: 401,
                error: { code: 'SESSION_EXPIRED', message: 'انتهت صلاحية الجلسة' }
              });
          });
        });
      }
    }

    if (options.binary && res.ok) {
      const type = res.headers.get('X-Document-Content-Type') || res.headers.get('Content-Type') || '';
      const data = new Blob([await res.arrayBuffer()], { type });
      window.dispatchEvent(new Event('masari:http-ok'));
      return { success: true, data };
    }
    const json = await res.json().catch(() => ({}));
    window.dispatchEvent(new Event('masari:http-ok'));
    if (!res.ok) {
      return { success: false, status: res.status, ...json };
    }
    return json;
  };

  const downloadCsv = async (path, filename) => {
    try {
      const response = await fetch(`${BASE}${path}`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        return { success: false, error: error.error || { message: 'تعذر التصدير' } };
      }
      const blob = await response.blob();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      return { success: true };
    } catch (err) {
      window.dispatchEvent(new Event('masari:network-error'));
      return { success: false, error: { code: 'NETWORK_ERROR', message: 'تعذر الاتصال؛ لم يُصدّر التقرير' } };
    }
  };

  return {
    get: (path, options) => request('GET', path, null, options),
    getAttachment: (path, signal) => request('GET', path, null, { signal, binary: true, cache: 'no-store' }),
    post: (path, body) => request('POST', path, body),
    patch: (path, body, options) => request('PATCH', path, body, options),
    put: (path, body) => request('PUT', path, body),
    delete: (path) => request('DELETE', path),
    setTokens,
    clearTokens,
    getAccessToken: () => accessToken,
    getRefreshToken: () => refreshToken,
    downloadCsv,
    BASE
  };
})();
