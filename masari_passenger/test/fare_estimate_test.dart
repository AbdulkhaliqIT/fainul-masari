import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get/get.dart';
import 'package:masari_passenger/core/network/dio_client.dart';
import 'package:masari_passenger/modules/auth/passenger_auth_controller.dart';
import 'package:masari_passenger/modules/rides/passenger_ride_controller.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('shows only the latest backend fare for the selected route', () async {
    SharedPreferences.setMockInitialValues({});
    Get.put(PassengerAuthController());
    final controller = PassengerRideController();
    final dio = DioClient().dio;
    final original = dio.httpClientAdapter;
    final adapter = _FareAdapter();
    dio.httpClientAdapter = adapter;
    addTearDown(() {
      dio.httpClientAdapter = original;
      Get.reset();
    });

    controller.dropoffLat.value = 13.9782;
    controller.dropoffLng.value = 44.1842;
    final oldEstimate = controller.estimateFare();
    await adapter.firstRequested.future;

    controller.dropoffLat.value = 13.9895;
    controller.dropoffLng.value = 44.1704;
    await controller.estimateFare();
    expect(controller.fareEstimate.value?.estimatedFare, 970);

    adapter.firstResponse.complete(_FareAdapter.quote(700));
    await oldEstimate;
    expect(controller.fareEstimate.value?.estimatedFare, 970);
    expect(controller.isEstimating.value, isFalse);

    await controller.estimateFare();
    expect(controller.fareEstimate.value, isNull);
    expect(controller.fareEstimateFailed.value, isTrue);
  });

  test('refreshes the fare while a changed destination is still being geocoded', () async {
    SharedPreferences.setMockInitialValues({});
    Get.put(PassengerAuthController());
    final controller = PassengerRideController();
    final dio = DioClient().dio;
    final original = dio.httpClientAdapter;
    final adapter = _RouteChangeAdapter();
    dio.httpClientAdapter = adapter;
    addTearDown(() { dio.httpClientAdapter = original; Get.reset(); });

    controller.dropoffLat.value = 13.9782;
    controller.dropoffLng.value = 44.1842;
    await controller.estimateFare();
    expect(controller.fareEstimate.value?.estimatedFare, 700);

    final change = controller.updateDropoffCoords(13.9895, 44.1704);
    await adapter.reverseRequested.future;
    expect(controller.fareEstimate.value?.estimatedFare, isNot(700));
    adapter.reverseResponse.complete(ResponseBody.fromString(
      '{"success":true,"address":"University","source":"external"}', 200,
      headers: {Headers.contentTypeHeader: [Headers.jsonContentType]},
    ));
    await change;
    expect(controller.fareEstimate.value?.estimatedFare, 970);
  });

  test('recovers a pending request when there is no accepted ride', () async {
    SharedPreferences.setMockInitialValues({});
    Get.put(PassengerAuthController());
    final controller = PassengerRideController();
    final dio = DioClient().dio;
    final original = dio.httpClientAdapter;
    dio.httpClientAdapter = _RouteChangeAdapter();
    addTearDown(() { dio.httpClientAdapter = original; Get.reset(); });
    await controller.checkActiveRide();
    expect(controller.activeRide.value, isNull);
    expect(controller.pendingRequest.value?.requestId, 17);
  });
}

class _RouteChangeAdapter implements HttpClientAdapter {
  final reverseRequested = Completer<void>();
  final reverseResponse = Completer<ResponseBody>();
  int quotes = 0;

  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<Uint8List>? requestStream,
      Future<void>? cancelFuture) async {
    switch (options.uri.path) {
      case '/api/v1/pricing/estimate':
        return _FareAdapter.quote(++quotes == 1 ? 700 : 970);
      case '/api/v1/geo/reverse':
        reverseRequested.complete();
        return reverseResponse.future;
      case '/api/v1/rides/active':
        return _json({'success': true, 'data': null});
      case '/api/v1/ride-requests/active':
        return _json({'success': true, 'data': {'request_id': 17, 'request_status': 'pending'}});
      default:
        throw StateError('Unexpected path ${options.uri.path}');
    }
  }

  ResponseBody _json(Map<String, dynamic> value) => ResponseBody.fromString(jsonEncode(value), 200,
    headers: {Headers.contentTypeHeader: [Headers.jsonContentType]});

  @override
  void close({bool force = false}) {}
}

class _FareAdapter implements HttpClientAdapter {
  final firstRequested = Completer<void>();
  final firstResponse = Completer<ResponseBody>();
  int requests = 0;

  static ResponseBody quote(int amount) => ResponseBody.fromString(
    jsonEncode({
      'success': true,
      'data': {
        'estimates': [
          {'category_id': 1, 'estimated_fare': amount},
        ],
      },
    }),
    200,
    headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    },
  );

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    expect(options.uri.path, '/api/v1/pricing/estimate');
    requests++;
    if (requests == 1) {
      firstRequested.complete();
      return firstResponse.future;
    }
    if (requests == 2) return quote(970);
    return ResponseBody.fromString('', 503);
  }

  @override
  void close({bool force = false}) {}
}
