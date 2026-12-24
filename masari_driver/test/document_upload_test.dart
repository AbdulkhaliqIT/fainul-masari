import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:masari_driver/core/utils/document_upload.dart';
import 'package:masari_driver/models/driver_extra_models.dart';

void main() {
  test('preserves the rejection and distinguishes a superseded document', () {
    final previous = DriverDocumentModel.fromJson({
      'document_id': 12,
      'driver_id': 8,
      'verification_status': 'rejected',
      'is_current': false,
      'rejection_reason': 'صورة غير واضحة',
      'expiry_date': '2031-01-01',
    });
    expect(previous.isCurrent, isFalse);
    expect(previous.rejectionReason, 'صورة غير واضحة');
    expect(previous.expiryDate, '2031-01-01');
    expect(DriverDocumentModel.fromJson({'document_id': 13}).isCurrent, isTrue);
  });

  test('recognizes the PNG, JPEG and PDF signatures', () {
    final png = Uint8List.fromList([137, 80, 78, 71, 13, 10, 26, 10]);
    final jpeg = Uint8List.fromList([255, 216, 255, 224]);
    final pdf = Uint8List.fromList('%PDF-1.7'.codeUnits);
    expect(DocumentUpload(name: 'photo.PNG', bytes: png).contentType, 'image/png');
    expect(DocumentUpload(name: 'photo.jpeg', bytes: jpeg).contentType, 'image/jpeg');
    expect(DocumentUpload(name: 'document.pdf', bytes: pdf).isPdf, isTrue);
    expect(() => DocumentUpload(name: 'photo.jpg', bytes: png), throwsFormatException);
    expect(() => DocumentUpload(name: 'file.pdf', bytes: Uint8List(5)), throwsFormatException);
  });

  test('accepts the decoded 4 MiB limit and rejects larger files', () {
    final bytes = Uint8List(maxDocumentBytes);
    bytes.setAll(0, '%PDF-'.codeUnits);
    expect(DocumentUpload(name: 'at-limit.pdf', bytes: bytes).bytes.length, maxDocumentBytes);
    final tooLarge = Uint8List(maxDocumentBytes + 1);
    tooLarge.setAll(0, '%PDF-'.codeUnits);
    expect(() => DocumentUpload(name: 'large.pdf', bytes: tooLarge), throwsFormatException);
    expect(() => DocumentUpload(name: 'empty.pdf', bytes: Uint8List(0)), throwsFormatException);
  });
}
