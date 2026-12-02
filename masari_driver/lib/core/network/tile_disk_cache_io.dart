import 'dart:io';
import 'dart:typed_data';

import 'package:path_provider/path_provider.dart';

Directory? _tileCacheDir;

Future<Directory?> _ensureCacheDir() async {
  if (_tileCacheDir != null) return _tileCacheDir;
  try {
    final temp = await getTemporaryDirectory();
    final dir = Directory('${temp.path}${Platform.pathSeparator}masari_map_tiles');
    if (!await dir.exists()) {
      await dir.create(recursive: true);
    }
    _tileCacheDir = dir;
    return dir;
  } catch (_) {
    return null;
  }
}

/// قراءة بلاطة الخريطة من التخزين المحلي على الجهاز (Android / LDPlayer / iOS / Desktop)
Future<Uint8List?> readTileFromDisk(String cacheKey) async {
  try {
    final dir = await _ensureCacheDir();
    if (dir == null) return null;
    final file = File('${dir.path}${Platform.pathSeparator}$cacheKey.png');
    if (await file.exists()) {
      return await file.readAsBytes();
    }
  } catch (_) {}
  return null;
}

/// حفظ بلاطة الخريطة على الجهاز لتقليل استهلاك الإنترنت والعمل بسلاسة في المناطق المزارة
Future<void> writeTileToDisk(String cacheKey, Uint8List bytes) async {
  try {
    final dir = await _ensureCacheDir();
    if (dir == null) return;
    final file = File('${dir.path}${Platform.pathSeparator}$cacheKey.png');
    await file.writeAsBytes(bytes, flush: false);
  } catch (_) {}
}
