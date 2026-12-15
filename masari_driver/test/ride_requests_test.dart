import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get/get.dart';
import 'package:masari_driver/core/constants/api_endpoints.dart';
import 'package:masari_driver/core/network/dio_client.dart';
import 'package:masari_driver/models/driver_user_model.dart';
import 'package:masari_driver/modules/auth/auth_controller.dart';
import 'package:masari_driver/modules/rides/ride_controller.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late RideController controller;
  late Dio dio;
  late HttpClientAdapter originalAdapter;

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    final auth = Get.put(AuthController());
    auth.currentUser.value = DriverUserModel.fromJson({
      'user_id': 3,
      'roles': ['driver'],
      'driver_profile': {
        'approval_status': 'approved',
        'availability_status': 'online',
      },
    });
    controller = RideController();
    dio = DioClient().dio;
    originalAdapter = dio.httpClientAdapter;
  });

  tearDown(() {
    controller.onClose();
    dio.httpClientAdapter = originalAdapter;
    Get.reset();
  });

  test(
    'ride request failures stay distinct from an empty successful list',
    () async {
      final adapter = _RideRequestsAdapter([
        _jsonResponse(200, {'success': true, 'data': null}),
        _jsonResponse(404, {'success': false}),
        _jsonResponse(200, {'success': true, 'data': {}}),
        _jsonResponse(200, {'success': true, 'data': []}),
        _jsonResponse(200, {
          'success': true,
          'data': [
            {'request_id': 37},
          ],
        }),
      ]);
      dio.httpClientAdapter = adapter;
      await controller.fetchAvailableRequests();
      expect(adapter.requests, isEmpty);
      expect(await controller.checkActiveRide(), isNull);
      expect(controller.rideRecoveryState.value, RideRecoveryState.ready);

      for (var index = 0; index < 2; index++) {
        await controller.fetchAvailableRequests();
        expect(
          controller.requestsLoadState.value,
          RideRequestsLoadState.failed,
        );
        expect(controller.availableRequests, isEmpty);
      }

      await controller.fetchAvailableRequests();
      expect(controller.requestsLoadState.value, RideRequestsLoadState.ready);
      expect(controller.availableRequests, isEmpty);

      await controller.fetchAvailableRequests();
      expect(controller.availableRequests.single.requestId, 37);
      expect(
        adapter.requests.skip(1).map((uri) => uri.path),
        List.filled(4, '/api/v1/ride-requests/available'),
      );
      expect(
        ApiEndpoints.acceptRideRequest(
          controller.availableRequests.single.requestId,
        ),
        '/ride-requests/37/accept',
      );
    },
  );

  test('retry restores the active ride assigned to this driver', () async {
    final adapter = _RideRequestsAdapter([
      _jsonResponse(503, {'success': false}),
      _jsonResponse(200, {
        'success': true,
        'data': {
          'ride_id': 81,
          'request_id': 37,
          'driver_id': 3,
          'ride_status': 'in_progress',
        },
      }),
    ]);
    dio.httpClientAdapter = adapter;

    expect(await controller.checkActiveRide(), isNull);
    expect(controller.rideRecoveryState.value, RideRecoveryState.failed);
    expect(controller.activeRide.value, isNull);

    final ride = await controller.checkActiveRide();
    expect(controller.rideRecoveryState.value, RideRecoveryState.ready);
    expect(ride?.rideId, 81);
    expect(ride?.requestId, 37);
    expect(ride?.rideStatus, 'in_progress');
    expect(controller.activeRide.value, same(ride));
    expect(
      adapter.requests.map((uri) => uri.path),
      List.filled(2, '/api/v1/rides/active'),
    );
  });

  test('an incomplete ride response is a recovery failure', () async {
    dio.httpClientAdapter = _RideRequestsAdapter([
      _jsonResponse(200, {
        'success': true,
        'data': {'ride_id': 81, 'request_id': 37, 'driver_id': 3},
      }),
    ]);

    expect(await controller.checkActiveRide(), isNull);
    expect(controller.rideRecoveryState.value, RideRecoveryState.failed);
    expect(controller.activeRide.value, isNull);
  });
}

ResponseBody _jsonResponse(int status, Map<String, dynamic> body) {
  return ResponseBody.fromString(
    jsonEncode(body),
    status,
    headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    },
  );
}

class _RideRequestsAdapter implements HttpClientAdapter {
  _RideRequestsAdapter(this.responses);

  final List<ResponseBody> responses;
  final requests = <Uri>[];

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    expect(options.method, 'GET');
    requests.add(options.uri);
    return responses.removeAt(0);
  }

  @override
  void close({bool force = false}) {}
}
