import React, {useState} from 'react';
import {Badge, Button, Card, Fields, Form, Status, Table, Tabs, Title, field, money, number, options, request, select, useAction, useResource, useUI} from './shared';
import {GeoMap} from './maps';

const priceFields = [
  number('base_fare','فتحة العداد (ريال)',{value:500}),
  number('price_per_km','سعر الكيلومتر',{value:200}),
  number('price_per_minute','سعر الدقيقة',{value:20}),
  number('minimum_fare','الحد الأدنى للأجرة',{value:700}),
  number('surge_multiplier','معامل الذروة (1 أو أكثر)',{min:1,value:1,step:0.01})
];
function PricingRules() {
  const resource = useResource('/admin/pricing-rules'), categories = useResource('/admin/vehicle-categories'), act = useAction();
  const rows = resource.data || [];
  return <Card><p className="text-sm mb-4">القاعدة المستخدمة في طلب سابق محفوظة لذلك الطلب؛ لتغيير سعر الحجوزات الجديدة أنشئ قاعدة جديدة. الأجرة النهائية الحالية تُحسب من المسافة والمدة الفعليتين.</p>
    <Button id="add-pricing" primary disabled={!categories.data} onClick={() => act({title:'قاعدة جديدة — تعطيل السابقة للفئة نفسها',method:'post',path:'/admin/pricing-rules',fields:[field('category_id','الفئة',{type:'select',numeric:true,options:(categories.data || []).map(c => ({value:c.category_id,label:c.category_name}))}),...priceFields],body:{is_active:true},refresh:resource.reload})}>إضافة قاعدة تسعير</Button>
    <Status resource={resource}/><Table id="pricing-rules-body" rowKey="pricing_id" rows={rows} columns={[
      ['القاعدة','pricing_id'],['الفئة','category_name'],['فتحة العداد',r => money(r.base_fare)],['لكل كم',r => money(r.price_per_km)],['لكل دقيقة',r => money(r.price_per_minute)],['الحد الأدنى',r => money(r.minimum_fare)],['الذروة','surge_multiplier'],['الحالة',r => r.is_active ? 'نشطة' : 'سابقة / معطلة'],
      ['الإجراء',r => <div className="flex gap-2"><Button data-action="edit" onClick={() => act({title:`تعديل قاعدة #${r.pricing_id}`,path:`/admin/pricing-rules/${r.pricing_id}`,fields:priceFields.map(f => ({...f,value:r[f.name]})),refresh:resource.reload})}>تعديل</Button>
        {r.is_active && <Button data-action="disable" onClick={() => act({title:`تعطيل القاعدة #${r.pricing_id}`,path:`/admin/pricing-rules/${r.pricing_id}`,body:{is_active:false},refresh:resource.reload})}>تعطيل</Button>}</div>]
    ]}/></Card>;
}
function Categories() {
  const resource = useResource('/admin/vehicle-categories'), act = useAction();
  const fields = [field('category_name','اسم الفئة'),field('description','الوصف',{required:false}),number('max_capacity','سعة المقاعد',{min:1,max:20,step:1,value:4})];
  return <Card><Button id="add-category" primary onClick={() => act({title:'فئة مركبة جديدة',method:'post',path:'/admin/vehicle-categories',fields:[field('category_code','رمز الفئة الإنجليزي'),...fields],body:{is_active:true},refresh:resource.reload})}>إضافة فئة</Button><Status resource={resource}/>
    <Table id="categories-table-body" rows={resource.data || []} rowKey="category_id" columns={[
      ['الفئة','category_id'],['الرمز','category_code'],['الاسم','category_name'],['الوصف','description'],['السعة','max_capacity'],['الحالة',c => c.is_active ? 'نشطة' : 'معطلة'],
      ['الإجراء',c => <Button onClick={() => act({title:`تعديل فئة #${c.category_id}`,path:`/admin/vehicle-categories/${c.category_id}`,fields:fields.map(f => ({...f,value:c[f.name]})),refresh:resource.reload})}>تعديل</Button>]
    ]}/></Card>;
}
function Calculator() {
  const locations = useResource('/locations?limit=100'), categories = useResource('/admin/vehicle-categories');
  const [result,setResult] = useState(null);
  return <Card><h2 className="font-bold mb-3">حاسبة تقديرية — مسافة جغرافية مباشرة، وليست مسار طرق</h2>
    <Form id="fare-estimate-form" submitText="حساب الأجرة" fields={[
      field('pickup_location_id','نقطة الانطلاق',{type:'select',numeric:true,options:(locations.data || []).map(l => ({value:l.location_id,label:l.title}))}),
      field('dropoff_location_id','نقطة الوصول',{type:'select',numeric:true,options:(locations.data || []).map(l => ({value:l.location_id,label:l.title}))}),
      field('category_code','الفئة',{type:'select',options:(categories.data || []).map(c => ({value:c.category_code,label:c.category_name}))})
    ]} onSubmit={async v => setResult((await request('post','/pricing/estimate',v)).data)}/>
    {result && <div id="fare-estimate-result"><Table rows={result.estimates || []} rowKey="pricing_id" columns={[
      ['الفئة','category_name'],['المسافة كم','estimated_distance_km'],['المدة دقيقة','estimated_duration_minutes'],['المقدرة',r => money(r.estimated_fare)],['معادلة التقدير',r => `max(${r.minimum_fare}, ${r.base_fare} + ${r.price_per_km} × ${r.estimated_distance_km} + ${r.price_per_minute} × ${r.estimated_duration_minutes}) × ${r.surge_multiplier}`]
    ]}/></div>}
  </Card>;
}
const locationFields = [field('title','اسم المعلم'),field('address_text','العنوان'),number('latitude','خط العرض',{min:-90,max:90}),number('longitude','خط الطول',{min:-180,max:180})];
function Locations() {
  const resource = useResource('/locations?limit=100'), act = useAction(), ui = useUI();
  const [values,setValues] = useState({title:'',address_text:'',latitude:13.9667,longitude:44.1833});
  const [error,setError] = useState(''),[busy,setBusy] = useState(false);
  const rows = resource.data || [];
  return <Card><h2 className="font-bold mb-3">معالم إب — اختر نقطة من الخريطة أو اكتب إحداثياتها</h2>
    <GeoMap id="locations-map" height={300} points={[...rows.map(l => ({key:l.location_id,lat:l.latitude,lng:l.longitude,label:l.title,kind:'landmark'})),{key:'picked',lat:values.latitude,lng:values.longitude,label:'المعلم الجديد'}]} onPick={({lat,lng}) => setValues(v => ({...v,latitude:lat.toFixed(6),longitude:lng.toFixed(6)}))}/>
    <form id="location-form" className="grid gap-4 md:grid-cols-2 my-4" onSubmit={async e => {
      e.preventDefault(); if (busy) return; setBusy(true); setError('');
      try { await request('post','/admin/locations',{...values,latitude:Number(values.latitude),longitude:Number(values.longitude),city:'إب',is_active:true}); resource.reload(); ui.notify('حُفظ المعلم'); }
      catch (e) {setError(e.message);} finally {setBusy(false);}
    }}><Fields fields={locationFields} values={values} onChange={setValues}/><Button type="submit" primary disabled={busy}>إضافة معلم</Button>{error && <p role="alert">{error}</p>}</form>
    <Status resource={resource}/><Table id="locations-table-body" rows={rows} rowKey="location_id" columns={[
      ['المعلم','location_id'],['الاسم','title'],['العنوان','address_text'],['الإحداثيات',l => `(${l.latitude}, ${l.longitude})`],
      ['الإجراء',l => <Button onClick={() => act({title:`تعديل معلم #${l.location_id}`,path:`/admin/locations/${l.location_id}`,fields:locationFields.map(f => ({...f,value:l[f.name]})),refresh:resource.reload})}>تعديل</Button>]
    ]}/><p className="text-xs text-gray-500">أول 100 معلم مرجعي.</p></Card>;
}
export default function Pricing() {
  return <><Title>التسعير والمعالم</Title><Tabs tabs={[{id:'rules',label:'قواعد الأسعار',content:<PricingRules/>},{id:'categories',label:'الفئات',content:<Categories/>},{id:'calculator',label:'حاسبة الأجرة',content:<Calculator/>},{id:'locations',label:'معالم إب',content:<Locations/>}]}/></>;
}
