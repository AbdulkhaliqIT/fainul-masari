/**
 * auth.js — المصادقة، إدارة الجلسة، وحراسة الصلاحيات الإدارية (RBAC Guard)
 */
const Auth = (() => {
  let currentUser = JSON.parse(localStorage.getItem('masari_user') || 'null');

  const ADMIN_ROLES = [
    'super_admin',
    'users_manager',
    'drivers_manager',
    'rides_manager',
    'reports_viewer'
  ];

  const login = async (identifier, password) => {
    const res = await API.post('/auth/login', {
      identifier: identifier,
      password: password
    });
    if (!res.success) return res;

    const accessToken = res.data?.tokens?.access_token || res.data?.accessToken;
    const refreshToken = res.data?.tokens?.refresh_token || res.data?.refreshToken;
    API.setTokens(accessToken, refreshToken);

    // جلب بيانات وصلاحيات المشرف من GET /api/v1/auth/me (المستمدة من vw_user_permissions)
    const me = await API.get('/auth/me');
    if (!me.success) {
      API.clearTokens();
      return me;
    }

    const roles = me.data?.roles || [];
    const permissions = me.data?.permissions || [];
    const hasAdminRole = roles.some((r) => ADMIN_ROLES.includes(r));
    const hasDashboardPerm = permissions.includes('dashboard.access');

    if (!hasAdminRole && !hasDashboardPerm) {
      await API.post('/auth/logout', { refresh_token: refreshToken }).catch(() => {});
      API.clearTokens();
      return {
        success: false,
        error: {
          code: 'INSUFFICIENT_PERMISSIONS',
          message: 'هذا الحساب لا يملك دوراً إدارياً أو صلاحية الدخول للوحة التحكم'
        }
      };
    }

    currentUser = me.data;
    localStorage.setItem('masari_user', JSON.stringify(currentUser));
    return { success: true, data: currentUser };
  };

  const refreshMe = async () => {
    const me = await API.get('/auth/me');
    if (me.success && me.data) {
      currentUser = me.data;
      localStorage.setItem('masari_user', JSON.stringify(currentUser));
    }
    return me;
  };

  const logout = async () => {
    try {
      await API.post('/auth/logout', { refresh_token: API.getRefreshToken() });
    } catch (e) {
      /* ignore network errors on logout */
    }
    API.clearTokens();
    currentUser = null;
  };

  const hasPermission = (perm) => {
    if (!currentUser) return false;
    if (currentUser.roles && currentUser.roles.includes('super_admin')) return true;
    return Array.isArray(currentUser.permissions)
      ? currentUser.permissions.includes(perm)
      : false;
  };

  const hasAnyPermission = (...perms) => perms.some((p) => hasPermission(p));

  const getUser = () => currentUser;

  const isLoggedIn = () => Boolean(currentUser && API.getAccessToken());

  const forceLogout = (msg) => {
    API.clearTokens();
    currentUser = null;
    window.dispatchEvent(new CustomEvent('masari:logout', { detail: msg }));
  };

  const changePassword = async (current_password, new_password) => {
    return API.patch('/auth/password', { current_password, new_password });
  };

  return {
    login,
    refreshMe,
    logout,
    hasPermission,
    hasAnyPermission,
    getUser,
    isLoggedIn,
    forceLogout,
    changePassword,
    ADMIN_ROLES
  };
})();
