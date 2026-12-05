import React from 'react';
import {Badge, Button, Card, Form, Private, Status, Table, Title, can, date, field, note, number, request, select, useAction, useResource, useUI} from './shared';

function parseStops(value) {
  const result = value.split('\n').filter(line => line.trim()).map(line => {
    const parts = line.split('|').map(p => p.trim());
    if (parts.length !== 3 || parts[0].length < 2 || !parts[1] || !parts[2]) throw new Error('كل محطة: اسم من حرفين على الأقل | خط العرض | خط الطول');
    const [name, lat, lng] = parts, latitude = Number(lat), longitude = Number(lng);
    if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude) || Math.abs(longitude) > 180) throw new Error('إحداثيات المحطة غير صالحة');
    return {name,latitude,longitude};
  });
  if (result.length < 2) throw new Error('أدخل محطتين على الأقل');
  return result;
}
const routeFields = [field('route_code','رمز الخط',{minLength:2}),field('route_name','اسم الخط',{minLength:3}),note('stops','المحطات بالترتيب: الاسم | العرض | الطول (سطر لكل محطة)')];
function Routes() {
  const resource = useResource('/admin/bus-routes'), act = useAction(), ui = useUI();
  return <Card><h2 className="font-bold mb-3">خطوط الباص ومحطاتها</h2>
    <Form id="bus-route-form" fields={routeFields} submitText="إضافة خط باص" onSubmit={async (v,f) => {
      await request('post','/admin/bus-routes',{...v,stops:parseStops(v.stops)}); resource.reload(); f.reset(); ui.notify('أضيف خط الباص');
    }}/><Status resource={resource}/>
    <Table id="routes-list" rowKey="route_id" rows={resource.data || []} columns={[
      ['الخط',r => `#${r.route_id} ${r.route_code} — ${r.route_name}`],['المحطات',r => <ol>{r.stops.map((s,i) => <li key={i}>{i+1}. {s.name} ({s.latitude}, {s.longitude})</li>)}</ol>],['الحالة',r => r.is_active ? 'نشط' : 'معطل'],
      ['الإجراء',r => <div className="flex gap-2"><Button data-action="edit" onClick={() => act({title:`تعديل خط #${r.route_id}`,path:`/admin/bus-routes/${r.route_id}`,refresh:resource.reload,fields:routeFields.slice(1).map(f => ({...f,value:f.name === 'stops' ? r.stops.map(s => `${s.name} | ${s.latitude} | ${s.longitude}`).join('\n') : r.route_name})),body:v => ({...v,stops:parseStops(v.stops)})})}>تعديل</Button>
        <Button data-action="toggle" onClick={() => act({title:`${r.is_active ? 'تعطيل' : 'تفعيل'} الخط #${r.route_id}`,path:`/admin/bus-routes/${r.route_id}`,body:{is_active:!r.is_active},refresh:resource.reload})}>{r.is_active ? 'تعطيل' : 'تفعيل'}</Button></div>]
    ]}/></Card>;
}
function Violations() {
  const resource = useResource('/admin/violations'), act = useAction(), ui = useUI();
  return <Card><h2 className="font-bold mb-3">المخالفات والعقوبات</h2>
    <Form id="violation-form" fields={[number('driver_id','رقم السائق',{min:1,step:1}),number('ride_id','رقم الرحلة (اختياري)',{min:1,step:1,required:false}),number('complaint_id','رقم الشكوى (اختياري)',{min:1,step:1,required:false}),note('description','تفاصيل الواقعة',10)]} submitText="تسجيل مخالفة"
      onSubmit={async (v,f) => { await request('post','/admin/violations',{...v,ride_id:v.ride_id || null,complaint_id:v.complaint_id || null}); resource.reload(); f.reset(); ui.notify('سُجلت المخالفة للمراجعة'); }}/>
    <Status resource={resource}/>
    <Table id="violations-list" rowKey="violation_id" rows={resource.data || []} columns={[
      ['المخالفة','violation_id'],['السائق',v => <>#{v.driver_id} <Private>{v.driver_name}</Private></>],['الرحلة / الشكوى',v => `${v.ride_id || '—'} / ${v.complaint_id || '—'}`],
      ['الواقعة والقرار',v => <><p>{v.description}</p><p>{v.review_notes}</p><Badge value={v.status}/><p>{v.penalty_type} — {v.penalty_reason}</p></>],
      ['التوثيق',v => <>المنفذ #{v.recorded_by}<br/>{date(v.created_at)}</>],
      ['الإجراء',v => v.status === 'recorded'
        ? <Button data-action="review" onClick={() => act({title:`مراجعة مخالفة #${v.violation_id}`,path:`/admin/violations/${v.violation_id}`,fields:[select('status','القرار',{confirmed:'تأكيد',dismissed:'استبعاد'}),note('review_notes','سبب القرار',10)],refresh:resource.reload})}>مراجعة الواقعة</Button>
        : v.status === 'confirmed' && !v.penalty_id && <Button data-action="penalty" onClick={() => act({title:`عقوبة للمخالفة #${v.violation_id}`,method:'post',path:`/admin/violations/${v.violation_id}/penalties`,fields:[select('penalty_type','نوع العقوبة',{warning:'إنذار',suspension:'إيقاف السائق'}),note('reason','سبب العقوبة',10)],refresh:resource.reload})}>إصدار عقوبة</Button>]
    ]}/></Card>;
}
export default function Operations() {
  return <><Title>خطوط الباص والمخالفات والإجراءات</Title><div className="space-y-5">{can('bus_routes.manage') && <Routes/>}{can('violations.manage') && <Violations/>}</div></>;
}
