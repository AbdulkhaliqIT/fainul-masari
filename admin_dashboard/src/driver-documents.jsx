import React, {useEffect, useRef, useState} from 'react';
import {Badge, Button, Private, can, date, request} from './shared';

export const documentTypes = {driving_license:'رخصة قيادة',identity_card:'بطاقة هوية',car_registration:'ملكية المركبة',insurance:'تأمين'};
export const documentStatuses = {pending:'معلّقة',approved:'معتمدة',rejected:'مرفوضة'};
const adenDate = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Aden',year:'numeric',month:'2-digit',day:'2-digit'});
export const documentExpiry = value => value ? adenDate.format(new Date(value)) : 'غير محدد';

function attachmentUrl(value) {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value,window.location.origin);
    const permitted = url.protocol === 'https:' || (url.protocol === 'http:' && url.origin === window.location.origin);
    return !url.username && !url.password && permitted
      ? url : null;
  } catch {
    return null;
  }
}

function DocumentAttachment({url,type}) {
  const [status,setStatus] = useState('loading'), [attempt,setAttempt] = useState(0);
  const attachment = attachmentUrl(url);
  if (!attachment) return <p role="status">رابط المرفق غير متاح للعرض.</p>;
  const pdf = attachment.pathname.toLowerCase().endsWith('.pdf');
  return <div className="space-y-2">
    {pdf ? <p>افتح ملف PDF لمعاينة المرفق.</p> : <>
      {status === 'loading' && <p role="status">جارٍ تحميل صورة الوثيقة…</p>}
      {status === 'error' && <div className="space-y-2">
        <p id="document-attachment-error" role="alert" className="text-red-600">تعذّر تحميل صورة الوثيقة. بيانات الوثيقة ما زالت متاحة.</p>
        <Button data-action="retry-document-image" onClick={() => {setStatus('loading'); setAttempt(value => value + 1);}}>إعادة محاولة تحميل الصورة</Button>
      </div>}
      <img key={attempt} src={attachment.href} alt={`مرفق ${type}`} referrerPolicy="no-referrer"
        className={status === 'ready' ? 'max-h-64 max-w-full rounded-lg border object-contain' : 'hidden'}
        onLoad={() => setStatus('ready')} onError={() => setStatus('error')}/>
    </>}
    <a href={attachment.href} target="_blank" rel="noopener noreferrer" className="text-blue-700 dark:text-blue-300 underline">فتح المرفق في تبويب جديد</a>
  </div>;
}

const attachmentExtensions = {'image/png':'png','image/jpeg':'jpg','application/pdf':'pdf'};

function StoredAttachment({documentId,type}) {
  const [result,setResult] = useState({kind:'loading'}), [attempt,setAttempt] = useState(0);
  const [expanded,setExpanded] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl;
    (async () => {
      try {
        const response = await API.getAttachment(`/admin/documents/${documentId}/attachment`,controller.signal);
        if (controller.signal.aborted) return;
        const mime = response.data?.type;
        if (!response.success || !Object.hasOwn(attachmentExtensions,mime)) {
          setResult({kind:'error',denied:response.status === 403});
          return;
        }
        objectUrl = URL.createObjectURL(response.data);
        setResult({kind:'ready',url:objectUrl,mime});
      } catch {
        if (!controller.signal.aborted) setResult({kind:'error'});
      }
    })();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  },[documentId,attempt]);
  if (result.kind === 'loading') return <p role="status">جارٍ تحميل المرفق…</p>;
  if (result.kind === 'error') return <div className="space-y-2">
    <p id="document-attachment-error" role="alert" className="text-red-600">
      {result.denied ? 'تتطلب قراءة المرفق صلاحية مراجعة الوثائق.' : 'تعذّر تحميل مرفق الوثيقة. بيانات الوثيقة ما زالت متاحة.'}
    </p>
    <Button data-action="retry-document-image" onClick={() => {setResult({kind:'loading'}); setAttempt(value => value + 1);}}>
      إعادة المحاولة
    </Button>
  </div>;
  const pdf = result.mime === 'application/pdf';
  return <div className="space-y-2">
    {!pdf && <>
      <div className={expanded ? 'max-h-[70vh] overflow-auto' : ''}>
        <img src={result.url} alt={`مرفق ${type}`} className={expanded ? 'max-w-none rounded-lg border' : 'max-h-64 max-w-full rounded-lg border object-contain'}
          onError={() => setResult({kind:'error'})}/>
      </div>
      <Button aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>{expanded ? 'تصغير الصورة' : 'تكبير الصورة'}</Button>
    </>}
    <a href={result.url} download={`driver-document-${documentId}.${attachmentExtensions[result.mime]}`}
      className="text-blue-700 dark:text-blue-300 underline">{pdf ? 'تنزيل ملف PDF' : 'تنزيل صورة الوثيقة'}</a>
  </div>;
}

