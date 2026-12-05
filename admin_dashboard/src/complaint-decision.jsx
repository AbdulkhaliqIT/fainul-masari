import React, {useRef, useState} from 'react';
import {Button, date} from './shared';

export const complaintStatuses = {open:'مفتوحة',under_review:'قيد التحقيق',resolved:'محلولة',rejected:'مرفوضة'};
const noteOf = complaint => complaint.resolution_notes ?? complaint.admin_response ?? '';

async function withDecisionTimeout(send) {
  const controller = new AbortController();
  let timer;
  const deadline = new Promise(resolve => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(null);
    },10000);
  });
  try {
    return await Promise.race([send(controller.signal),deadline]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function StoredDecision({complaint}) {
  const decidedAt = complaint.resolved_at || (complaint.handled_by ? complaint.updated_at : null);
  return <dl id="complaint-current-record" className="rounded-xl bg-gray-50 dark:bg-slate-800 p-3 space-y-2">
    <div><dt className="font-semibold">الحالة المحفوظة</dt><dd>{complaintStatuses[complaint.status] || complaint.status}</dd></div>
    <div><dt className="font-semibold">الملاحظة المحفوظة</dt><dd className="whitespace-pre-wrap break-words">{noteOf(complaint) || 'لا توجد ملاحظة محفوظة'}</dd></div>
    {decidedAt && <div><dt className="font-semibold">وقت القرار</dt><dd><time dateTime={decidedAt}>{date(decidedAt)}</time></dd></div>}
  </dl>;
}

export default function ComplaintDecision({complaint,onRefresh}) {
  const [draft,setDraft] = useState({status:'resolved',resolution_notes:''});
  const [attempt,setAttempt] = useState(null);
  const [result,setResult] = useState({kind:'editing'});
  const [errors,setErrors] = useState({});
  const busy = useRef(false);
  const id = complaint.complaint_id;
  const editable = result.kind === 'editing' || result.kind === 'retry';
  const canVerify = attempt && !['editing','saving'].includes(result.kind);

  const updateDraft = (field,value) => {
    setDraft(previous => ({...previous,[field]:value}));
    setErrors(previous => ({...previous,[field]:undefined}));
  };

  const save = async event => {
    event.preventDefault();
    if (busy.current || !editable) return;
    busy.current = true;
    const payload = {...draft,resolution_notes:draft.resolution_notes.trim()};
    setAttempt(payload);
    setErrors({});
    setResult({kind:'saving'});
    try {
      const reply = await withDecisionTimeout(signal => API.patch(`/admin/complaints/${id}`,payload,{signal}));
      if (reply?.success && reply.data?.complaint_id === id) {
        setResult({kind:'saved',record:reply.data});
        onRefresh();
      } else if (reply?.status === 400 && Array.isArray(reply.error?.details)) {
        const fields = Object.fromEntries(reply.error.details.map(({field,message}) =>
          [field === 'admin_response' ? 'resolution_notes' : field,message]));
        setErrors(fields);
        setResult({kind:'editing',message:(!fields.status && !fields.resolution_notes) ? reply.error.message : ''});
      } else if (reply?.error?.code && reply.status >= 400 && reply.status < 500 && ![408,409].includes(reply.status)) {
        setResult({kind:'editing',message:reply.error.message});
      } else {
        setResult({kind:'unknown'});
      }
    } finally {
      busy.current = false;
    }
  };

  const verify = async () => {
    if (busy.current || !canVerify) return;
    busy.current = true;
    setResult(previous => ({...previous,kind:'checking'}));
    try {
      const reply = await withDecisionTimeout(signal =>
        API.get(`/admin/complaints?complaint_id=${id}`,{signal,cache:'no-store'}));
      const record = Array.isArray(reply?.data) && reply.success
        ? reply.data.find(item => item.complaint_id === id) : null;
      if (!record) {
        setResult({kind:'unknown',verificationFailed:true});
        return;
      }
      if (record.status === attempt.status && noteOf(record) === attempt.resolution_notes) {
        setResult({kind:'saved',record});
      } else if (record.status === complaint.status && noteOf(record) === noteOf(complaint) &&
                 record.updated_at === complaint.updated_at && record.handled_by === complaint.handled_by) {
        setResult({kind:'retry',record});
      } else {
        setResult({kind:'other',record});
      }
      onRefresh();
    } finally {
      busy.current = false;
    }
  };

  return <form id="modal-form" className="space-y-4" noValidate onSubmit={save}>
    <label className="block text-sm space-y-1">
      <span>القرار</span>
      <select id="modal-field-status" name="status" className="modal-field-input w-full" value={draft.status}
        disabled={!editable} onChange={event => updateDraft('status',event.target.value)}
        aria-invalid={!!errors.status} aria-describedby={errors.status ? 'complaint-status-error' : undefined}>
        <option value="resolved">حل الشكوى</option><option value="rejected">رفض</option><option value="under_review">قيد التحقيق</option>
      </select>
      {errors.status && <span id="complaint-status-error" className="block text-red-600" role="alert">{errors.status}</span>}
    </label>
    <label className="block text-sm space-y-1">
      <span>ملاحظات القرار</span>
      <textarea id="modal-field-resolution_notes" name="resolution_notes" rows={3} className="modal-field-input w-full"
        value={draft.resolution_notes} readOnly={!editable} required={draft.status !== 'under_review'}
        onChange={event => updateDraft('resolution_notes',event.target.value)}
        aria-invalid={!!errors.resolution_notes} aria-describedby={errors.resolution_notes ? 'complaint-notes-error' : undefined}/>
      {errors.resolution_notes && <span id="complaint-notes-error" className="block text-red-600" role="alert">{errors.resolution_notes}</span>}
    </label>
    {result.message && <p role="alert" className="text-red-600">{result.message}</p>}
    {result.kind === 'unknown' && <p id="complaint-save-unknown" role="alert" className="text-amber-700 dark:text-amber-300">
      تعذّر تأكيد حفظ القرار. تحقّق من حالة الشكوى قبل إعادة المحاولة.
      {result.verificationFailed && <span className="block">تعذّرت قراءة حالة الشكوى الآن. أعد التحقق عند عودة الاتصال.</span>}
    </p>}
    {result.kind === 'saved' && <p id="complaint-save-confirmed" role="status">القرار محفوظ في سجل الشكوى.</p>}
    {result.kind === 'retry' && <p id="complaint-save-retry" role="status">الشكوى على حالتها الأصلية. بقيت مسودتك ويمكنك إعادة الحفظ يدويًا.</p>}
    {result.kind === 'other' && <p id="complaint-save-conflict" role="status">تغيّر سجل الشكوى بقرار آخر. راجع الحالة الحالية وأعد فتح الشكوى قبل أي إجراء جديد.</p>}
    {result.record && <StoredDecision complaint={result.record}/>}
    <div className="flex flex-wrap gap-2">
      {(editable || result.kind === 'saving') &&
        <Button type="submit" primary disabled={!editable}>{result.kind === 'saving' ? 'جارٍ حفظ القرار…' : 'حفظ القرار'}</Button>}
      {canVerify && <Button id="verify-complaint-decision" disabled={result.kind === 'checking'} onClick={verify}>
        {result.kind === 'checking' ? 'جارٍ التحقق…' : 'التحقق من حالة القرار'}
      </Button>}
    </div>
  </form>;
}
