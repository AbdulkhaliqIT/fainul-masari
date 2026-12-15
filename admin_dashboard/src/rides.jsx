import React from 'react';
import {Badge, Button, Card, Filters, Form, Pagination, Private, Status, Table, Title, can, date, money, note, number, select, statuses, useAction, useList, useLiveReload, useResource, useUI} from './shared';

export function RideDetails({id}) {
  const resource = useResource(`/rides/${id}`), r = resource.data;
  const {close} = useUI();
  const points = r?.tracking_points || [];
  return <div className="space-y-4" data-detail-id={id}>
    <Button onClick={resource.reload}>تحديث تفاصيل الرحلة</Button><Status resource={resource}/>
    {r && <>
      <div className="grid md:grid-cols-2 gap-4 bg-gray-50 dark:bg-slate-800 p-4 rounded-xl">
        <div>رحلة <strong>#{r.ride_id}</strong> — طلب الحجز <strong>#{r.request_id}</strong><br/><Badge value={r.ride_status}/></div>
        <div>الراكب #{r.passenger_id}: <Private>{r.passenger_name}</Private><br/>السائق #{r.driver_id}: <Private>{r.driver_name}</Private><br/>المركبة #{r.vehicle_id}: <Private>{r.plate_number}</Private> — {r.vehicle_make} {r.vehicle_model}</div>
      </div>
      {can('rides.track') && r.vehicle_id && <Button primary data-action="show-vehicle-on-map" onClick={() => {
        const target = `#dashboard?ride=${r.ride_id}`;
        close();
        if (location.hash === target) document.getElementById('live-map-section')?.scrollIntoView();
        else location.hash = target;
      }}>عرض المركبة على الخريطة</Button>}
      <Card>
        <p>نقطة الالتقاط المحفوظة (ليست موقع الراكب الحي): <Private>{r.pickup_address}</Private> ({r.pickup_latitude}, {r.pickup_longitude})</p>
        <p>نقطة الوصول المحفوظة: <Private>{r.dropoff_address}</Private> ({r.dropoff_latitude}, {r.dropoff_longitude})</p>
        <p>آخر نقطة محفوظة في تتبع هذه الرحلة: {points.length ? `(${points[0].latitude}, ${points[0].longitude}) — وقت حفظها: ${date(points[0].recorded_at)}` : 'لا توجد نقطة مسجلة'}</p>
        <p className="text-xs text-gray-500">سجل ride_tracking يُحفَظ دوريًا؛ قد يكون آخر موقع للسائق على الخريطة أحدث منه.</p>
      </Card>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{[['الطلب','requested_at'],['القبول','accepted_at'],['الوصول','arrived_at'],['الانطلاق','started_at'],['الإكمال','completed_at'],['الإلغاء','cancelled_at']].map(([label,key]) => <Card key={key}><p>{label}</p><strong className="text-xs">{date(r[key])}</strong></Card>)}</div>
      <Card><p>الأجرة المقدرة: {money(r.estimated_fare)} — النهائية: {money(r.final_fare)}</p>
        <p>المسافة المقدرة / الفعلية: {r.estimated_distance_km} / {r.actual_distance_km ?? '—'} كم</p>
        <p>المدة المقدرة / الفعلية: {r.estimated_duration_minutes} / {r.actual_duration_minutes ?? '—'} دقيقة</p>
        <p>قاعدة التسعير #{r.pricing_id} — نقاط الولاء: {r.loyalty_earned?.points ?? r.loyalty_points_earned ?? 0}</p></Card>
      <h3 className="font-bold">آخر {points.length} نقطة تتبع محفوظة</h3>
      <Table id="ride-tracking-rows" rowKey="tracking_id" rows={points} columns={[['الإحداثيات',p => `(${p.latitude}, ${p.longitude})`],['السرعة كم/س',p => p.speed_kmh ?? 'غير مرسلة'],['وقت الحفظ',p => date(p.recorded_at)]]}/>
      {r.cancellation_reason && <p className="text-red-600">سبب الإلغاء ({r.cancelled_by}): {r.cancellation_reason}</p>}
    </>}
  </div>;
}
export function useRideDetails() {
  const ui = useUI();
  return id => ui.open({title:`الفحص التفصيلي للرحلة #${id}`, body:<RideDetails id={Number(id)}/>});
}
export default function Rides() {
  const list = useList('/admin/rides'), show = useRideDetails(), act = useAction();
  useLiveReload(list.reload, 'masari:ride:update');
  return <><Title>مراقبة الرحلات والعمليات</Title>
    <Card className="mb-4"><Form id="ride-lookup-form" fields={[number('ride','رقم الرحلة (وليس رقم الطلب)',{min:1,step:1})]} submitText="فتح التفاصيل" onSubmit={v => show(v.ride)}/></Card>
    <Card><Filters id="rides-filters" list={list} fields={[select('status','الحالة',{'':'كل الحالات',...statuses}),number('driver_id','رقم السائق',{min:1}),number('passenger_id','رقم الراكب',{min:1})]}/><Status resource={list}/>
      <Table id="rides-table-body" rowKey="ride_id" rows={list.rows} columns={[
        ['الرحلة / الطلب',r => <>#{r.ride_id} / #{r.request_id}</>],['الراكب',r => <Private>{r.passenger_name}</Private>],
        ['السائق والمركبة',r => <><Private>{r.driver_name}</Private><br/><Private>{r.plate_number}</Private></>],
        ['المسار المحفوظ',r => <><Private>{r.pickup_address}</Private> ← <Private>{r.dropoff_address}</Private></>],
        ['الحالة',r => <Badge value={r.ride_status}/>],['المقدرة / النهائية',r => `${money(r.estimated_fare)} / ${money(r.final_fare)}`],
        ['الإجراء',r => <div className="flex flex-wrap gap-2"><Button data-action="details" onClick={() => show(r.ride_id)}>فحص الرحلة</Button>
          {can('rides.manage') && ['accepted','arriving','in_progress'].includes(r.ride_status) && <Button data-action="cancel" onClick={() => act({title:`إلغاء الرحلة #${r.ride_id}`, path:`/admin/rides/${r.ride_id}/cancel`, fields:[note('cancellation_reason','سبب الإلغاء الإداري')], refresh:list.reload})}>إلغاء مع السبب</Button>}</div>]
      ]}/><Pagination list={list}/>
    </Card></>;
}