export default function DriverDocument({record,driverName,onReviewed}) {
  const [reviewed,setReviewed] = useState(null);
  const document = reviewed && (!record.verified_at ||
    new Date(reviewed.verified_at) > new Date(record.verified_at)) ? reviewed : record;
  const [decision,setDecision] = useState(null), [reason,setReason] = useState('');
  const [reasonError,setReasonError] = useState(''), [error,setError] = useState(''), [busy,setBusy] = useState(false);
  const locked = useRef(false);
  const type = documentTypes[document.document_type] || document.document_type;
  const choosingRejection = decision === 'rejected';
  const canReview = can('documents.review');
  const historical = record.is_current === false;
  const stored = document.file_url === `/api/v1/admin/documents/${document.document_id}/attachment`;

  const selectDecision = value => {
    setDecision(value);
    setReason('');
    setReasonError('');
    setError('');
  };
  const save = async event => {
    event.preventDefault();
    if (locked.current || historical || !decision || decision === document.verification_status) return;
    const cleanReason = reason.trim();
    if (choosingRejection && !cleanReason) {
      setReasonError('اكتب سبب رفض الوثيقة قبل الحفظ.');
      return;
    }
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      const response = await request('patch',`/admin/documents/${document.document_id}/review`,{
        verification_status:decision,
        ...(choosingRejection ? {rejection_reason:cleanReason} : {})
      });
      setReviewed(response.data);
      selectDecision(null);
      onReviewed();
    } catch (failure) {
      setError(failure.code === 'NETWORK_ERROR' ? 'تعذّر تأكيد الحفظ. أعد فتح الوثيقة للتحقق من القرار.' : failure.message);
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };

  return <section data-document-id={document.document_id} className="space-y-4 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
    <h3 className="font-bold">الوثيقة #{document.document_id} — {type}</h3>
    <dl className="grid sm:grid-cols-2 gap-2 text-sm">
      <div><dt className="font-semibold">صاحب الوثيقة</dt><dd>السائق #{document.driver_id} · <Private>{driverName}</Private></dd></div>
      <div><dt className="font-semibold">حالة الوثيقة</dt><dd data-document-status={document.verification_status}><Badge value={documentStatuses[document.verification_status] || document.verification_status}/></dd></div>
      <div><dt className="font-semibold">رقم الوثيقة</dt><dd><Private>{document.document_number}</Private></dd></div>
      <div><dt className="font-semibold">تاريخ الانتهاء</dt><dd>{documentExpiry(document.expiry_date)}</dd></div>
      {document.verified_at && <div><dt className="font-semibold">المراجع ووقت القرار</dt><dd>#{document.verified_by} <Private>{document.verifier_name}</Private> · <time dateTime={document.verified_at}>{date(document.verified_at)}</time></dd></div>}
      {document.rejection_reason && <div><dt className="font-semibold">سبب الرفض</dt><dd data-document-rejection className="whitespace-pre-wrap break-words">{document.rejection_reason}</dd></div>}
    </dl>
    {canReview ? stored
      ? <StoredAttachment key={document.document_id} documentId={document.document_id} type={type}/>
      : <DocumentAttachment key={document.file_url} url={document.file_url} type={type}/>
      : <p>قراءة المرفق تتطلب صلاحية مراجعة الوثائق.</p>}
    <p className="text-sm text-gray-600 dark:text-gray-300">حالة اعتماد السائق تُدار بإجراء مستقل في تبويب السائقين.</p>
    {historical && <p role="status">نسخة سابقة محفوظة للتدقيق. افتح النسخة الحالية لاتخاذ قرار جديد.</p>}
    {canReview && !historical && <div className="flex flex-wrap gap-2">
      <Button data-action="approved" disabled={busy || document.verification_status === 'approved'} onClick={() => selectDecision('approved')}>اعتماد الوثيقة</Button>
      <Button data-action="rejected" disabled={busy || document.verification_status === 'rejected'} onClick={() => selectDecision('rejected')}>رفض الوثيقة</Button>
    </div>}
    {!historical && decision && <form id="document-review-form" noValidate onSubmit={save} className="space-y-3">
      {choosingRejection ? <label className="block text-sm space-y-1">
        <span>سبب رفض الوثيقة (إلزامي)</span>
        <textarea name="rejection_reason" rows={3} required value={reason} readOnly={busy} className="modal-field-input w-full"
          aria-invalid={!!reasonError} aria-describedby={reasonError ? 'document-rejection-error' : undefined}
          onChange={event => {setReason(event.target.value); setReasonError('');}}/>
        {reasonError && <span id="document-rejection-error" role="alert" className="block text-red-600">{reasonError}</span>}
      </label> : <p>تأكيد اعتماد الوثيقة #{document.document_id}.</p>}
      {error && <p role="alert" className="text-red-600">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" primary disabled={busy}>{busy ? 'جارٍ حفظ القرار…' : 'حفظ القرار'}</Button>
        <Button disabled={busy} onClick={() => selectDecision(null)}>إلغاء القرار</Button>
      </div>
    </form>}
    {reviewed && !decision && <p role="status">حُفظ قرار مراجعة الوثيقة.</p>}
  </section>;
}
