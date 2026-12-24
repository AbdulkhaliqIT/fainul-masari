import React, {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';

export const can = permission => Auth.hasPermission(permission);
export const options = values => Object.entries(values).map(([value, label]) => ({value, label}));
export const statuses = {accepted:'مقبولة', arriving:'في الطريق', in_progress:'جارية', completed:'مكتملة', cancelled:'ملغاة'};
export const date = value => value ? new Date(value).toLocaleString('ar-YE') : '—';
export const money = value => value == null ? '—' : `${Number(value).toLocaleString('ar-YE')} ريال`;
export const queryString = values => new URLSearchParams(Object.entries(values).filter(([,v]) => v !== '' && v != null)).toString();
export const field = (name, label, extra = {}) => ({name, label, required:true, ...extra});
export const number = (name, label, extra = {}) => field(name, label, {type:'number', min:0, step:'any', ...extra});
export const select = (name, label, values, extra = {}) => field(name, label, {type:'select', options:options(values), ...extra});
export const note = (name = 'reason', label = 'سبب القرار', minLength = 2) => field(name, label, {type:'textarea', minLength});

export async function request(method, path, body) {
  const response = await API[method](path, body);
  if (!response.success) {
    const error = new Error(response.error?.message || 'تعذر تنفيذ الطلب');
    error.code = response.error?.code;
    error.status = response.status;
    throw error;
  }
  return response;
}

// Ignore responses from an old query or unmounted screen; retain last known rows on outage.
export function useResource(path) {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState({data:null, meta:{}, loading:!!path, error:''});
  const reload = useCallback(() => setVersion(v => v + 1), []);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    setState(s => ({...s, loading:true, error:''}));
    request('get', path).then(r => {
      if (alive) setState({data:r.data, meta:r.meta?.pagination || r.meta || {}, loading:false, error:'', receivedAt:new Date().toISOString()});
    }).catch(e => alive && setState(s => ({...s, loading:false, error:e.message})));
    return () => { alive = false; };
  }, [path, version]);
  useEffect(() => {
    window.addEventListener('masari:reconnected', reload);
    return () => window.removeEventListener('masari:reconnected', reload);
  }, [reload]);
  useEffect(() => {
    if (!/^\/admin\/(drivers|documents|vehicles)(?:[/?]|$)/.test(path || '')) return;
    const driverId = path.match(/^\/admin\/drivers\/(\d+)$/)?.[1];
    const refresh = event => {
      const owner = event.detail?.driver_id ?? event.detail?.user_id;
      if (!driverId || String(owner) === driverId) reload();
    };
    const events = ['masari:onboarding'];
    if (path.startsWith('/admin/drivers')) {
      events.push('masari:availability:update', 'masari:ride:update');
    }
    events.forEach(name => window.addEventListener(name, refresh));
    return () => events.forEach(name => window.removeEventListener(name, refresh));
  }, [path, reload]);
  return {...state, reload};
}

export function useList(path, initial = {}) {
  const [query, setQuery] = useState({page:1, limit:15, ...initial});
  const resource = useResource(`${path}?${queryString(query)}`);
  return {...resource, rows:Array.isArray(resource.data) ? resource.data : [], query, setQuery};
}

export function useLiveReload(reload, ...events) {
  useEffect(() => {
    for (const event of events) window.addEventListener(event, reload);
    return () => {
      for (const event of events) window.removeEventListener(event, reload);
    };
  }, [reload, ...events]);
}

