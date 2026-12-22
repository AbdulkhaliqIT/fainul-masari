import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:masari_driver/core/utils/document_upload.dart';

void main() {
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
