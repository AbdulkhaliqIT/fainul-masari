import React, {useEffect, useRef, useState} from 'react';
import {Badge, Button, Card, Private, Status, Table, Title, can, date, useResource} from './shared';
import {GeoMap} from './maps';
import {ConnectionBadge, useConnection} from './connection';
import {useRideDetails} from './rides';

const kpiFields = [
  ['users','total_users','إجمالي المستخدمين'],['passengers','total_passengers','إجمالي الركاب'],
  ['drivers','total_drivers','إجمالي السائقين'],['approved-drivers','approved_drivers','سائقون معتمدون'],
  ['pending-drivers','pending_drivers','قيد المراجعة'],['online-drivers','online_drivers','متاحون للعمل'],
  ['on-trip-drivers','on_trip_drivers','سائقون في رحلة'],['offline-drivers','offline_drivers','سائقون غير متصلين'],
  ['active-rides','active_rides','الرحلات النشطة'],['completed-rides','completed_rides','الرحلات المكتملة'],
  ['cancelled-rides','cancelled_rides','الرحلات الملغاة'],
  ['total-fares','total_fares_yer','إجمالي الأجرة (ريال)'],['open-complaints','open_complaints','الشكاوى المفتوحة'],
  ['open-lost-items','open_lost_items','المفقودات المفتوحة'],['active-sos','active_sos','نداءات SOS النشطة']
];
function ChartView({title,id,rows,value = 'count',label = 'status',type = 'doughnut'}) {
  const canvas = useRef(null);
  useEffect(() => {
    if (!window.Chart) return;
    const chart = new Chart(canvas.current,{type,data:{labels:rows.map(r => r[label]),datasets:[{data:rows.map(r => Number(r[value] || 0)),backgroundColor:['#2563eb','#10b981','#38bdf8','#f59e0b','#ef4444']}]},options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:type !== 'bar',position:'bottom'}}}});
    return () => chart.destroy();
  },[rows,value,label,type]);
  return <Card className="min-w-0"><h3 className="font-bold mb-3">{title}</h3><div className="h-44"><canvas ref={canvas} id={id} role="img" aria-label={title}/></div></Card>;
}
const staleAfterMs = 60000;
const adenClock = new Intl.DateTimeFormat('ar-YE',{timeZone:'Asia/Aden',dateStyle:'short',timeStyle:'medium'});
const relativeTime = new Intl.RelativeTimeFormat('ar-YE',{numeric:'always'});
const availabilityLabel = {online:'متاح للعمل',offline:'غير متاح للعمل',on_trip:'في رحلة'};
const observedAt = value => Number.isFinite(Date.parse(value)) ? adenClock.format(new Date(value)) : '—';

function LocationReading({driver,now}) {
  const age = Math.max(0,now - Date.parse(driver.updated_at));
  const seconds = Math.floor(age / 1000);
  const ageLabel = seconds < 60 ? relativeTime.format(-seconds,'second')
    : seconds < 3600 ? relativeTime.format(-Math.floor(seconds / 60),'minute')
    : seconds < 86400 ? relativeTime.format(-Math.floor(seconds / 3600),'hour')
    : relativeTime.format(-Math.floor(seconds / 86400),'day');
  return <>
    <p>وقت الرصد بتوقيت عدن <time dateTime={driver.updated_at} data-observed-at={driver.updated_at}>{observedAt(driver.updated_at)}</time></p>
    <p data-location-age data-stale={age > staleAfterMs}>عمر الموقع <span>{seconds === 0 ? 'الآن' : ageLabel}</span> · {age > staleAfterMs ? 'موقع قديم' : 'موقع حديث'}</p>
  </>;
}