export function Button({children, className = '', primary = false, ...props}) {
  return <button type="button" className={`px-3 py-2 rounded-xl text-sm font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed ${primary ? 'bg-masari-blue text-white hover:bg-blue-800' : 'bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600'} ${className}`} {...props}>{children}</button>;
}
export function Card({children, className = '', ...props}) {
  return <section className={`bg-white dark:bg-masari-gray rounded-2xl p-5 shadow-sm border border-gray-100 dark:border-gray-700 ${className}`} {...props}>{children}</section>;
}
export function Title({children}) { return <h1 className="text-2xl font-bold text-masari-blue dark:text-masari-sky mb-5">{children}</h1>; }
export function Private({children}) { return <span data-private="true">{children || '—'}</span>; }
export function Badge({value}) { return <span className="inline-block px-2 py-1 rounded-lg text-xs bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200">{statuses[value] || value || '—'}{statuses[value] ? ` (${value})` : ''}</span>; }
export function Status({resource}) {
  return <p role={resource.error ? 'alert' : 'status'} className={`text-sm my-3 ${resource.error ? 'text-red-600' : 'text-gray-500 dark:text-gray-400'}`}>
    {resource.error ? `${resource.error}${resource.data ? ' — المعروض آخر بيانات معروفة؛ حدّث للتحقق' : ''}` : resource.loading ? 'جارٍ التحميل…' : ''}
  </p>;
}
export function Table({id, columns, rows = [], rowKey, empty = 'لا توجد سجلات مطابقة'}) {
  return <div className="overflow-x-auto"><table className="w-full text-right text-sm table-striped"><thead><tr>{columns.map(([label], i) => <th key={i}>{label}</th>)}</tr></thead>
    <tbody id={id}>{rows.map((r, i) => <tr key={r[rowKey] ?? i} data-row-id={r[rowKey]}>{columns.map(([,render], j) => <td key={j}>{typeof render === 'function' ? render(r) : r[render] ?? '—'}</td>)}</tr>)}
      {!rows.length && <tr><td colSpan={columns.length} className="text-center text-gray-500">{empty}</td></tr>}</tbody></table></div>;
}
export function Pagination({list}) {
  const pages = Math.max(1, Number(list.meta.total_pages || 1));
  return <div className="flex gap-3 items-center justify-between mt-4 text-sm"><span>صفحة {list.query.page} من {pages} — {list.meta.total ?? list.rows.length} سجل</span><div className="flex gap-2">
    <Button disabled={list.loading || list.query.page <= 1} onClick={() => list.setQuery(q => ({...q, page:q.page-1}))}>السابق</Button>
    <Button disabled={list.loading || list.query.page >= pages} onClick={() => list.setQuery(q => ({...q, page:q.page+1}))}>التالي</Button>
  </div></div>;
}
export function Fields({fields, prefix = '', values, onChange}) {
  return fields.map(f => {
    const props = {id:prefix + f.name, name:f.name, required:f.required, disabled:f.disabled,
      className:'modal-field-input w-full', min:f.min, max:f.max, step:f.step, minLength:f.minLength,
      maxLength:f.maxLength, placeholder:f.placeholder};
    const binding = values ? {value:values[f.name] ?? '', onChange:e => onChange({...values, [f.name]:e.target.value})} : {defaultValue:f.value ?? (f.type === 'select' ? f.options?.[0]?.value : '')};
    return <label key={f.name} className="block text-sm space-y-1"><span>{f.label}</span>
      {f.type === 'select' ? <select {...props} {...binding}>{f.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        : f.type === 'textarea' ? <textarea rows={3} {...props} {...binding}/>
          : <input type={f.type || 'text'} {...props} {...binding}/>}
    </label>;
  });
}
function readForm(form, fields) {
  const values = Object.fromEntries(new FormData(form));
  fields.forEach(f => {
    if ((f.type === 'number' || f.numeric) && values[f.name] !== '') values[f.name] = Number(values[f.name]);
    else if (typeof values[f.name] === 'string' && f.type !== 'password') values[f.name] = values[f.name].trim();
  });
  return values;
}
export function Form({id, fields = [], onSubmit, submitText = 'حفظ', children, prefix = '', className = 'grid gap-4 md:grid-cols-2', onSuccess}) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const locked = useRef(false);
  return <form id={id} className={className} onSubmit={async e => {
    e.preventDefault();
    if (locked.current) return;
    locked.current = true;
    const form = e.currentTarget;
    setBusy(true); setError('');
    try { await onSubmit(readForm(form, fields), form); onSuccess?.(); }
    catch (err) { setError(err.code === 'NETWORK_ERROR' ? 'لم يصل تأكيد الحفظ؛ حدّث السجل وتحقق من الحالة قبل إعادة الإجراء.' : err.message); }
    finally { locked.current = false; setBusy(false); }
  }}>
    <Fields fields={fields} prefix={prefix}/>{children}
    {error && <p className="text-red-600 md:col-span-2" role="alert">{error}</p>}
    <div className="md:col-span-2"><Button type="submit" primary disabled={busy}>{busy ? 'جارٍ الحفظ…' : submitText}</Button></div>
  </form>;
}
export function Filters({fields, list, id}) {
  return <Form id={id} fields={fields.map(f => ({...f, required:false}))} submitText="تطبيق التصفية" onSubmit={values => list.setQuery(q => ({...q, ...values, page:1}))}>
    <Button onClick={list.reload}>تحديث</Button>
  </Form>;
}
export function Tabs({tabs}) {
  const allowed = tabs.filter(t => !t.permission || can(t.permission));
  const [active, setActive] = useState(allowed[0]?.id);
  const current = allowed.find(t => t.id === active) || allowed[0];
  return <><div role="tablist" className="flex flex-wrap gap-2 mb-5">{allowed.map(t => <Button role="tab" aria-selected={current?.id === t.id} id={`tab-${t.id}-btn`} key={t.id} primary={current?.id === t.id} onClick={() => setActive(t.id)}>{t.label}</Button>)}</div>
    <div role="tabpanel" key={current?.id}>{current?.content || 'ليس لديك صلاحية لهذا القسم'}</div></>;
}

