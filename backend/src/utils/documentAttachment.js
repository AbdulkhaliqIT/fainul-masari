const AppError = require('./AppError');

const maxAttachmentBytes = 4 * 1024 * 1024;
const signatures = {
  'image/png': Buffer.from('89504e470d0a1a0a', 'hex'),
  'image/jpeg': Buffer.from('ffd8ff', 'hex'),
  'application/pdf': Buffer.from('%PDF-', 'ascii')
};

const decodeDocumentAttachment = ({ file_base64: fileBase64, content_type: contentType }) => {
  const encoded = fileBase64.trim();
  if (encoded.length > Math.ceil(maxAttachmentBytes / 3) * 4) {
    throw new AppError('حجم مرفق الوثيقة يتجاوز 4 ميغابايت', 413, 'DOCUMENT_ATTACHMENT_TOO_LARGE');
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 !== 0) {
    throw new AppError('ترميز ملف الوثيقة غير صالح', 400, 'INVALID_DOCUMENT_ATTACHMENT');
  }
  const content = Buffer.from(encoded, 'base64');
  if (content.length > maxAttachmentBytes) {
    throw new AppError('حجم مرفق الوثيقة يتجاوز 4 ميغابايت', 413, 'DOCUMENT_ATTACHMENT_TOO_LARGE');
  }
  const mime = contentType.trim();
  const signature = Object.hasOwn(signatures, mime) ? signatures[mime] : null;
  if (!signature || !content.subarray(0, signature.length).equals(signature)) {
    throw new AppError('نوع المرفق غير مطابق لمحتواه. الأنواع المدعومة PNG وJPEG وPDF', 400, 'INVALID_DOCUMENT_ATTACHMENT');
  }
  return { content, contentType: mime };
};

module.exports = { decodeDocumentAttachment };
