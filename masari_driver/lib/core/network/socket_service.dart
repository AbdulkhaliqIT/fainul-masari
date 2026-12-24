import 'dart:async';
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
  String? _socketToken;
  int? _activeRideRoomId;
  bool _joinOnline = false;
  final RxBool isConnected = false.obs;
  final RxInt onboardingRevision = 0.obs;
  void Function(Map<String, dynamic> data)? onOnboardingNotification;

  void Function(Map<String, dynamic> data)? onNewRideRequest;
  void Function(Map<String, dynamic> data)? onRideRequestTaken;
  void Function(Map<String, dynamic> data)? onRideRequestCancelled;
  void Function(Map<String, dynamic> data)? onRideStatusUpdated;
  void Function(Map<String, dynamic> data)? onRideUpdated;
  void Function(Map<String, dynamic> data)? onRideCancelled;
  void Function(Map<String, dynamic> data)? onDriverNearPickup;
  void Function(Map<String, dynamic> data)? onDriverNearDropoff;

  bool get connected => _socket?.connected ?? false;

  /// تهيئة الاتصال بخادم Socket.IO مع تمرير Access Token عبر auth
  Future<void> connect({bool joinOnlineOnConnect = false}) async {
    if (joinOnlineOnConnect) _joinOnline = true;
    final prefs = await SharedPreferences.getInstance();
    final accessToken = prefs.getString(StorageKeys.accessToken);
    if (accessToken == null || accessToken.isEmpty) {
      return;
    }

    if (_socket != null && _socketToken == accessToken) {
      if (_socket!.connected) {
        isConnected.value = true;
        if (joinOnlineOnConnect) {
          joinDriversOnline();
        }
        return;
      }
      _socket!.connect();
      return;
    }
    if (_socket != null) {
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
      if (_joinOnline) {
        joinDriversOnline();
      }
      if (_activeRideRoomId != null) {
        socket.emit('ride:join', {'ride_id': _activeRideRoomId});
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

    socket.on('ride_updated', (payload) {
      if (payload is Map) {
        onRideUpdated?.call(Map<String, dynamic>.from(payload));
      }
    });

    socket.on('ride_cancelled', (payload) {
      if (payload is Map) {
        onRideCancelled?.call(Map<String, dynamic>.from(payload));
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
    socket.on('notification:new', (payload) {
      if (payload is Map && payload['data'] is Map &&
          payload['data']['kind'] == 'driver_onboarding') {
        onboardingRevision.value++;
        onOnboardingNotification?.call(Map<String, dynamic>.from(payload['data'] as Map));
      }
    });

    _socket = socket;
    _socketToken = accessToken;
  }

  /// إغلاق الاتصال وتفريغ الموارد (عند تسجيل الخروج)
  void disconnect() {
    _socketToken = null;
    _activeRideRoomId = null;
    _joinOnline = false;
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
    _joinOnline = true;
    _socket?.emit('driver:availability:join', const <String, dynamic>{});
  }

  /// مغادرة السائق لغرفة السائقين المتاحين (drivers:online)
  void leaveDriversOnline() {
    _joinOnline = false;
    _socket?.emit('driver:availability:leave', const <String, dynamic>{});
  }

  /// الانضمام لغرفة رحلة محددة (`ride_<rideId>`)
  void joinRideRoom(int rideId) {
    if (_activeRideRoomId != rideId) clearActiveRideRoom();
    _activeRideRoomId = rideId;
    _socket?.emit('ride:join', {'ride_id': rideId});
  }

  void clearActiveRideRoom() {
    if (_activeRideRoomId != null && connected) {
      _socket!.emit('ride:leave', {'ride_id': _activeRideRoomId});
    }
    _activeRideRoomId = null;
  }

  /// بث موقع السائق اللحظي عبر Socket.IO (`driver:location_update`) — يدعم وجود أو غياب rideId
  Future<bool> sendDriverLocation({
    required DateTime observedAt,
    int? rideId,
    required double latitude,
    required double longitude,
    required double heading,
    double speedKmh = 0,
  }) async {
    if (_socket == null || !_socket!.connected) return false;
    final payload = <String, dynamic>{
      'lat': latitude,
      'lng': longitude,
      'latitude': latitude,
      'longitude': longitude,
      'heading': heading,
      'speed': speedKmh,
      'speed_kmh': speedKmh,
      'observed_at': observedAt.toUtc().toIso8601String(),
    };
    if (rideId != null && rideId > 0) {
      payload['ride_id'] = rideId;
    }
    final ack = Completer<bool>();
    _socket!.emitWithAck('driver:location_update', payload, ack: (response) {
      if (!ack.isCompleted) {
        ack.complete(response is Map && response['success'] == true);
      }
    });
    return ack.future.timeout(const Duration(seconds: 4), onTimeout: () => false);
  }
}
