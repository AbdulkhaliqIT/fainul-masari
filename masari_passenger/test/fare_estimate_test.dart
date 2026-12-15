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
