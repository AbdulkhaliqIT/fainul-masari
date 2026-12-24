import React, {useState} from 'react';
import {Badge, Button, Card, Filters, Form, Json, Pagination, Private, Status, Table, Tabs, Title, can, date, field, note, number, request, select, useAction, useList, useResource, useUI} from './shared';
import {useRideDetails} from './rides';
import DriverDocument, {documentExpiry, documentStatuses, documentTypes} from './driver-documents';

const roles = {super_admin:'مدير عام', users_manager:'مدير المستخدمين', drivers_manager:'مدير السائقين', rides_manager:'مدير الرحلات', reports_viewer:'مستعرض التقارير', passenger:'راكب', driver:'سائق'};
const accountStates = {active:'نشط',suspended:'موقوف',banned:'محظور',pending:'قيد الانتظار'};
const approvals = {pending:'قيد المراجعة',approved:'معتمد',rejected:'مرفوض',suspended:'معلّق'};
const availability = {online:'متاح للعمل',on_trip:'في رحلة',offline:'غير متاح'};

function UserDetails({id}) {
  const profile = useResource(`/admin/users/${id}`);
  const rides = useList('/admin/rides', {passenger_id:id});
  const showRide = useRideDetails(), p = profile.data;
  return <><Status resource={profile}/>{p && <Card>
    <p>الحساب #{p.user_id}: <Private>{p.full_name}</Private> — <Badge value={p.status}/></p>
    <p><Private>{p.phone}</Private> | <Private>{p.email}</Private></p>
    <p>الأدوار: {p.roles?.join('، ')}</p>
  </Card>}<h3 className="font-bold my-4">سجل رحلات الراكب</h3><Status resource={rides}/>
    <Table rows={rides.rows} rowKey="ride_id" columns={[['الرحلة','ride_id'],['الطلب','request_id'],['الحالة',r => <Badge value={r.ride_status}/>],['التاريخ',r => date(r.created_at)],['التفاصيل',r => <Button onClick={() => showRide(r.ride_id)}>فتح</Button>]]}/><Pagination list={rides}/>
  </>;
}
function RoleEditor({user, reload}) {
  const ui = useUI();
  return <Form id="modal-form" onSubmit={async (_, form) => {
    const selected = new FormData(form).getAll('roles');
    if (!selected.length) throw new Error('اختر دوراً واحداً على الأقل');
    await request('put', `/admin/users/${user.user_id}/roles`, {role_codes:selected});
    reload(); ui.close(); ui.notify('حُفظت الأدوار');
  }}>{Object.entries(roles).map(([value,label]) => <label key={value} className="flex gap-2"><input type="checkbox" name="roles" value={value} defaultChecked={user.roles.includes(value)}/>{label}</label>)}</Form>;
}
function UsersTable() {
  const list = useList('/admin/users'), act = useAction(), ui = useUI();
  const create = () => act({title:'إنشاء حساب مستخدم', method:'post', path:'/admin/users', refresh:list.reload, fields:[
    field('full_name','الاسم الكامل',{minLength:3}),field('phone','الهاتف',{minLength:7}),field('email','البريد الإلكتروني',{type:'email'}),
    field('password','كلمة المرور',{type:'password',minLength:8}),select('role_code','الدور',Object.fromEntries(Object.entries(roles).filter(([r]) => r !== 'driver')))
  ]});
  return <Card>{can('users.create') && <Button id="create-user" primary onClick={create}>إنشاء حساب</Button>}
    <Filters id="users-filters" list={list} fields={[field('search','الاسم / الهاتف / البريد'),select('role','الدور',{'':'كل الأدوار',...roles}),select('status','الحالة',{'':'كل الحالات',...accountStates})]}/><Status resource={list}/>
    <Table id="users-table-body" rowKey="user_id" rows={list.rows} columns={[
      ['المعرف','user_id'],['الاسم',u => <Private>{u.full_name}</Private>],['التواصل',u => <><Private>{u.phone}</Private><br/><Private>{u.email}</Private></>],
      ['الأدوار',u => u.roles?.join('، ')],['الحالة',u => <Badge value={u.status}/>],['تاريخ التسجيل',u => date(u.created_at)],
      ['الإجراءات',u => <div className="flex gap-2 flex-wrap">
        <Button data-action="profile" onClick={() => ui.open({title:`حساب المستخدم #${u.user_id}`,body:<UserDetails id={u.user_id}/>})}>الحساب والسجل</Button>
        {can('roles.manage') && <Button data-action="roles" onClick={() => ui.open({title:`أدوار المستخدم #${u.user_id}`,body:<RoleEditor user={u} reload={list.reload}/>})}>الأدوار</Button>}
        {can('users.suspend') && u.user_id !== Auth.getUser()?.user_id && (u.status === 'active' ? ['suspended','banned'] : ['active']).map(status => <Button key={status} data-action={status} onClick={() => act({title:`${accountStates[status]} — حساب #${u.user_id}`,path:`/admin/users/${u.user_id}/status`,body:{status},refresh:list.reload})}>{accountStates[status]}</Button>)}
      </div>]
    ]}/><Pagination list={list}/>
  </Card>;
}
function Roles() {
  const resource = useResource('/admin/roles');
  const rows = Array.isArray(resource.data) ? resource.data : resource.data?.roles || [];
  return <><Status resource={resource}/><div className="grid md:grid-cols-2 gap-4">{rows.map(r => <Card key={r.role_id}><h3 className="font-bold">{r.role_name} ({r.role_code})</h3><p>{r.description}</p><p className="text-sm my-2">{r.permissions?.length || 0} صلاحية</p><div className="flex flex-wrap gap-2">{r.permissions?.map(p => <Badge key={p} value={p}/>)}</div></Card>)}</div></>;
}
export function Users() {
  return <><Title>المستخدمون والأدوار</Title><Tabs tabs={[{id:'users',label:'المستخدمون والركاب',permission:'users.view',content:<UsersTable/>},{id:'roles',label:'مصفوفة الصلاحيات',permission:'roles.manage',content:<Roles/>}]}/></>;
}
function DriverDetails({id, onChanged}) {
  const resource = useResource(`/admin/drivers/${id}`), d = resource.data;
  const [selected,setSelected] = useState(null);
  const {notify} = useUI();
  const [decision, setDecision] = useState(null);
  const saveDecision = async values => {
    await request('patch', decision.path, {...values, ...decision.body});
    setDecision(null);
    resource.reload();
    onChanged();
    notify('تم حفظ القرار وتوثيقه');
  };
  const document = d?.documents?.find(item => item.document_id === selected);
  const latest = (type, vehicleId = null) => d?.documents?.filter(item =>
    item.document_type === type && (item.vehicle_id ?? null) === vehicleId
  ).reduce((current, item) => !current || Number(item.document_id) > Number(current.document_id) ? item : current, null);
  const documentState = item => {
    if (!item) return 'لم تُرفع';
    if (item.verification_status === 'rejected') return 'مرفوضة';
    if (item.expiry_date && documentExpiry(item.expiry_date) <= documentExpiry(Date.now())) return 'منتهية';
    return documentStatuses[item.verification_status];
  };
  const current = d?.documents?.filter(item => item.is_current !== false) || [];
  const missing = [
    ...['driving_license','identity_card'].filter(type => !latest(type)).map(type => documentTypes[type]),
    ...(d?.vehicles || []).flatMap(vehicle => ['car_registration','insurance']
      .filter(type => !latest(type,vehicle.vehicle_id)).map(type => `${documentTypes[type]} #${vehicle.vehicle_id}`))
  ];
  const decisionForm = target => decision?.target === target && <div className="border rounded-lg p-4 space-y-3">
    <h4 className="font-semibold">{decision.title}</h4>
    <Form key={decision.title} id="driver-decision" prefix="driver-" fields={decision.fields}
      submitText="حفظ القرار" onSubmit={saveDecision}>
      <Button onClick={() => setDecision(null)}>إلغاء</Button>
    </Form>
  </div>;
  const vehicleStatuses = {active:'نشطة',inactive:'معطلة',under_maintenance:'صيانة',suspended:'موقوفة'};
  return <><Status resource={resource}/>{d && <div className="space-y-4">
    <div className="flex justify-between items-center gap-3">
      <p className="font-bold"><Private>{d.full_name}</Private> · #{d.user_id}</p>
      <Button onClick={resource.reload} disabled={resource.loading}>تحديث الملف</Button>
    </div>
    <p>الهاتف <Private>{d.phone}</Private> · البريد <Private>{d.email}</Private></p>
    <p>تاريخ التسجيل {date(d.created_at)} · الحساب <Badge value={accountStates[d.account_status] || d.account_status}/></p>
    <p data-driver-approval={d.approval_status}>اعتماد حساب السائق · <Badge value={approvals[d.approval_status] || d.approval_status}/></p>
    {d.approval_reason && <p>سبب القرار: {d.approval_reason}</p>}
    {d.approved_at && <p>آخر قرار اعتماد: <Private>{d.approved_by_name}</Private> · {date(d.approved_at)}</p>}
    <p>التوفر للعمل · {availability[d.availability_status] || d.availability_status}</p>
    <p>الرخصة <Private>{d.license_number}</Private> — انتهاء {documentExpiry(d.license_expiry)}</p>
    {d.realtime_location && <p>آخر موقع معروف: ({d.realtime_location.current_latitude}, {d.realtime_location.current_longitude}) — {date(d.realtime_location.updated_at)}</p>}
    <div className="flex flex-wrap gap-2">
      {Object.keys(approvals).filter(s => s !== 'pending' && s !== d.approval_status &&
        can(s === 'suspended' ? 'drivers.suspend' : 'drivers.approve')).map(s =>
        <Button key={s} data-action={`driver-${s}`} onClick={() => setDecision({
          target:'account', title:`تأكيد قرار الحساب • ${approvals[s]} • السائق #${id}`,
          path:`/admin/drivers/${id}/approval`, body:{approval_status:s}, fields:s === 'rejected' ? [note()] : []
        })}>{{approved:'اعتماد الحساب',rejected:'رفض الحساب',suspended:'تعليق الاعتماد'}[s]}</Button>)}
    </div>
    {decisionForm('account')}
    <div className="rounded-lg border p-3 space-y-2 text-sm" data-review-summary>
      <p>النسخ الحالية · {Object.entries(documentStatuses).map(([key,label]) =>
        <span key={key} className="inline-block mx-1">{label} ({current.filter(item => item.verification_status === key).length})</span>)}</p>
      {!d.vehicles.length && <p>لم تُضف مركبة بعد.</p>}
      {missing.length > 0 && <p>لم تُرفع بعد · {missing.join('، ')}</p>}
      <p>قرار الحساب مستقل عن الوثائق. يتطلب التوفر للعمل اعتماد السائق ومركبة مفعّلة.</p>
    </div>
    <h3 className="font-bold">اكتمال الوثائق الشخصية</h3>
    <p>رخصة القيادة <Badge value={documentState(latest('driving_license'))}/> · الهوية <Badge value={documentState(latest('identity_card'))}/></p>
    <h3 className="font-bold">المركبات والوثائق المرتبطة</h3>
    <Table id="driver-profile-vehicles" rows={d.vehicles} rowKey="vehicle_id" columns={[
      ['المركبة','vehicle_id'],['اللوحة',v => <Private>{v.plate_number}</Private>],['الطراز',v => `${v.make} ${v.model} (${v.manufacture_year})`],
      ['الفئة / اللون / السعة',v => `${v.category_name} / ${v.color} / ${v.capacity}`],['الحالة',v => <Badge value={vehicleStatuses[v.status] || v.status}/>],
      ['الملكية',v => <Badge value={documentState(latest('car_registration',v.vehicle_id))}/>],['التأمين',v => <Badge value={documentState(latest('insurance',v.vehicle_id))}/>],
      ['الإجراء',v => can('vehicles.manage') && <Button data-action="vehicle-status" onClick={() => setDecision({
        target:'vehicle', title:`حالة المركبة #${v.vehicle_id} • ${v.plate_number}`,
        path:`/admin/vehicles/${v.vehicle_id}/status`, fields:[select('status','الحالة',vehicleStatuses,{value:v.status})]
      })}>تغيير الحالة</Button>]
    ]}/>
    {decisionForm('vehicle')}
    <h3 className="font-bold">جميع الوثائق وسجل إعادة التقديم</h3>
    <Table id="driver-profile-documents" rows={[...d.documents].reverse()} rowKey="document_id" columns={[
      ['الوثيقة',item => <>#{item.document_id} {item.is_current === false && <small>نسخة سابقة</small>}</>],['النوع',item => documentTypes[item.document_type] || item.document_type],
      ['المركبة',item => item.vehicle_id || 'شخصية'],['تاريخ الرفع',item => date(item.created_at)],
      ['الانتهاء',item => documentExpiry(item.expiry_date)],
      ['حالة الوثيقة',item => <Badge value={documentStatuses[item.verification_status] || item.verification_status}/>],
      ['سبب الرفض','rejection_reason'],['المرفق',item => <Button data-action="open-document" aria-expanded={selected === item.document_id}
        onClick={() => setSelected(selected === item.document_id ? null : item.document_id)}>فتح الوثيقة</Button>]
    ]}/>
    {document && <DriverDocument key={document.document_id} record={document} driverName={d.full_name} onReviewed={resource.reload}/>}
    <h3 className="font-bold">سجل قرارات الإدارة</h3>
    <Table rows={d.audit_history} rowKey="log_id" columns={[
      ['الوقت',a => date(a.created_at)],['المراجع',a => <Private>{a.admin_name}</Private>],
      ['الإجراء','action_type'],['السجل',a => `${a.target_table} #${a.target_id}`],
      ['الحالة السابقة',a => a.old_data?.verification_status || a.old_data?.approval_status || a.old_data?.status || '—'],
      ['القرار',a => a.new_data?.verification_status || a.new_data?.approval_status || a.new_data?.status || '—'],
      ['السبب',a => a.new_data?.rejection_reason || a.new_data?.reason || '—']
    ]}/>
  </div>}</>;
}
function DriversTable() {
  const list = useList('/admin/drivers'), act = useAction(), ui = useUI();
  return <Card><Filters list={list} fields={[field('search','الاسم أو الهاتف'),select('approval_status','الاعتماد',{'':'الكل',...approvals}),select('availability_status','التوفر للعمل',{'':'الكل',...availability})]}/><Status resource={list}/>
    <Table id="drivers-table-body" rowKey="user_id" rows={list.rows} columns={[
      ['السائق',d => <>#{d.user_id} <Private>{d.full_name}</Private></>],['الرخصة',d => <><Private>{d.license_number}</Private><br/>{String(d.license_expiry).slice(0,10)}</>],
      ['الاعتماد',d => <Badge value={approvals[d.approval_status] || d.approval_status}/>],
      ['التوفر للعمل',d => <span data-availability={d.availability_status}><Badge value={availability[d.availability_status] || d.availability_status}/></span>],
      ['التقييم / الرحلات',d => `${d.rating_avg ?? '—'} / ${d.total_completed_rides}`],
      ['الإجراءات',d => <div className="flex flex-wrap gap-2"><Button data-action="details" onClick={() => ui.open({title:`ملف السائق #${d.user_id}`,body:<DriverDetails id={d.user_id} onChanged={list.reload}/>})}>التفاصيل</Button>
        {Object.keys(approvals).filter(s => s !== 'pending' && s !== d.approval_status && can(s === 'suspended' ? 'drivers.suspend' : 'drivers.approve')).map(s => <Button key={s} data-action={s} onClick={() => act({title:`${approvals[s]} — سائق #${d.user_id}`,path:`/admin/drivers/${d.user_id}/approval`,body:{approval_status:s},fields:s === 'rejected' ? [note()] : [],refresh:list.reload})}>{approvals[s]}</Button>)}</div>]
    ]}/><Pagination list={list}/>
  </Card>;
}
function Documents() {
  const list = useList('/admin/documents'), {open} = useUI();
  return <Card><Filters id="docs-filters" list={list} fields={[number('driver_id','رقم السائق',{min:1}),select('verification_status','حالة المراجعة',{'':'الكل',...documentStatuses}),select('document_type','النوع',{'':'الكل',...documentTypes})]}/><Status resource={list}/>
    <Table id="docs-table-body" rowKey="document_id" rows={list.rows} columns={[
      ['الوثيقة','document_id'],['السائق',d => <>#{d.driver_id} <Private>{d.driver_name}</Private></>],['النوع',d => documentTypes[d.document_type] || d.document_type],['الانتهاء',d => documentExpiry(d.expiry_date)],
      ['المراجعة',d => <><Badge value={documentStatuses[d.verification_status] || d.verification_status}/><p>{d.rejection_reason}</p></>],
      ['الإجراء',d => <Button data-action="open-document" onClick={() => open({
        title:`مراجعة الوثيقة #${d.document_id}`,body:<DriverDocument record={d} driverName={d.driver_name} onReviewed={list.reload}/>
      })}>فتح الوثيقة</Button>]
    ]}/><Pagination list={list}/>
  </Card>;
}
function Vehicles() {
  const list = useList('/admin/vehicles'), act = useAction();
  return <Card><Filters list={list} fields={[field('search','اللوحة أو الماركة'),field('category_code','رمز الفئة'),select('status','الحالة',{'':'الكل',active:'نشطة',inactive:'معطلة',under_maintenance:'صيانة',suspended:'موقوفة'})]}/><Status resource={list}/>
    <Table id="vehicles-table-body" rowKey="vehicle_id" rows={list.rows} columns={[
      ['المركبة','vehicle_id'],['السائق','driver_id'],['اللوحة',v => <Private>{v.plate_number}</Private>],['الطراز',v => `${v.make} ${v.model} (${v.manufacture_year})`],['اللون / السعة',v => `${v.color} / ${v.capacity}`],['الفئة','category_name'],['الحالة',v => <Badge value={v.status}/>],
      ['الإجراء',v => can('vehicles.manage') && <div className="flex gap-2"><Button data-action="edit" onClick={() => act({title:`تعديل المركبة #${v.vehicle_id}`,path:`/admin/vehicles/${v.vehicle_id}`,refresh:list.reload,fields:[field('plate_number','اللوحة'),field('make','الماركة'),field('model','الطراز'),number('manufacture_year','سنة الصنع',{min:1990,max:new Date().getFullYear()+1,step:1}),field('color','اللون'),number('capacity','السعة',{min:1,max:20,step:1})].map(f => ({...f,value:v[f.name]}))})}>تعديل البيانات</Button>
        <Button data-action="status" onClick={() => act({title:`حالة المركبة #${v.vehicle_id}`,path:`/admin/vehicles/${v.vehicle_id}/status`,refresh:list.reload,fields:[select('status','الحالة',{active:'نشطة',inactive:'معطلة',under_maintenance:'صيانة',suspended:'موقوفة'},{value:v.status})]})}>الحالة</Button></div>]
    ]}/><Pagination list={list}/>
  </Card>;
}
export function Drivers() {
  return <><Title>السائقون والأسطول</Title><Tabs tabs={[{id:'drivers',label:'السائقون',permission:'drivers.view',content:<DriversTable/>},{id:'docs',label:'مراجعة الوثائق',permission:'documents.review',content:<Documents/>},{id:'vehicles',label:'المركبات',permission:'vehicles.manage',content:<Vehicles/>}]}/></>;
}
