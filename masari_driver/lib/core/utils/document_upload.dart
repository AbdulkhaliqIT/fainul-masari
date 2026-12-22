import 'dart:typed_data';

/// The same decoded byte limit and signatures used by the Express endpoint.
const maxDocumentBytes = 4 * 1024 * 1024;

String? documentContentType(Uint8List bytes) {
  bool startsWith(List<int> signature) =>
      bytes.length >= signature.length &&
      Iterable<int>.generate(signature.length).every((i) => bytes[i] == signature[i]);
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return 'image/png';
  }
  if (startsWith([0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith([0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf';
  return null;
}

class DocumentUpload {
  final String name;
  final Uint8List bytes;
  final String contentType;

  DocumentUpload({required this.name, required this.bytes})
      : contentType = documentContentType(bytes) ?? '' {
    if (bytes.isEmpty || bytes.length > maxDocumentBytes) {
      throw const FormatException('حجم الوثيقة يجب ألا يتجاوز 4 ميغابايت.');
    }
    final expected = switch (name.split('.').last.toLowerCase()) {
      'png' => 'image/png',
      'jpg' || 'jpeg' => 'image/jpeg',
      'pdf' => 'application/pdf',
      _ => null,
    };
    if (contentType.isEmpty || expected != contentType) {
      throw const FormatException('اختر وثيقة PNG أو JPEG أو PDF مطابقة لمحتواها.');
    }
  }

  bool get isPdf => contentType == 'application/pdf';
  String get size => '${(bytes.length / 1024).toStringAsFixed(1)} كيلوبايت';
}
