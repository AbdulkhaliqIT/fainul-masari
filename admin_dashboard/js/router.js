/**
 * router.js — التوجيه SPA
 */
const Router = (() => {
  const pages = {};
  let activePage = null;
  let cleanup;

  const register = (name, renderFn) => {
    pages[name] = renderFn;
  };

  const navigate = (pageName) => {
    const container = document.getElementById('page-content');
    if (!container) return;
    if (typeof cleanup === 'function') cleanup();
    cleanup = null;

    const link = document.querySelector(`#sidebar [data-page="${pageName}"]`);
    if (link && link.dataset.permission &&
        !link.dataset.permission.split(',').some(p => Auth.hasPermission(p.trim()))) {
      container.textContent = 'ليس لديك صلاحية لعرض هذا القسم';
      return;
    }

    // تحديث sidebar active state
    document.querySelectorAll('#sidebar [data-page]').forEach(el => {
      el.classList.toggle('active', el.dataset.page === pageName);
    });

    if (pages[pageName]) {
      activePage = pageName;
      container.innerHTML = '';
      cleanup = pages[pageName](container);
      // إعادة تهيئة أيقونات Lucide بعد تحديث المحتوى
      if (typeof lucide !== 'undefined') lucide.createIcons();
    } else {
      container.innerHTML = `
        <div class="flex flex-col items-center justify-center min-h-[400px] text-gray-400">
          <svg class="w-16 h-16 mb-4 opacity-50" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"/>
          </svg>
          <p class="text-lg">الصفحة غير متوفرة</p>
        </div>
      `;
    }

    window.location.hash = pageName;
  };

  // الاستماع لتغيير الهاش
  window.addEventListener('hashchange', () => {
    const page = window.location.hash.replace('#', '');
    if (page && pages[page] && page !== activePage) navigate(page);
  });

  return { register, navigate };
})();
