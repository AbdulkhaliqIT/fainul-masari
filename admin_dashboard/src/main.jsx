import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Button, Form, Private, UIProvider, can, date, field, useUI} from './shared';
import {ConnectionProvider, useConnection} from './connection';
import Dashboard from './dashboard';
import {Drivers, Users} from './people';
import Rides from './rides';
import Pricing from './pricing';
import Safety from './safety';
import Reports from './reports';
import Operations from './operations';
import System from './system';

const pages = [
  ['dashboard','لوحة القيادة','◈',['reports.view','rides.track'],Dashboard],
  ['drivers','السائقون والأسطول','▣',['drivers.view','vehicles.manage','documents.review'],Drivers],
  ['rides','الرحلات والعمليات','↝',['rides.view'],Rides],
  ['reports','التقارير والتقييمات','▤',['reports.view'],Reports],
  ['operations','الخطوط والمخالفات','⚑',['bus_routes.manage','violations.manage'],Operations],
  ['pricing','التسعير والمعالم','⌗',['pricing.manage'],Pricing],
  ['safety','السلامة والطوارئ','⚠',['sos.manage','complaints.manage','lost_items.manage'],Safety],
  ['users','المستخدمون والأدوار','♙',['users.view','roles.manage'],Users],
  ['system','النظام والتدقيق','⚙',['settings.manage','loyalty.manage','notifications.send','audit_logs.view'],System]
];
function Login({onLogin, message}) {
  const [busy,setBusy] = useState(false), [error,setError] = useState(message || ''), [visible,setVisible] = useState(false);
  return <div id="login-screen" className="min-h-screen flex items-center justify-center bg-gradient-to-br from-masari-blue via-masari-dark to-masari-darker">
    <section className="bg-white dark:bg-masari-gray rounded-2xl shadow-2xl p-8 w-full max-w-md mx-4"><div className="text-center mb-8"><div className="w-20 h-20 mx-auto bg-masari-blue text-white text-4xl rounded-2xl flex items-center justify-center mb-4">◈</div><h1 className="text-2xl font-bold text-masari-blue dark:text-masari-sky">لوحة تحكم مساري</h1><p className="text-gray-500 mt-2">سجّل دخولك للوصول للوحة الإدارية</p></div>
      <form id="login-form" className="space-y-5" onSubmit={async e => {
        e.preventDefault(); if (busy) return; const f = new FormData(e.currentTarget); setBusy(true); setError('');
        try {const r = await Auth.login(f.get('identifier').trim(),f.get('password')); if (r.success) onLogin(r.data); else setError(r.error?.message || 'فشل الدخول');}
        finally {setBusy(false);}
      }}>
        {error && <p id="login-error" role="alert" className="text-red-600">{error}</p>}
        <label className="block">البريد الإلكتروني أو رقم الهاتف<input id="login_identifier" name="identifier" autoComplete="username" required className="modal-field-input w-full"/></label>
        <label className="block">كلمة المرور<input id="password" name="password" type={visible ? 'text' : 'password'} autoComplete="current-password" required className="modal-field-input w-full"/></label>
        <Button id="toggle-password" onClick={() => setVisible(v => !v)}>{visible ? 'إخفاء' : 'إظهار'} كلمة المرور</Button>
        <Button primary id="login-btn" type="submit" disabled={busy} className="w-full">{busy ? 'جارٍ تسجيل الدخول…' : 'تسجيل الدخول'}</Button>
      </form>
    </section>
  </div>;
}
function Shell({user, onLogout}) {
  const allowed = pages.filter(([, , , permissions]) => permissions.some(can));
  const [route,setRoute] = useState(location.hash.slice(1) || allowed[0]?.[0]);
  const [page,query] = (route || '').split('?',2);
  const ride = new URLSearchParams(query).get('ride');
  const mapRideId = page === 'dashboard' && /^[1-9]\d*$/.test(ride || '') ? ride : null;
  const [mobile,setMobile] = useState(false), [sos,setSos] = useState(null);
  const ui = useUI(), connection = useConnection();
  useEffect(() => {
    const hash = () => {setRoute(location.hash.slice(1) || allowed[0]?.[0]); setMobile(false);};
    const alert = e => setSos(e.detail);
    window.addEventListener('hashchange',hash); window.addEventListener('masari:sos:alert',alert);
    return () => {window.removeEventListener('hashchange',hash); window.removeEventListener('masari:sos:alert',alert);};
  },[allowed[0]?.[0]]);
  const current = allowed.find(p => p[0] === page), Component = current?.[4];
  const logout = () => ui.open({title:'تسجيل الخروج',onSubmit:async () => {await Auth.logout(); onLogout();},submitText:'تسجيل الخروج'});
  const password = () => ui.open({title:'تغيير كلمة المرور',fields:[field('current_password','الحالية',{type:'password'}),field('new_password','الجديدة',{type:'password',minLength:8})],onSubmit:async v => {
    const r = await Auth.changePassword(v.current_password,v.new_password); if (!r.success) throw new Error(r.error?.message);
    API.clearTokens(); onLogout('تم تغيير كلمة المرور؛ سجّل الدخول بالكلمة الجديدة');
  }});
  return <div id="app-shell" className="min-h-screen flex">
    {sos && <div id="sos-alert-banner" role="alert" className="fixed top-0 inset-x-0 z-50 bg-red-600 text-white p-4 flex justify-between"><strong>نداء SOS #{sos.sos_id || sos.alert_id} — رحلة #{sos.ride_id} — إحداثيات المرسل ({sos.latitude}, {sos.longitude})</strong><Button onClick={() => setSos(null)}>إغلاق</Button></div>}
    <aside id="sidebar" className={`w-64 bg-masari-dark text-white flex flex-col min-h-screen fixed right-0 top-0 z-40 shadow-xl ${mobile ? 'sidebar-open' : ''}`}>
      <div className="p-5 border-b border-masari-gray flex gap-3 items-center"><div className="bg-masari-sky text-masari-dark rounded-xl p-3">◈</div><div><h2 className="font-bold text-lg">مساري</h2><p className="text-xs text-gray-400">لوحة التحكم</p></div></div>
      <nav className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">{allowed.map(([id,label,icon]) => <a href={`#${id}`} data-page={id} key={id} className={`sidebar-item flex items-center gap-3 px-4 py-3 rounded-xl text-gray-300 hover:bg-masari-gray ${page === id ? 'active' : ''}`} onClick={() => setMobile(false)}><span aria-hidden="true">{icon}</span><span>{label}</span></a>)}</nav>
      <div className="p-3 border-t border-masari-gray"><Button id="sidebar-logout-btn" onClick={logout} className="w-full text-red-500">تسجيل الخروج</Button></div>
    </aside>
    <div className="flex-1 mr-64 flex flex-col min-w-0"><header id="header" className="bg-white dark:bg-masari-gray shadow-sm px-6 py-3 flex items-center justify-between sticky top-0 z-30 gap-3">
      <Button id="mobile-menu-btn" className="lg:hidden" onClick={() => setMobile(v => !v)}>☰</Button>
      <div><p id="user-name" className="font-semibold text-sm"><Private>{user.full_name}</Private></p><p className="text-xs text-gray-500">{user.roles?.join('، ')}</p></div>
      <div className="flex gap-2"><Button id="change-password-btn" onClick={password}>كلمة المرور</Button><Button id="dark-mode-toggle" onClick={() => {document.documentElement.classList.toggle('dark');localStorage.setItem('masari_dark_mode',String(document.documentElement.classList.contains('dark')));}}>◐</Button><Button id="header-logout-btn" onClick={logout}>خروج</Button></div>
    </header>
      {(!connection.http || !connection.online) && <div id="connection-banner" role="status" className="px-6 py-3 bg-amber-100 text-amber-900">الاتصال بالخادم غير متاح — المعروض آخر بيانات معروفة {date(connection.lastData)}. تحقق من السجل بعد عودة الاتصال قبل إعادة أي إجراء.</div>}
      <main id="main-content" className="flex-1 p-6"><div id="page-content" data-react-page={page}>{Component ? <Component key={page} mapRideId={mapRideId}/> : <><p role="alert">ليس لديك صلاحية لهذا القسم</p><a href={`#${allowed[0]?.[0]}`}>الانتقال إلى قسم متاح</a></>}</div></main>
    </div>
  </div>;
}
function Application() {
  const [user,setUser] = useState(null), [ready,setReady] = useState(false), [message,setMessage] = useState('');
  useEffect(() => {
    document.documentElement.classList.toggle('dark',localStorage.getItem('masari_dark_mode') === 'true');
    let alive = true;
    const logout = e => {setUser(null);setMessage(e.detail || 'انتهت الجلسة؛ سجّل الدخول مجدداً');};
    window.addEventListener('masari:logout',logout);
    (async () => {if (API.getAccessToken()) {const r = await Auth.refreshMe(); if (alive && r.success && (r.data.roles?.some(role => Auth.ADMIN_ROLES.includes(role)) || r.data.permissions?.includes('dashboard.access'))) setUser(r.data);} if (alive) setReady(true);})();
    return () => {alive=false;window.removeEventListener('masari:logout',logout);};
  },[]);
  if (!ready) return <p role="status" className="p-8">جارٍ التحقق من الجلسة…</p>;
  return user ? <ConnectionProvider><Shell user={user} onLogout={msg => {setUser(null);setMessage(typeof msg === 'string' ? msg : '');}}/></ConnectionProvider> : <Login key={message} message={message} onLogin={setUser}/>;
}
createRoot(document.getElementById('root')).render(<UIProvider><Application/></UIProvider>);
