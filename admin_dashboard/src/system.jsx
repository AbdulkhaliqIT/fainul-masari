import React, {useState} from 'react';
import {Badge, Button, Card, Fields, Filters, Form, Json, Pagination, Private, Status, Table, Tabs, Title, date, field, note, number, request, select, useAction, useList, useResource, useUI} from './shared';

const rewardFields = [field('title','عنوان المكافأة'),field('description','الوصف',{type:'textarea',required:false}),number('points_required','النقاط المطلوبة',{min:1,step:1,value:10}),number('discount_amount','قيمة الخصم (ريال)',{min:1,value:500})];
function Loyalty() {
  const rewards = useResource('/admin/loyalty-rewards'), tx = useList('/admin/loyalty-transactions'), act = useAction();
  return <div className="space-y-4"><Card><h2 className="font-bold mb-3">مكافآت الولاء</h2><Button id="add-reward" primary onClick={() => act({title:'مكافأة ولاء جديدة',method:'post',path:'/admin/loyalty-rewards',fields:rewardFields,body:{is_active:true},refresh:rewards.reload})}>إضافة مكافأة</Button>
    <Status resource={rewards}/><Table id="loyalty-rewards-body" rowKey="reward_id" rows={rewards.data || []} columns={[
      ['المكافأة','reward_id'],['العنوان','title'],['النقاط','points_required'],['الخصم','discount_amount'],['عدد الاستبدالات','redeemed_count'],['الحالة',r => r.is_active ? 'نشطة' : 'معطلة'],
      ['الإجراء',r => <div className="flex gap-2"><Button data-action="edit" onClick={() => act({title:`مكافأة #${r.reward_id}`,path:`/admin/loyalty-rewards/${r.reward_id}`,fields:rewardFields.map(f => ({...f,value:r[f.name]})),refresh:rewards.reload})}>تعديل</Button><Button data-action="toggle" onClick={() => act({title:`حالة المكافأة #${r.reward_id}`,path:`/admin/loyalty-rewards/${r.reward_id}`,body:{is_active:!r.is_active},refresh:rewards.reload})}>{r.is_active ? 'تعطيل' : 'تفعيل'}</Button></div>]
    ]}/></Card><Card><h2 className="font-bold mb-3">حركات نقاط الولاء</h2><Filters list={tx} fields={[select('transaction_type','نوع الحركة',{'':'الكل',earned:'منح',redeemed:'استبدال',adjustment:'تسوية'}),number('passenger_id','رقم الراكب',{min:1})]}/><Status resource={tx}/>
      <Table id="loyalty-transactions-body" rowKey="transaction_id" rows={tx.rows} columns={[
        ['الحركة','transaction_id'],['الراكب',r => <>#{r.passenger_id} <Private>{r.passenger_name}</Private></>],['الرحلة','ride_id'],['النوع','transaction_type'],['النقاط','points'],['الرصيد بعد','balance_after'],['الوقت',r => date(r.created_at)]
      ]}/><Pagination list={tx}/></Card></div>;
}
function Settings() {
  const resource = useResource('/admin/settings'), ui = useUI();
  return <Card><Status resource={resource}/><div id="settings-items-container" className="space-y-4">{(resource.data || []).map(s => <div key={`${s.setting_key}-${s.updated_at}`} className="p-4 border rounded-xl">
    <h3 className="font-bold">{s.setting_key}</h3><p>{s.description}</p>
    <p className="text-xs text-gray-500">آخر تعديل: {date(s.updated_at)} — المنفذ #{s.updated_by || '—'}</p>
    <Form id={`setting-${s.setting_key}`} fields={[field('setting_value','القيمة',{value:s.setting_value})]} onSubmit={async v => {await request('patch',`/admin/settings/${s.setting_key}`,v); resource.reload(); ui.notify('حُفظ الإعداد');}}/>
  </div>)}</div></Card>;
}
function Notifications() {
  const ui = useUI();
  return <Card><h2 className="font-bold mb-4">إرسال إشعار</h2><Form id="broadcast-notification-form" fields={[
    select('target','المستهدف',{user:'مستخدم محدد',role:'دور',broadcast:'الجميع'}),
    number('user_id','رقم المستخدم عند الإرسال الفردي',{min:1,step:1,required:false}),
    field('role_code','رمز الدور عند استهداف دور',{required:false}),
    field('title','عنوان الإشعار'),note('message','نص الإشعار'),
    select('notification_type','النوع',{system_alert:'نظام',promotional:'عرض',trip_update:'رحلة',sos_alert:'سلامة'})
  ]} submitText="إرسال" onSubmit={async v => {
    const body = {title:v.title,message:v.message,notification_type:v.notification_type};
    if (v.target === 'broadcast') body.broadcast = true;
    else if (v.target === 'role') body.role_code = v.role_code;
    else body.user_id = v.user_id;
    const r = await request('post','/admin/notifications',body);
    ui.notify(`أرسل إلى ${r.data.created_count} مستخدم`);
  }}/></Card>;
}
function Audit() {
  const list = useList('/admin/audit-logs'), ui = useUI();
  return <Card><Filters list={list} fields={[field('action_type','العملية'),field('target_table','الجدول'),number('admin_id','رقم المنفذ',{min:1})]}/><Status resource={list}/>
    <Table id="audit-logs-table-body" rowKey="log_id" rows={list.rows} columns={[
      ['السجل','log_id'],['المنفذ',l => <>#{l.admin_id} <Private>{l.admin_name}</Private></>],['العملية','action_type'],['الجدول','target_table'],['الهدف','target_id'],['الوقت',l => date(l.created_at)],
      ['المقارنة',l => <Button data-action="diff" onClick={() => ui.open({title:`مقارنة سجل التدقيق #${l.log_id}`,body:<><p>{l.action_type} — {l.target_table} #{l.target_id}</p><p>المنفذ #{l.admin_id} — {date(l.created_at)}</p><div className="grid md:grid-cols-2 gap-4 my-4" data-private="true"><div><h3>قبل التعديل</h3><Json value={l.old_data}/></div><div><h3>بعد التعديل</h3><Json value={l.new_data}/></div></div></>})}>مقارنة قبل / بعد</Button>]
    ]}/><Pagination list={list}/></Card>;
}
export default function System() {
  return <><Title>النظام والولاء والتدقيق</Title><Tabs tabs={[{id:'loyalty',label:'الولاء',permission:'loyalty.manage',content:<Loyalty/>},{id:'notifications',label:'الإشعارات',permission:'notifications.send',content:<Notifications/>},{id:'settings',label:'الإعدادات',permission:'settings.manage',content:<Settings/>},{id:'audit',label:'سجل التدقيق',permission:'audit_logs.view',content:<Audit/>}]}/></>;
}
