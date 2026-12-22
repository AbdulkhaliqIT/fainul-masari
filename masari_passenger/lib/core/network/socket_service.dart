import 'package:flutter/foundation.dart';
import 'package:get/get.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

import '../constants/api_endpoints.dart';

/// خدمة Socket.IO للعميل (الراكب): قبول الرحلة، تحديث الحالة، تتبع موقع السائق لحظياً، وتنبيهات الاقتراب
class SocketService {
  SocketService._internal();

  static final SocketService _instance = SocketService._internal();

  factory SocketService() => _instance;

  io.Socket? _socket;
  final RxBool isConnected = false.obs;
  int? _activeRideRoomId;

  void Function(Map<String, dynamic> data)? onRideAccepted;
  void Function(Map<String, dynamic> data)? onRideStatusUpdated;
  void Function(Map<String, dynamic> data)? onDriverLocationUpdate;
  void Function(Map<String, dynamic> data)? onDriverNearPickup;
  void Function(Map<String, dynamic> data)? onDriverNearDropoff;
  void Function(Map<String, dynamic> data)? onDriverArrivedNearby;

  Future<void> connect() async {
    final prefs = await SharedPreferences.getInstance();
    final accessToken = prefs.getString(StorageKeys.accessToken);
    if (accessToken == null || accessToken.isEmpty) return;

    if (_socket != null) {
      if (_socket!.connected) {
        isConnected.value = true;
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
      debugPrint('Passenger SocketService: connected (${socket.id})');
      if (_activeRideRoomId != null) {
        socket.emit('ride:join', {'ride_id': _activeRideRoomId});
      }
    });

    socket.onDisconnect((_) {
      isConnected.value = false;
      debugPrint('Passenger SocketService: disconnected');
    });

    socket.onConnectError((err) {
      isConnected.value = false;
      debugPrint('Passenger SocketService: connect error -> $err');
    });

    socket.on('ride:accepted', (payload) {
      if (payload is Map) {
        onRideAccepted?.call(Map<String, dynamic>.from(payload));
      }
    });

    socket.on('ride:status:updated', (payload) {
      if (payload is Map) {
        onRideStatusUpdated?.call(Map<String, dynamic>.from(payload));
      }
    });

    socket.on('driver_location_changed', (payload) {
      if (payload is Map) {
        onDriverLocationUpdate?.call(Map<String, dynamic>.from(payload));
      }
    });

    socket.on('ride:location:update', (payload) {
      if (payload is Map) {
        onDriverLocationUpdate?.call(Map<String, dynamic>.from(payload));
      }
    });

    socket.on('driver_arrived_nearby', (payload) {
      if (payload is Map) {
        onDriverArrivedNearby?.call(Map<String, dynamic>.from(payload));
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

  void disconnect() {
    _activeRideRoomId = null;
    if (_socket != null) {
      _socket!.clearListeners();
      _socket!.disconnect();
      _socket!.dispose();
      _socket = null;
    }
    isConnected.value = false;
  }

  /// الانضمام لغرفة الرحلة (`ride_<rideId>`) لاستلام موقع السائق لحظياً
  void joinRideRoom(int rideId) {
    if (_activeRideRoomId != rideId) clearActiveRideRoom();
    _activeRideRoomId = rideId;
    _socket?.emit('ride:join', {'ride_id': rideId});
  }

  void clearActiveRideRoom() {
    if (_activeRideRoomId != null && _socket?.connected == true) {
      _socket!.emit('ride:leave', {'ride_id': _activeRideRoomId});
    }
    _activeRideRoomId = null;
  }

  /// بث موقع الراكب اللحظي للسائق قبل الانطلاق لتسهيل الوصول لنقطة الالتقاء
  void sendPassengerLocation({
    required int rideId,
    required double latitude,
    required double longitude,
  }) {
    if (_socket == null || !_socket!.connected) return;
    _socket!.emit('passenger:location:send', {
      'ride_id': rideId,
      'latitude': latitude,
      'longitude': longitude,
    });
  }
}
