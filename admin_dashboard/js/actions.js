/**
 * ترحيل توافق لأزرار الصفحات القديمة التي تحمل onclick نصياً. Helmet يحظر
 * script-src-attr؛ لا نستخدم eval ولا نرخّص CSP. لا تُستدعى إلا أسماء محددة
 * وقيم literal (أرقام/نصوص/JSON) بعد تحليلها، وليس تعبيرات JavaScript.
 */
(() => {
  const allowed = new Set([
    'viewDriverDetailsModal', 'updateDriverApproval', 'rejectDriverModal', 'loadDriversTable',
    'reviewDocumentModal', 'viewRideDetails', 'forceCancelRideModal', 'loadRidesTable',
    'updateSosStatusModal', 'resolveComplaintModal', 'openAddPricingRuleModal',
    'openAddCategoryModal', 'openEditPricingRuleModal', 'deactivatePricingRule',
    'openEditCategoryModal', 'openEditLocationModal', 'openAddRewardModal',
    'openEditRewardModal', 'toggleRewardActive', 'saveSystemSetting',
    'openAuditDiffModal', 'loadAuditLogsTable', 'openCreateUserModal',
    'openManageRolesModal', 'toggleUserStatus', 'loadUsersTable'
  ]);

  const parseArgs = source => {
    if (!source.trim()) return [];
    const chunks = [];
    let quote = null, escaped = false, depth = 0, start = 0;
    for (let i = 0; i < source.length; i++) {
      const ch = source[i];
      if (quote) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === quote) quote = null;
      } else if (ch === "'" || ch === '"') quote = ch;
      else if (ch === '{' || ch === '[') depth++;
      else if (ch === '}' || ch === ']') depth--;
      else if (ch === ',' && depth === 0) { chunks.push(source.slice(start, i).trim()); start = i + 1; }
      if (depth < 0) throw new Error('صيغة غير صالحة');
    }
    if (quote || depth !== 0) throw new Error('صيغة غير مكتملة');
    chunks.push(source.slice(start).trim());
    return chunks.map(chunk => {
      if (/^'(?:[^'\\]|\\.)*'$/.test(chunk)) {
        return chunk.slice(1, -1).replace(/\\(['\\])/g, '$1');
      }
      return JSON.parse(chunk);
    });
  };

  document.addEventListener('click', event => {
    const element = event.target.closest('[onclick]');
    if (!element || element.disabled) return;
    const call = element.getAttribute('onclick') || '';
    if (call === 'event.stopPropagation()') return;
    event.preventDefault();
    event.stopImmediatePropagation(); // لا تنفّذ نسخة inline المحظورة من المتصفح
    if (call === "this.closest('.toast-item').remove()") {
      element.closest('.toast-item')?.remove();
      return;
    }
    if (call === "document.getElementById('sos-alert-banner').classList.add('hidden')") {
      document.getElementById('sos-alert-banner')?.classList.add('hidden');
      return;
    }
    const routerCall = /^Router\.navigate\('(dashboard|drivers|rides|reports|pricing|safety|users|system|operations)'\)$/.exec(call);
    if (routerCall) { Router.navigate(routerCall[1]); return; }
    const match = /^([a-zA-Z][a-zA-Z\d]*)\((.*)\)$/.exec(call);
    if (!match || !allowed.has(match[1]) || typeof window[match[1]] !== 'function') {
      console.warn('زر غير مدعوم (لم تُنفّذ تعليمة مضمّنة):', call.slice(0, 60));
      return;
    }
    try {
      const args = parseArgs(match[2]);
      window[match[1]](...args);
    } catch (error) {
      console.error('تعذر قراءة بيانات الزر:', error);
      if (typeof Toast !== 'undefined') Toast.error('تعذر فتح الإجراء؛ حدّث الصفحة وحاول مجدداً');
    }
  }, true);
})();
