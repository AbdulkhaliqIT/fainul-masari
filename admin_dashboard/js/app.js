/**
 * app.js — نقطة الانطلاق الرئيسية وإدارة الاتصال اللحظي عبر Socket.IO
 */
const App = (() => {
  let socket = null;
  let lastDataAt = null;
  let httpReachable = true;

  const updateConnectionBanner = () => {
    const banner = document.getElementById('connection-banner');
    if (!banner) return;
    const offline = !navigator.onLine || !httpReachable;
    banner.classList.toggle('hidden', !offline);
    if (offline) banner.textContent = `الاتصال بالخادم غير متاح — المعروض آخر بيانات معروفة${lastDataAt ? ` (${new Date(lastDataAt).toLocaleString('ar-YE')})` : ''}. لا تُعد إرسال إجراء إداري قبل التحقق من حالته.`;
  };

  const updateSocketBadge = () => {
    const badge = document.getElementById('socket-status-badge');
    if (!badge) return;
    badge.textContent = !navigator.onLine || !httpReachable
      ? 'لا اتصال بالخادم — آخر بيانات معروفة'
      : socket?.connected ? 'المتابعة اللحظية متصلة' : 'الاتصال اللحظي متوقف — يمكن الاستعلام عبر HTTP';
  };

  const init = async () => {
    window.addEventListener('masari:http-ok', () => { httpReachable = true; lastDataAt = new Date().toISOString(); updateConnectionBanner(); updateSocketBadge(); });
    window.addEventListener('masari:network-error', () => { httpReachable = false; updateConnectionBanner(); updateSocketBadge(); });
    window.addEventListener('online', async () => {
      httpReachable = true;
      updateConnectionBanner(); updateSocketBadge();
      if (!document.getElementById('app-shell').classList.contains('hidden')) {
        window.dispatchEvent(new Event('masari:reconnected'));
      } else if (API.getAccessToken()) {
        const me = await Auth.refreshMe();
        if (me.success) showApp();
      }
    });
    window.addEventListener('offline', () => { updateConnectionBanner(); updateSocketBadge(); });
    if (localStorage.getItem('masari_dark_mode') === 'true') {
      document.documentElement.classList.add('dark');
    }

    const loginForm = document.getElementById('login-form');
    if (loginForm) loginForm.addEventListener('submit', handleLogin);

    const sidebarLogout = document.getElementById('sidebar-logout-btn');
    if (sidebarLogout) sidebarLogout.addEventListener('click', handleLogout);

    const headerLogout = document.getElementById('header-logout-btn');
    if (headerLogout) headerLogout.addEventListener('click', handleLogout);

    const changePwdBtn = document.getElementById('change-password-btn');
    if (changePwdBtn) changePwdBtn.addEventListener('click', openChangePasswordModal);

    const darkToggle = document.getElementById('dark-mode-toggle');
    if (darkToggle) darkToggle.addEventListener('click', toggleDarkMode);

    const togglePwd = document.getElementById('toggle-password');
    if (togglePwd) {
      togglePwd.addEventListener('click', () => {
        const pwd = document.getElementById('password');
        pwd.type = pwd.type === 'password' ? 'text' : 'password';
      });
    }

    const mobileBtn = document.getElementById('mobile-menu-btn');
    if (mobileBtn) {
      mobileBtn.addEventListener('click', () => {
        const sidebar = document.getElementById('sidebar');
        sidebar.classList.toggle('sidebar-open');
      });
    }

    document.querySelectorAll('#sidebar [data-page]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        Router.navigate(el.dataset.page);
        const sidebar = document.getElementById('sidebar');
        if (sidebar) sidebar.classList.remove('sidebar-open');
      });
    });

    if (Auth.isLoggedIn()) {
      const me = await Auth.refreshMe();
      if (me.success) {
        showApp();
      } else {
        showLogin(me.error?.message);
      }
    } else {
      showLogin();
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    const identifier = document.getElementById('login_identifier').value.trim();
    const password = document.getElementById('password').value;
    const errorEl = document.getElementById('login-error');
    const btn = document.getElementById('login-btn');
    const btnText = document.getElementById('login-btn-text');
    const spinner = document.getElementById('login-spinner');

    errorEl.classList.add('hidden');
    errorEl.textContent = '';

    btn.disabled = true;
    btnText.textContent = 'جارٍ تسجيل الدخول...';
    spinner.classList.remove('hidden');

    const res = await Auth.login(identifier, password);

    btn.disabled = false;
    btnText.textContent = 'تسجيل الدخول';
    spinner.classList.add('hidden');

    if (res.success) {
      Toast.success(`مرحباً بك في لوحة تحكم مساري — ${res.data?.full_name || ''}`);
      showApp();
    } else {
      const msg = res.error?.message || res.message || 'فشل تسجيل الدخول';
      errorEl.textContent = msg;
      errorEl.classList.remove('hidden');
    }
  };

  const openChangePasswordModal = () => {
    Modal.form({
      title: 'تغيير كلمة المرور للحساب الإداري',
      submitText: 'تحديث كلمة المرور',
      fields: [
        {
          name: 'current_password',
          label: 'كلمة المرور الحالية',
          type: 'password',
          required: true,
          placeholder: '••••••••'
        },
        {
          name: 'new_password',
          label: 'كلمة المرور الجديدة (8 أحرف على الأقل)',
          type: 'password',
          required: true,
          placeholder: '••••••••'
        }
      ],
      onSubmit: async (data) => {
        const res = await Auth.changePassword(data.current_password, data.new_password);
        if (res.success) {
          Toast.success('تم تغيير كلمة المرور وإبطال الجلسات السابقة؛ يرجى تسجيل الدخول بالكلمة الجديدة');
          if (socket) {
            socket.disconnect();
            socket = null;
          }
          API.clearTokens();
          showLogin('تم تحديث كلمة المرور بنجاح، يرجى تسجيل الدخول بالكلمة الجديدة');
        } else {
          Toast.error(res.error?.message || 'فشل تغيير كلمة المرور');
        }
      }
    });
  };

  const handleLogout = async () => {
    Modal.confirm({
      title: 'تسجيل الخروج الآمن',
      message: 'هل أنت متأكد من تسجيل الخروج وإغلاق الجلسة الإدارية؟',
      danger: true,
      confirmText: 'تسجيل الخروج',
      onConfirm: async () => {
        await Auth.logout();
        if (socket) {
          socket.disconnect();
          socket = null;
        }
        Toast.info('تم تسجيل الخروج بنجاح');
        showLogin();
      }
    });
  };

  const showLogin = (msg) => {
    document.getElementById('login-screen').classList.remove('hidden');
    document.getElementById('app-shell').classList.add('hidden');
    const errorEl = document.getElementById('login-error');
    if (msg) {
      errorEl.textContent = msg;
      errorEl.classList.remove('hidden');
    } else {
      errorEl.classList.add('hidden');
      errorEl.textContent = '';
    }
    const form = document.getElementById('login-form');
    if (form) form.reset();
  };

  const showApp = () => {
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('app-shell').classList.remove('hidden');

    const user = Auth.getUser();
    const nameEl = document.getElementById('user-name');
    if (nameEl) nameEl.textContent = user?.full_name || user?.name || '';

    const roleEl = document.getElementById('user-role');
    if (roleEl) {
      const roleLabels = {
        super_admin: 'مدير عام النظام (Super Admin)',
        users_manager: 'مدير المستخدمين (Users Manager)',
        drivers_manager: 'مدير السائقين والأسطول (Drivers Manager)',
        rides_manager: 'مدير الرحلات والعمليات (Rides Manager)',
        reports_viewer: 'مستعرض التقارير والمؤشرات (Reports Viewer)'
      };
      const role = user?.roles?.[0];
      roleEl.textContent = `${roleLabels[role] || 'مشرف'} — (${user?.permissions?.length || 0} صلاحية)`;
    }

    setupSidebarPermissions();
    initSocket();

    if (typeof lucide !== 'undefined') lucide.createIcons();

    const requested = window.location.hash?.replace('#', '') || 'dashboard';
    const requestedLink = document.querySelector(`#sidebar [data-page="${requested}"]`);
    const targetPage = requestedLink && requestedLink.style.display !== 'none'
      ? requested : (document.querySelector('#sidebar [data-page]:not([style*="display: none"])')?.dataset.page || requested);
    Router.navigate(targetPage);
    updateConnectionBanner();
    updateSocketBadge();
  };

  const setupSidebarPermissions = () => {
    document.querySelectorAll('#sidebar [data-permission]').forEach((el) => {
      const perms = el.dataset.permission.split(',');
      const visible = perms.some((p) => Auth.hasPermission(p.trim()));
      el.style.display = visible ? '' : 'none';
    });
  };

  const toggleDarkMode = () => {
    document.documentElement.classList.toggle('dark');
    const isDark = document.documentElement.classList.contains('dark');
    localStorage.setItem('masari_dark_mode', isDark);
  };

  const initSocket = () => {
    if (socket) socket.disconnect();

    if (typeof io === 'undefined') {
      console.warn('Socket.IO client not loaded');
      return;
    }

    socket = io({
      auth: { token: API.getAccessToken() }
    });

    socket.on('connect', () => {
      updateSocketBadge();
      window.dispatchEvent(new Event('masari:reconnected'));
    });

    socket.on('disconnect', () => {
      updateSocketBadge();
    });
    socket.on('connect_error', updateSocketBadge);

    // تنبيه نداء الاستغاثة الطارئ SOS
    socket.on('sos:alert:new', (data) => {
      const banner = document.getElementById('sos-alert-banner');
      if (banner) {
        banner.classList.remove('hidden');
        const msgEl = banner.querySelector('.sos-message');
        if (msgEl) {
          msgEl.textContent = `🚨 نداء استغاثة طارئ #${data.sos_id || data.alert_id || ''} — رحلة #${data.ride_id || ''} (${data.triggered_by_name || data.passenger_name || 'مستخدم'}) | إحداثيات: (${data.latitude}, ${data.longitude})`;
        }
      }
      Toast.error('🚨 نداء استغاثة SOS طارئ جديد في محافظة إب!');
      window.dispatchEvent(new CustomEvent('masari:sos:alert', { detail: data }));
    });

    socket.on('notification:new', (data) => {
      Toast.info(`🔔 ${data.title || 'إشعار جديد'}: ${data.message || ''}`);
    });

    socket.on('ride:location:update', (data) => {
      window.dispatchEvent(new CustomEvent('masari:location:update', { detail: data }));
    });
    socket.on('driver:location:update', (data) => {
      window.dispatchEvent(new CustomEvent('masari:location:update', { detail: data }));
    });
    socket.on('driver:availability:update', (data) => {
      window.dispatchEvent(new CustomEvent('masari:availability:update', { detail: data }));
    });
  };

  const getSocket = () => socket;

  return { init, showLogin, showApp, getSocket, openChangePasswordModal };
})();

document.addEventListener('DOMContentLoaded', App.init);
