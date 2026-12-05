import React, {useState} from 'react';
import {Badge, Button, Card, Form, Private, Status, Table, Title, date, field, queryString, select, statuses, useResource, useUI} from './shared';

const reportTimeZone = 'Asia/Aden';
const reportDay = new Intl.DateTimeFormat('sv-SE',{timeZone:reportTimeZone,dateStyle:'short'});
const reportTimestamp = new Intl.DateTimeFormat('ar-YE',{timeZone:reportTimeZone,dateStyle:'short',timeStyle:'medium'});
const pageSize = 100;

export default function Reports() {
  const today = reportDay.format(new Date());
  const [filters, setFilters] = useState({from:today,to:today,status:''}), [page,setPage] = useState(1);
  const path = `/admin/reports/rides?${queryString(filters)}`;
  const report = useResource(path), ratings = useResource('/admin/reports/ratings'), ui = useUI();
  const applied = report.data?.filters;
  const isCurrent = applied?.from === filters.from && applied?.to === filters.to && applied?.status === filters.status;
  const data = isCurrent && !report.loading && !report.error ? report.data : null;
  const rows = data?.rows || [];
  const pages = Math.max(1,Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page,pages);
  return <><Title>التقارير والإحصائيات والتقييمات</Title>
    <Card className="mb-5"><h2 className="font-bold mb-3">تقرير الرحلات حسب تاريخ الإنشاء والحالة</h2>
      <p className="mb-3 text-sm">الفترة بتوقيت عدن. يجمع التقرير الأجرة النهائية بالريال للرحلات المطابقة التي سُجلت لها أجرة.</p>
      <Form id="report-form" fields={[field('from','من',{type:'date',value:today}),field('to','إلى',{type:'date',value:today}),select('status','الحالة',{'':'الكل',...statuses},{required:false})]} submitText="إصدار التقرير" onSubmit={v => {
        if (v.from > v.to) throw new Error('تاريخ البداية بعد النهاية');
        setFilters(v); setPage(1); report.reload();
      }}/>
      <Status resource={report}/>
      {data && <p id="report-status-line" className="my-3">الفترة: {applied.from} إلى {applied.to} — الحالة: {statuses[applied.status] || 'الكل'} — عدد الرحلات: {data.total} — مجموع الأجور: {data.total_fare.toFixed(2)} ريال</p>}
      <Button id="export-report" disabled={!data} onClick={async () => {
        const r = await API.downloadCsv(`${path}&format=csv`,`masari-rides-${filters.from}-${filters.to}.csv`);
        ui.notify(r.success ? 'تم تصدير التقرير بنفس الفترة والحالة' : r.error?.message || 'تعذر التصدير');
      }}>تصدير كل الرحلات المطابقة (CSV)</Button>
      {data && <Table id="report-rows" rowKey="ride_id" empty="لا توجد رحلات مطابقة للفترة والحالة المحددتين."
        rows={rows.slice((currentPage-1)*pageSize,currentPage*pageSize)} columns={[
        ['الرحلة',r => `#${r.ride_id}`],['وقت الإنشاء (عدن)',r => reportTimestamp.format(new Date(r.created_at))],['الحالة',r => <Badge value={r.ride_status}/>],
        ['الراكب',r => <Private>{r.passenger_name}</Private>],['السائق',r => <Private>{r.driver_name}</Private>],['اللوحة',r => <Private>{r.plate_number}</Private>],['الأجرة (ريال)',r => r.final_fare ?? '—']
      ]}/>}
      {rows.length > 0 && <div className="flex gap-3 items-center mt-4">
        <Button disabled={currentPage <= 1} onClick={() => setPage(currentPage-1)}>السابق</Button>
        <span>عرض {pageSize} سجل لكل صفحة — صفحة {currentPage} / {pages}</span>
        <Button disabled={currentPage >= pages} onClick={() => setPage(currentPage+1)}>التالي</Button>
      </div>}
    </Card>
    <Card><h2 className="font-bold mb-3">آخر 100 تقييم وأطرافه</h2><Status resource={ratings}/>
      <Table id="ratings-rows" rowKey="rating_id" rows={ratings.data || []} columns={[
        ['الرحلة','ride_id'],['المُقيّم',r => <>#{r.rater_id} <Private>{r.rater_name}</Private></>],['الشخص المُقيّم',r => <>#{r.rated_user_id} <Private>{r.rated_name}</Private></>],
        ['الدرجة',r => `${r.rating_value}/5`],['التعليق','comment'],['التاريخ',r => date(r.created_at)]
      ]}/>
    </Card></>;
}
