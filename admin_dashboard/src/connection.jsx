import React, {createContext, useContext, useEffect, useState} from 'react';

const Context = createContext({connected:false,http:true,online:true,lastData:null});
export const useConnection = () => useContext(Context);
export function ConnectionProvider({children}) {
  const [state,setState] = useState({connected:false,http:true,online:navigator.onLine,lastData:null});
  useEffect(() => {
    const socket = window.io?.({auth:{token:API.getAccessToken()}});
    const change = values => setState(s => ({...s,...values}));
    let hasConnected = false;
    const connected = () => {
      change({connected:true});
      if (hasConnected) window.dispatchEvent(new Event('masari:reconnected'));
      hasConnected = true;
    };
    const disconnected = () => change({connected:false});
    const online = () => {change({online:true}); window.dispatchEvent(new Event('masari:reconnected'));};
    const offline = () => change({online:false});
    const httpOK = () => change({http:true,lastData:new Date().toISOString()});
    const httpError = () => change({http:false});
    const token = () => {if (socket) {socket.auth = {token:API.getAccessToken()}; socket.disconnect().connect();}};
    socket?.on('connect',connected);
    socket?.on('disconnect',disconnected);
    socket?.on('connect_error',disconnected);
    socket?.on('notification:new', notification => {
      if (notification?.data?.kind === 'driver_onboarding') {
        window.dispatchEvent(new CustomEvent('masari:onboarding', {detail:notification.data}));
      }
    });
    for (const [source,target] of [
      ['ride:location:update','masari:location:update'],
      ['driver:location:update','masari:location:update'],
      ['driver:availability:update','masari:availability:update'],
      ['ride:accepted','masari:ride:update'],
      ['ride:status:updated','masari:ride:update'],
      ['sos:alert:new','masari:sos:alert'],
      ['sos:alert:updated','masari:sos:updated']
    ]) {
      socket?.on(source,data => window.dispatchEvent(new CustomEvent(target,{detail:data})));
    }
    const events = {online,offline,'masari:http-ok':httpOK,'masari:network-error':httpError,'masari:tokens':token};
    Object.entries(events).forEach(([name,fn]) => window.addEventListener(name,fn));
    return () => {socket?.disconnect(); Object.entries(events).forEach(([name,fn]) => window.removeEventListener(name,fn));};
  },[]);
  return <Context.Provider value={state}>{children}</Context.Provider>;
}
export function ConnectionBadge() {
  const c = useConnection();
  return <span id="socket-status-badge" className="px-3 py-2 rounded-xl bg-amber-100 text-amber-900 text-xs">
    {!c.online || !c.http ? 'لا اتصال بالخادم — آخر بيانات معروفة' : c.connected ? 'المتابعة اللحظية متصلة' : 'الاتصال اللحظي متوقف — يمكن الاستعلام عبر HTTP'}
  </span>;
}
