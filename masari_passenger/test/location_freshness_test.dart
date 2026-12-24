import 'package:flutter_test/flutter_test.dart';
import 'package:masari_passenger/modules/rides/passenger_ride_controller.dart';

void main() {
  final now = DateTime.utc(2026, 12, 22, 12);
  final valid = PassengerRideController.validReading;

  test('accepts a recent Ibb observation and rejects invalid positions', () {
    expect(valid(13.97, 44.18, now, now), isTrue);
    expect(valid(0, 0, now, now), isFalse);
    expect(valid(double.nan, 44, now, now), isFalse);
    expect(valid(13, 181, now, now), isFalse);
  });

  test('does not present expired or undated samples as live', () {
    expect(valid(13, 44, null, now), isFalse);
    const overLimit = Duration(seconds: 61);
    expect(valid(13, 44, now.subtract(overLimit), now), isFalse);
    expect(valid(13, 44, now.add(overLimit), now), isFalse);
    expect(valid(13, 44, now.subtract(const Duration(seconds: 59)), now), isTrue);
  });
}
