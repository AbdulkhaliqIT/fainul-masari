import 'dart:ui' as ui;

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/painting.dart';
import 'package:flutter_map/flutter_map.dart';

import 'tile_disk_cache_stub.dart'
    if (dart.library.io) 'tile_disk_cache_io.dart';

/// مزود بلاطات خريطة مع تخزين مؤقت مزدوج (الذاكرة + القرص المحلي على الجهاز)
/// يضبط User-Agent باسم com.masari.driver وفق سياسة OpenStreetMap
class CachedOsmTileProvider extends TileProvider {
  static const String userAgent = 'com.masari.driver';

  static final Dio _dio = Dio(
    BaseOptions(
      connectTimeout: const Duration(seconds: 10),
      receiveTimeout: const Duration(seconds: 12),
      responseType: ResponseType.bytes,
      headers: const {
        'User-Agent': userAgent,
        'Accept': 'image/png,image/*;q=0.9,*/*;q=0.8',
      },
    ),
  );

  // ذاكرة مؤقتة سريعة (حتى 250 بلاطة) لعدم إعادة التحميل أثناء التكبير والتصغير
  static final Map<String, Uint8List> _memoryCache = <String, Uint8List>{};
  static const int _maxMemoryTiles = 250;

  final String styleKey;

  CachedOsmTileProvider({this.styleKey = 'osm'});

  @override
  ImageProvider getImage(TileCoordinates coordinates, TileLayer options) {
    final url = getTileUrl(coordinates, options);
    final cacheKey = '${styleKey}_${coordinates.z}_${coordinates.x}_${coordinates.y}';
    return _CachedTileImageProvider(url: url, cacheKey: cacheKey);
  }

  static void _putMemory(String key, Uint8List bytes) {
    if (_memoryCache.length >= _maxMemoryTiles) {
      _memoryCache.remove(_memoryCache.keys.first);
    }
    _memoryCache[key] = bytes;
  }

  static Future<Uint8List> _loadTileBytes(String url, String cacheKey) async {
    final mem = _memoryCache[cacheKey];
    if (mem != null && mem.isNotEmpty) {
      return mem;
    }

    final disk = await readTileFromDisk(cacheKey);
    if (disk != null && disk.isNotEmpty) {
      _putMemory(cacheKey, disk);
      return disk;
    }

    final response = await _dio.get<List<int>>(url);
    final raw = response.data;
    if (raw == null || raw.isEmpty) {
      throw Exception('Empty map tile response for $url');
    }
    final bytes = Uint8List.fromList(raw);
    _putMemory(cacheKey, bytes);
    // حفظ غير متزامن على القرص دون إبطاء عرض البلاطة
    writeTileToDisk(cacheKey, bytes);
    return bytes;
  }
}

class _CachedTileImageProvider
    extends ImageProvider<_CachedTileImageProvider> {
  final String url;
  final String cacheKey;

  const _CachedTileImageProvider({
    required this.url,
    required this.cacheKey,
  });

  @override
  Future<_CachedTileImageProvider> obtainKey(ImageConfiguration configuration) {
    return SynchronousFuture<_CachedTileImageProvider>(this);
  }

  @override
  ImageStreamCompleter loadImage(
    _CachedTileImageProvider key,
    ImageDecoderCallback decode,
  ) {
    return MultiFrameImageStreamCompleter(
      codec: _loadAsync(key, decode),
      scale: 1.0,
      debugLabel: key.url,
    );
  }

  Future<ui.Codec> _loadAsync(
    _CachedTileImageProvider key,
    ImageDecoderCallback decode,
  ) async {
    final bytes = await CachedOsmTileProvider._loadTileBytes(
      key.url,
      key.cacheKey,
    );
    final buffer = await ui.ImmutableBuffer.fromUint8List(bytes);
    return decode(buffer);
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is _CachedTileImageProvider && other.cacheKey == cacheKey;
  }

  @override
  int get hashCode => cacheKey.hashCode;
}