function LiveMap({mapRideId}) {
  const resource = useResource('/admin/live-locations'), landmarks = useResource('/locations?limit=100');
  const sos = useResource(can('sos.manage') ? '/admin/sos?status=active' : null);
  const [updates,setUpdates] = useState({}), [selected,setSelected] = useState(null), [now,setNow] = useState(Date.now());
  const connection = useConnection(), section = useRef(null), snapshot = useRef(null);
  snapshot.current = resource.data;
  const rows = (resource.data || []).map(d => {
    const update = updates[d.driver_id], event = update?.position;
    const coordinates = event && Date.parse(event.timestamp) > Date.parse(d.updated_at)
      ? {current_latitude:event.lat,current_longitude:event.lng,updated_at:event.timestamp} : {};
    const telemetry = d.ride_id && Number(update?.telemetry?.ride_id) === d.ride_id ? update.telemetry : null;
    return {...d,...coordinates,telemetry};
  }).filter(d => d.vehicle_id);
  const manual = rows.find(d => d.driver_id === selected);
  const rideId = mapRideId || manual?.ride_id;
  const rideResource = useResource(rideId ? `/rides/${rideId}` : null);
  const ride = rideId && String(rideResource.data?.ride_id) === String(rideId) ? rideResource.data : null;
  const chosen = mapRideId ? rows.find(d => ride && d.driver_id === Number(ride.driver_id) && d.vehicle_id === Number(ride.vehicle_id)) : manual;
  const telemetry = chosen?.telemetry && Number(chosen.telemetry.ride_id) === Number(rideId) ? chosen.telemetry : null;
  const lastObserved = rows.reduce((last,d) => !last || Date.parse(d.updated_at) > Date.parse(last) ? d.updated_at : last,null);
  const showRide = useRideDetails();

  useEffect(() => {
    if (mapRideId) section.current?.scrollIntoView();
  },[mapRideId]);
  useEffect(() => {
    const location = ({detail:e}) => {
      const driverId = Number(e.driver_id), timestamp = Date.parse(e.timestamp);
      if (!Number.isSafeInteger(driverId) || driverId < 1 || e.lat == null || e.lng == null ||
          !Number.isFinite(Number(e.lat)) || !Number.isFinite(Number(e.lng)) || !Number.isFinite(timestamp)) return;
      const known = snapshot.current?.find(d => d.driver_id === driverId);
      if (!known || (e.ride_id && Number(e.ride_id) !== known.ride_id)) resource.reload();
      setUpdates(previous => {
        const old = previous[driverId];
        const latest = Math.max(Date.parse(known?.updated_at) || 0,Date.parse(old?.position.timestamp) || 0);
        // Either socket event or an in-flight HTTP snapshot can report the same observation.
        if (timestamp < latest || (timestamp === latest && (!e.ride_id || old?.telemetry?.timestamp === e.timestamp))) return previous;
        return {...previous,[driverId]:{position:e,telemetry:e.ride_id ? e : old?.telemetry}};
      });
    };
    const alert = () => sos.reload();
    window.addEventListener('masari:location:update',location);
    window.addEventListener('masari:availability:update',resource.reload);
    window.addEventListener('masari:sos:alert',alert);
    const clock = setInterval(() => setNow(Date.now()),1000);
    const refresh = setInterval(resource.reload,15000);
    return () => {
      clearInterval(clock); clearInterval(refresh);
      window.removeEventListener('masari:location:update',location);
      window.removeEventListener('masari:availability:update',resource.reload);
      window.removeEventListener('masari:sos:alert',alert);
    };
  },[resource.reload,sos.reload]);
  useEffect(() => {
    if (!rideId) return;
    const refresh = setInterval(rideResource.reload,15000);
    return () => clearInterval(refresh);
  },[rideId,rideResource.reload]);

  const selectDriver = id => {
    if (chosen?.driver_id === id && mapRideId) return;
    setSelected(id);
    if (mapRideId) window.location.hash = '#dashboard';
  };
  const selectedKey = chosen ? `driver-${chosen.driver_id}` : null;
  const points = [
    ...rows.map(d => ({key:`driver-${d.driver_id}`,driverId:d.driver_id,lat:d.current_latitude,lng:d.current_longitude,stale:now-Date.parse(d.updated_at)>staleAfterMs,
      label:`آخر موقع للمركبة #${d.vehicle_id} — السائق #${d.driver_id} — رُصد بتوقيت عدن ${observedAt(d.updated_at)}`})),
    ...(landmarks.data || []).map(l => ({key:`landmark-${l.location_id}`,lat:l.latitude,lng:l.longitude,label:l.title,kind:'landmark'})),
    ...(sos.data || []).map(s => ({key:`sos-${s.sos_id}`,lat:s.latitude,lng:s.longitude,label:`SOS #${s.sos_id} — رحلة #${s.ride_id} — إحداثيات المرسل وقت النداء`,kind:'sos'}))
  ];
  return <Card id="live-map-section" className="scroll-mt-24"><div ref={section} className="scroll-mt-24">
    <h2 className="font-bold mb-2">خريطة المراقبة اللحظية لمحافظة إب</h2>
    <p className="text-xs text-gray-500 mb-3">الأزرق: رصد حديث؛ الرمادي: أقدم من دقيقة؛ البرتقالي: معلم؛ الأحمر: SOS.</p>
    <Button id="refresh-locations" onClick={() => {resource.reload(); if (rideId) rideResource.reload();}}>تحديث آخر المواقع</Button>
    <Status resource={resource}/>
    {!connection.connected && <p id="map-tracking-state" role="status" className="bg-amber-100 text-amber-900 rounded-xl p-3 mb-3">
      التتبّع اللحظي غير متصل. {lastObserved ? `آخر رصد معروف بتوقيت عدن ${observedAt(lastObserved)}.` : 'لا يوجد وقت رصد معروف بعد.'}
    </p>}
    {resource.data && !resource.loading && !resource.error && !rows.length &&
      <p id="map-locations-empty" role="status" className="mb-3">لا توجد مركبات مرصودة حاليًا.</p>}
    {(mapRideId || chosen) && <div id="ride-live-telemetry" data-driver-id={ride?.driver_id ?? chosen?.driver_id}
      data-vehicle-id={ride?.vehicle_id ?? chosen?.vehicle_id} data-ride-id={rideId || ''}
      className="bg-blue-50 dark:bg-slate-800 rounded-xl p-4 mb-3 text-sm space-y-2">
      <h3 className="font-bold">{rideId ? `الرحلة #${rideId}` : `المركبة #${chosen.vehicle_id}`} {ride && <Badge value={ride.ride_status}/>}</h3>
      {rideId && <Status resource={rideResource}/>}
      {(ride || chosen) && <>
        <p>السائق #{ride?.driver_id ?? chosen.driver_id} · <Private>{ride?.driver_name ?? chosen?.full_name}</Private></p>
        <p>المركبة #{ride?.vehicle_id ?? chosen.vehicle_id} · <Private>{ride?.plate_number ?? chosen?.plate_number}</Private> {[ride?.vehicle_make,ride?.vehicle_model].filter(Boolean).join(' ')}</p>
        <p data-driver-availability>توفر السائق للعمل · {availabilityLabel[chosen?.availability_status] || 'غير معروف'}</p>
        {chosen ? <>
          <p>آخر موقع للمركبة <bdi>({chosen.current_latitude}, {chosen.current_longitude})</bdi></p>
          <LocationReading driver={chosen} now={now}/>
        </> : resource.error ? <p>تعذّر جلب آخر موقع لهذه المركبة.</p>
          : resource.data ? <p>لم يصل موقع لهذه المركبة بعد</p> : <p>جارٍ تحميل آخر موقع للمركبة…</p>}
        {rideId && <Button data-action="map-ride-details" onClick={() => showRide(rideId)}>فتح تفاصيل هذه الرحلة</Button>}
        {telemetry && <><p>سرعة مرسلة: {telemetry.speed_kmh ?? 'غير مرسلة'} كم/س — المتبقي بخط مباشر: {telemetry.remaining_distance_km} كم — الزمن التقديري: {telemetry.eta_minutes} دقيقة.<br/>رصد المسار بتوقيت عدن {observedAt(telemetry.timestamp)} — حُفظ في سجل الرحلة: {telemetry.db_synced ? 'نعم' : 'التخفيف الدوري (5 ثوانٍ)'}</p>
          <p className="text-xs text-gray-500">الخط مباشر هندسي. عند غياب سرعة صالحة يستخدم الخادم 30 كم/ساعة لتقدير الزمن.</p></>}
      </>}
    </div>}
    <GeoMap points={points} line={telemetry?.short_line || []} selectedKey={selectedKey} onSelect={p => p.driverId && selectDriver(p.driverId)}/>
    <div id="location-readings" className="max-h-48 overflow-auto my-3 text-sm">{rows.map(d => <div key={d.driver_id} data-driver={d.driver_id} data-lat={d.current_latitude} data-lng={d.current_longitude} data-observed-at={d.updated_at} className="border-b py-2">
      <Button data-select-driver={d.driver_id} aria-pressed={selectedKey === `driver-${d.driver_id}`} onClick={() => selectDriver(d.driver_id)}>مركبة #{d.vehicle_id} · سائق #{d.driver_id}</Button>
      <p>{d.ride_id ? `رحلة #${d.ride_id}` : 'لا توجد رحلة نشطة'} · <bdi>({d.current_latitude}, {d.current_longitude})</bdi></p>
      <LocationReading driver={d} now={now}/>
      <p>توفر السائق للعمل · {availabilityLabel[d.availability_status] || 'غير معروف'}</p>
    </div>)}</div>
  </div></Card>;
}