const UIContext = createContext(null);
export const useUI = () => useContext(UIContext);
export function UIProvider({children}) {
  const [dialog, setDialog] = useState(null), [toast, setToast] = useState('');
  const notify = useCallback(message => setToast(message), []);
  const open = useCallback(config => setDialog({...config, key:Date.now()}), []);
  const close = useCallback(() => setDialog(null), []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 6000); return () => clearTimeout(t); }, [toast]);
  return <UIContext.Provider value={{open, close, notify}}>
    {children}
      <div id="toast-container" role="status" className="pointer-events-none fixed top-4 left-4 z-[100] max-w-sm">{toast && <div className="toast-item toast-success">{toast}</div>}</div>
    <div id="modal-overlay" className={`${dialog ? 'flex' : 'hidden'} fixed inset-0 z-[90] bg-black/50 backdrop-blur-sm items-center justify-center p-4`}>
      {dialog && <Dialog key={dialog.key} dialog={dialog} close={close}/>}
    </div>
  </UIContext.Provider>;
}
function Dialog({dialog, close}) {
  const ref = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    ref.current?.querySelector('input,select,textarea,button')?.focus();
    const key = e => {
      if (e.key === 'Escape') close();
      if (e.key !== 'Tab') return;
      const nodes = [...ref.current.querySelectorAll('input,select,textarea,button,a[href]')].filter(n => !n.disabled);
      if (e.shiftKey && document.activeElement === nodes[0]) { e.preventDefault(); nodes.at(-1)?.focus(); }
      else if (!e.shiftKey && document.activeElement === nodes.at(-1)) { e.preventDefault(); nodes[0]?.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); previous?.focus(); };
  }, [close]);
  return <section ref={ref} role="dialog" aria-modal="true" aria-labelledby="dialog-title" className="bg-white dark:bg-masari-gray rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] overflow-y-auto p-6">
    <header className="flex justify-between items-center gap-3 mb-5"><h2 id="dialog-title" className="modal-title text-lg font-bold">{dialog.title}</h2><Button className="modal-cancel-btn" onClick={close}>إغلاق</Button></header>
    {dialog.body}
    {dialog.onSubmit && <Form id="modal-form" prefix="modal-field-" fields={dialog.fields} onSubmit={dialog.onSubmit} submitText={dialog.submitText || 'حفظ وتوثيق'} onSuccess={close}/>}
  </section>;
}
export function useAction() {
  const ui = useUI();
  return ({title, fields = [], method = 'patch', path, body, refresh, message, content}) => ui.open({
    title, fields, body:content,
    onSubmit:async values => {
      await request(method, path, typeof body === 'function' ? body(values) : {...values, ...body});
      refresh?.(); ui.notify(message || 'تم الحفظ وتوثيق الإجراء');
    }
  });
}
export function Json({value}) { return <pre dir="ltr" className="bg-slate-900 text-sky-200 text-xs rounded-xl p-3 overflow-auto max-h-72 whitespace-pre-wrap">{JSON.stringify(value, null, 2)}</pre>; }
