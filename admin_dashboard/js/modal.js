/**
 * modal.js — نظام النوافذ الحوارية
 */
const Modal = (() => {
  const getOverlay = () => document.getElementById('modal-overlay');

  const close = () => {
    const overlay = getOverlay();
    if (overlay) {
      overlay.classList.add('hidden');
      overlay.innerHTML = '';
    }
  };

  const open = ({ title, body, confirmText, cancelText, onConfirm, danger = false }) => {
    const overlay = getOverlay();
    if (!overlay) return;

    overlay.innerHTML = `
      <div class="modal-card" onclick="event.stopPropagation()">
        <h3 class="modal-title">${title || ''}</h3>
        <div class="modal-body">${body || ''}</div>
        <div class="modal-actions">
          ${confirmText ? `<button class="modal-confirm-btn ${danger ? 'btn-danger' : 'btn-primary'}">${confirmText}</button>` : ''}
          <button class="modal-cancel-btn btn-secondary">${cancelText || 'إلغاء'}</button>
        </div>
      </div>
    `;

    overlay.classList.remove('hidden');

    // أحداث
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close();
    });

    const cancelBtn = overlay.querySelector('.modal-cancel-btn');
    if (cancelBtn) cancelBtn.addEventListener('click', close);

    const confirmBtn = overlay.querySelector('.modal-confirm-btn');
    if (confirmBtn && onConfirm) {
      confirmBtn.addEventListener('click', () => {
        onConfirm();
        close();
      });
    }
  };

  const confirm = ({ title, message, onConfirm, danger = false }) => {
    open({
      title: title || 'تأكيد',
      body: `<p>${message || 'هل أنت متأكد؟'}</p>`,
      confirmText: 'تأكيد',
      cancelText: 'إلغاء',
      onConfirm,
      danger
    });
  };

  const form = ({ title, fields = [], onSubmit, submitText = 'حفظ' }) => {
    const overlay = getOverlay();
    if (!overlay) return;

    const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
    let fieldsHTML = fields.map(f => {
      const id = `modal-field-${f.name}`;
      let inputHTML = '';

      if (f.type === 'select' && f.options) {
        const opts = f.options.map(o => {
          const val = typeof o === 'object' ? o.value : o;
          const label = typeof o === 'object' ? o.label : o;
          const selected = f.value === val ? 'selected' : '';
          return `<option value="${val}" ${selected}>${label}</option>`;
        }).join('');
        inputHTML = `<select id="${id}" name="${f.name}" class="modal-field-input" ${f.required ? 'required' : ''}><option value="">-- اختر --</option>${opts}</select>`;
      } else if (f.type === 'textarea') {
        inputHTML = `<textarea id="${id}" name="${f.name}" class="modal-field-input" rows="3" placeholder="${escapeHtml(f.placeholder)}" ${f.required ? 'required' : ''}>${escapeHtml(f.value)}</textarea>`;
      } else {
        inputHTML = `<input id="${id}" name="${f.name}" type="${f.type || 'text'}" class="modal-field-input" placeholder="${escapeHtml(f.placeholder)}" value="${escapeHtml(f.value)}" ${f.required ? 'required' : ''}>`;
      }

      return `
        <div class="mb-4">
          <label for="${id}" class="modal-field-label">${f.label || f.name}</label>
          ${inputHTML}
        </div>
      `;
    }).join('');

    overlay.innerHTML = `
      <div class="modal-card" onclick="event.stopPropagation()">
        <h3 class="modal-title">${title || ''}</h3>
        <form id="modal-form" class="modal-body" style="color:inherit;">
          ${fieldsHTML}
          <div class="modal-actions mt-4">
            <button type="submit" class="btn-primary">${submitText}</button>
            <button type="button" class="modal-cancel-btn btn-secondary">إلغاء</button>
          </div>
        </form>
      </div>
    `;

    overlay.classList.remove('hidden');

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close();
    });

    const cancelBtn = overlay.querySelector('.modal-cancel-btn');
    if (cancelBtn) cancelBtn.addEventListener('click', close);

    const formEl = overlay.querySelector('#modal-form');
    if (formEl && onSubmit) {
      formEl.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submit = formEl.querySelector('button[type="submit"]');
        if (submit.disabled) return;
        submit.disabled = true;
        const formData = new FormData(formEl);
        const data = {};
        formData.forEach((v, k) => { data[k] = v; });
        try {
          const result = await onSubmit(data);
          if (result !== false) close();
        } catch (error) {
          if (typeof Toast !== 'undefined') Toast.error('تعذر إكمال العملية؛ تحقّق من حالتها قبل إعادة المحاولة');
        } finally {
          submit.disabled = false;
        }
      });
    }
  };

  return { open, close, confirm, form };
})();
