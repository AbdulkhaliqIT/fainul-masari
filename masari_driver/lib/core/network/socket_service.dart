import 'package:flutter/foundation.dart';
import 'package:get/get.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

import '../constants/api_endpoints.dart';

/// خدمة الاتصال اللحظي عبر Socket.IO لإشعارات الطلبات وتحديثات الرحلات وبث الموقع
class SocketService {
  SocketService._internal();

  static final SocketService _instance = SocketService._internal();

  factory SocketService() => _instance;

  io.Socket? _socket;
  final RxBool isConnected = false.obs;

  void Function(Map<String, dynamic> data)? onNewRideRequest;
  void Function(Map<String, dynamic> data)? onRideRequestTaken;
  void Function(Map<String, dynamic> data)? onRideRequestCancelled;
  void Function(Map<String, dynamic> data)? onRideStatusUpdated;
  void Function(Map<String, dynamic> data)? onDriverNearPickup;
  void Function(Map<String, dynamic> data)? onDriverNearDropoff;

  bool get connected => _socket?.connected ?? false;

  /// تهيئة الاتصال بخادم Socket.IO مع تمرير Access Token عبر auth
  Future<void> connect({bool joinOnlineOnConnect = false}) async {
    final prefs = await SharedPreferences.getInstance();
    final accessToken = prefs.getString(StorageKeys.accessToken);
    if (accessToken == null || accessToken.isEmpty) {
      return;
    }

    if (_socket != null) {
      if (_socket!.connected) {
        isConnected.value = true;
        if (joinOnlineOnConnect) {
          joinDriversOnline();
        }
        return;
      }
      _socket!.dispose();
      _socket = null;
    }

    final options = io.OptionBuilder()
        .setTransports(['websocket', 'polling'])
        .setAuth({'token': accessToken})
        .enableReconnection()
        .setReconnectionAttempts(10)
        .setReconnectionDelay(2000)
        .build();

    final socket = io.io(ApiEndpoints.socketUrl, options);

    socket.onConnect((_) {
      isConnected.value = true;
      debugPrint('SocketService: connected (${socket.id})');
      if (joinOnlineOnConnect) {
        joinDriversOnline();
      }
    });

    socket.onDisconnect((_) {
      isConnected.value = false;
      debugPrint('SocketService: disconnected');
    });

    socket.onConnectError((err) {
      isConnected.value = false;
      debugPrint('SocketService: connect error -> $err');
    });

    // الاستماع لأحداث الرحلات
    socket.on('ride:request:new', (payload) {
      if (payload is Map) {
        onNewRideRequest?.call(Map<String, dynamic>.from(payload));
      }
    });

    socket.on('ride:request:taken', (payload) {
      if (payload is Map) {
        onRideRequestTaken?.call(Map<String, dynamic>.from(payload));
      }
    });

    socket.on('ride:request:cancelled', (payload) {
      if (payload is Map) {
        onRideRequestCancelled?.call(Map<String, dynamic>.from(payload));
      }
    });

    socket.on('ride:status:updated', (payload) {
      if (payload is Map) {
        onRideStatusUpdated?.call(Map<String, dynamic>.from(payload));
      }
    });

    socket.on('driver_near_pickup', (payload) {
      if (payload is Map) {
        onDriverNearPickup?.call(Map<String, dynamic>.from(payload));
      }
    });

    socket.on('driver_near_dropoff', (payload) {
      if (payload is Map) {
        onDriverNearDropoff?.call(Map<String, dynamic>.from(payload));
      }
    });

    _socket = socket;
  }

  /// إغلاق الاتصال وتفريغ الموارد (عند تسجيل الخروج)
  void disconnect() {
    if (_socket != null) {
      _socket!.clearListeners();
      _socket!.disconnect();
      _socket!.dispose();
      _socket = null;
    }
    isConnected.value = false;
  }

  /// انضمام السائق لغرفة السائقين المتاحين (drivers:online)
  void joinDriversOnline() {
    _socket?.emit('driver:availability:join', const <String, dynamic>{});
  }

  /// مغادرة السائق لغرفة السائقين المتاحين (drivers:online)
  void leaveDriversOnline() {
    _socket?.emit('driver:availability:leave', const <String, dynamic>{});
  }

  /// الانضمام لغرفة رحلة محددة (`ride:<rideId>`)
  void joinRideRoom(int rideId) {
    _socket?.emit('ride:join', {'ride_id': rideId});
  }

  /// بث موقع السائق اللحظي أثناء الرحلة النشطة
  void sendDriverLocation({
    required int rideId,
    required double latitude,
    required double longitude,
    required double heading,
    double speedKmh = 35,
  }) {
    if (_socket == null || !_socket!.connected) return;
    _socket!.emit('driver:location:send', {
      'ride_id': rideId,
      'latitude': latitude,
      'longitude': longitude,
      'heading': heading,
      'speed_kmh': speedKmh,
    });
  }
}
