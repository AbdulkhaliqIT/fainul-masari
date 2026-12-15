import React from 'react';
import {Badge, Button, Card, Filters, Pagination, Private, Status, Table, Tabs, Title, date, note, select, useAction, useList, useLiveReload, useUI} from './shared';
import {useRideDetails} from './rides';
import ComplaintDecision, {complaintStatuses} from './complaint-decision';

function Sos() {
  const list = useList('/admin/sos'), act = useAction(), showRide = useRideDetails();
  useLiveReload(list.reload, 'masari:sos:alert', 'masari:sos:updated');
  return <Card><Filters list={list} fields={[select('status','حالة النداء',{'':'الكل',active:'نشط',acknowledged:'تمت الاستجابة',resolved:'تم الحل',false_alarm:'إنذار خاطئ'})]}/><Status resource={list}/>
    <Table id="sos-table-body" rowKey="sos_id" rows={list.rows} columns={[
      ['النداء','sos_id'],['الرحلة',s => <Button onClick={() => showRide(s.ride_id)}>#{s.ride_id}</Button>],
      ['المرسل',s => <>#{s.triggered_by} <Private>{s.triggered_by_name}</Private></>],
      ['موقع مرسل النداء وقت التسجيل',s => `(${s.latitude}, ${s.longitude})`],
      ['الحالة / المعالجة',s => <><Badge value={s.status}/><p>{s.response_notes}</p>{s.handled_by && <p>المنفذ #{s.handled_by} — {date(s.resolved_at || s.updated_at)}</p>}</>],
      ['التسجيل',s => date(s.created_at)],
      ['الإجراءات',s => <div className="flex flex-wrap gap-2">{!['resolved','false_alarm'].includes(s.status) && ['acknowledged','resolved','false_alarm'].filter(st => st !== s.status).map(status => <Button key={status} data-action={status} onClick={() => act({title:`معالجة SOS #${s.sos_id} — ${status}`,path:`/admin/sos/${s.sos_id}`,fields:[note('response_notes','تفاصيل الاستجابة')],body:{status},refresh:list.reload})}>{{acknowledged:'استجابة فورية',resolved:'إنهاء وحل',false_alarm:'إنذار خاطئ'}[status]}</Button>)}</div>]
    ]}/><Pagination list={list}/></Card>;
}
function Complaints() {
  const list = useList('/admin/complaints'), {open} = useUI();
  return <Card><Filters list={list} fields={[select('status','الحالة',{'':'الكل',...complaintStatuses})]}/><Status resource={list}/>
    <Table id="complaints-table-body" rowKey="complaint_id" rows={list.rows} columns={[
      ['الشكوى','complaint_id'],['الرحلة','ride_id'],['المبلغ',c => <Private>{c.reporter_name}</Private>],['الشكوى',c => <><b>{c.subject}</b><p>{c.description}</p></>],
      ['الحالة / القرار',c => <><Badge value={complaintStatuses[c.status] || c.status}/><p>{c.resolution_notes}</p></>],
      ['الإجراء',c => !['resolved','rejected'].includes(c.status) && <Button data-action="resolve" onClick={() => open({
        title:`معالجة الشكوى #${c.complaint_id}`,body:<ComplaintDecision complaint={c} onRefresh={list.reload}/>
      })}>معالجة</Button>]
    ]}/><Pagination list={list}/></Card>;
}
function LostItems() {
  const list = useList('/admin/lost-items'), act = useAction();
  const states = {reported:'مبلغ عنه',driver_contacted:'تم التواصل مع السائق',found:'تم العثور عليه',returned:'تم التسليم لصاحبه',not_found:'تعذر العثور',closed:'مغلق'};
  return <Card><Filters list={list} fields={[select('status','حالة البلاغ',{'':'الكل',...states})]}/><Status resource={list}/>
    <Table id="lost-items-table-body" rowKey="lost_item_id" rows={list.rows} columns={[
      ['البلاغ','lost_item_id'],['الرحلة','ride_id'],['المبلغ',i => <Private>{i.reporter_name}</Private>],['وصف الغرض','item_description'],['التواصل',i => <Private>{i.contact_phone}</Private>],
      ['الحالة / المتابعة',i => <><Badge value={i.status}/><p>{i.admin_notes}</p></>],
      ['الإجراء',i => !['returned','closed'].includes(i.status) && <Button data-action="update" onClick={() => act({title:`متابعة المفقودات #${i.lost_item_id}`,path:`/admin/lost-items/${i.lost_item_id}`,refresh:list.reload,
        fields:[select('status','الحالة الجديدة',states,{value:i.status}),note('admin_notes','ملاحظات جديدة؛ عند التسليم وثّق واقعة الاستلام (10 أحرف على الأقل)')],
        body:v => { if (v.status === 'returned' && (v.admin_notes.length < 10 || v.admin_notes === i.admin_notes)) throw new Error('دوّن واقعة تسليم جديدة من 10 أحرف على الأقل'); return v; }
      })}>تحديث الحالة</Button>]
    ]}/><Pagination list={list}/></Card>;
}
export default function Safety() {
  return <><Title>السلامة والطوارئ والمفقودات</Title><Tabs tabs={[{id:'sos',label:'نداءات SOS',permission:'sos.manage',content:<Sos/>},{id:'complaints',label:'الشكاوى',permission:'complaints.manage',content:<Complaints/>},{id:'lost',label:'المفقودات والتسليم',permission:'lost_items.manage',content:<LostItems/>}]}/></>;
}
