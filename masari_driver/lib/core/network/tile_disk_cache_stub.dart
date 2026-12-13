import 'dart:typed_data';

/// واجهة تخزين بلاطات الخريطة على الجهاز (للمتصفح: تخزين بالذاكرة فقط)
Future<Uint8List?> readTileFromDisk(String cacheKey) async => null;

Future<void> writeTileToDisk(String cacheKey, Uint8List bytes) async {}