const empty = [];
export default function Dashboard({mapRideId}) {
  const canViewReports = can('reports.view'), canTrack = can('rides.track');
  const resource = useResource(canViewReports ? '/admin/dashboard/kpis' : null), k = resource.data?.kpis || {}, a = resource.data?.analytics || {};
  const showRide = useRideDetails();
  return <><div className="flex justify-between flex-wrap gap-3 mb-4"><Title>غرفة القيادة التنفيذية والخريطة الحية</Title><ConnectionBadge/>{canViewReports && <Button id="refresh-kpis-btn" onClick={resource.reload}>تحديث المؤشرات</Button>}</div>
    {canViewReports && <><Status resource={resource}/>
    <div id="kpi-grid" data-loaded={!!resource.data} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">{kpiFields.map(([id,key,label]) => <Card key={key} className="kpi-card"><div id={`kpi-${id}`} className="text-2xl font-black">{k[key] ?? '—'}</div><div className="text-xs text-gray-500">{label}</div></Card>)}</div>
    </>}
    <div className="grid lg:grid-cols-12 gap-5 mb-5">{canTrack && <div className={canViewReports ? 'lg:col-span-7 min-w-0' : 'lg:col-span-12 min-w-0'}><LiveMap mapRideId={mapRideId}/></div>}
      {canViewReports && <div className={`${canTrack ? 'lg:col-span-5' : 'lg:col-span-12'} space-y-4 min-w-0`}>
        <div className="grid sm:grid-cols-2 gap-4"><ChartView title="توزيع الرحلات" id="chart-rides-distribution" rows={a.rides_by_status || empty}/><ChartView title="توفر السائقين" id="chart-drivers-availability" rows={a.drivers_by_availability_status || empty}/></div>
        <ChartView title="إيرادات فئات المركبات (ريال)" id="chart-category-performance" rows={a.category_performance || empty} type="bar" label="category_name" value="revenue_yer"/>
      </div>}
    </div>
    {canViewReports && <div className="grid lg:grid-cols-2 gap-5"><Card className="min-w-0"><h2 className="font-bold mb-3">أحدث الرحلات</h2><Table id="recent-rides-body" rowKey="ride_id" rows={a.recent_rides || []} columns={[
      ['الرحلة',r => can('rides.view') ? <Button onClick={() => showRide(r.ride_id)}>#{r.ride_id}</Button> : `#${r.ride_id}`],['الراكب',r => <Private>{r.passenger_name}</Private>],['السائق',r => <Private>{r.driver_name}</Private>],['الحالة',r => <Badge value={r.ride_status}/>],['الوقت',r => date(r.created_at)]
    ]}/></Card>{can('audit_logs.view') && <Card className="min-w-0"><h2 className="font-bold mb-3">أحدث الإجراءات الإدارية</h2><Table id="recent-audit-body" rowKey="log_id" rows={a.recent_admin_activity || []} columns={[['السجل','log_id'],['المنفذ',l => <Private>{l.admin_name}</Private>],['العملية','action_type'],['الجدول','target_table']]}/></Card>}</div>}
  </>;
}
