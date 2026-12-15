/// نموذج طلب الرحلة الوارد (GET /api/v1/ride-requests/available وحدث ride:request:new)
class RideRequestModel {
  final int requestId;
  final int passengerId;
  final String passengerName;
  final String passengerPhone;
  final int categoryId;
  final String categoryCode;
  final String categoryName;
  final String pickupAddress;
  final double pickupLatitude;
  final double pickupLongitude;
  final String dropoffAddress;
  final double dropoffLatitude;
  final double dropoffLongitude;
  final double estimatedDistanceKm;
  final int estimatedDurationMinutes;
  final double estimatedFare;
  final String requestStatus;
  final String? expiresAt;

  const RideRequestModel({
    required this.requestId,
    required this.passengerId,
    required this.passengerName,
    required this.passengerPhone,
    required this.categoryId,
    required this.categoryCode,
    required this.categoryName,
    required this.pickupAddress,
    required this.pickupLatitude,
    required this.pickupLongitude,
    required this.dropoffAddress,
    required this.dropoffLatitude,
    required this.dropoffLongitude,
    required this.estimatedDistanceKm,
    required this.estimatedDurationMinutes,
    required this.estimatedFare,
    required this.requestStatus,
    this.expiresAt,
  });

  factory RideRequestModel.fromJson(Map<String, dynamic> json) {
    return RideRequestModel(
      requestId: _toInt(json['request_id']),
      passengerId: _toInt(json['passenger_id']),
      passengerName: (json['passenger_name'] ?? 'راكب مساري').toString(),
      passengerPhone: (json['passenger_phone'] ?? '').toString(),
      categoryId: _toInt(json['category_id']),
      categoryCode: (json['category_code'] ?? '').toString(),
      categoryName: (json['category_name'] ?? '').toString(),
      pickupAddress: (json['pickup_address'] ?? '').toString(),
      pickupLatitude: _toDouble(json['pickup_latitude']),
      pickupLongitude: _toDouble(json['pickup_longitude']),
      dropoffAddress: (json['dropoff_address'] ?? '').toString(),
      dropoffLatitude: _toDouble(json['dropoff_latitude']),
      dropoffLongitude: _toDouble(json['dropoff_longitude']),
      estimatedDistanceKm: _toDouble(json['estimated_distance_km']),
      estimatedDurationMinutes: _toInt(json['estimated_duration_minutes']),
      estimatedFare: _toDouble(json['estimated_fare']),
      requestStatus: (json['request_status'] ?? 'pending').toString(),
      expiresAt: json['expires_at']?.toString(),
    );
  }
}

/// نموذج الرحلة النشطة / المكتملة (GET /rides/active و POST /accept و PATCH /status)
class ActiveRideModel {
  static const activeStatuses = ['accepted', 'arriving', 'in_progress'];

  final int rideId;
  final int requestId;
  final int passengerId;
  final String passengerName;
  final String passengerPhone;
  final int driverId;
  final int vehicleId;
  final String plateNumber;
  final String categoryName;
  final String pickupAddress;
  final double pickupLatitude;
  final double pickupLongitude;
  final String dropoffAddress;
  final double dropoffLatitude;
  final double dropoffLongitude;
  final double estimatedDistanceKm;
  final int estimatedDurationMinutes;
  final double estimatedFare;
  final String rideStatus;
  final double? actualDistanceKm;
  final int? actualDurationMinutes;
  final double? finalFare;
  final String paymentMethod;
  final String? cancelledBy;
  final String? cancellationReason;

  const ActiveRideModel({
    required this.rideId,
    required this.requestId,
    required this.passengerId,
    required this.passengerName,
    required this.passengerPhone,
    required this.driverId,
    required this.vehicleId,
    required this.plateNumber,
    required this.categoryName,
    required this.pickupAddress,
    required this.pickupLatitude,
    required this.pickupLongitude,
    required this.dropoffAddress,
    required this.dropoffLatitude,
    required this.dropoffLongitude,
    required this.estimatedDistanceKm,
    required this.estimatedDurationMinutes,
    required this.estimatedFare,
    required this.rideStatus,
    this.actualDistanceKm,
    this.actualDurationMinutes,
    this.finalFare,
    required this.paymentMethod,
    this.cancelledBy,
    this.cancellationReason,
  });

  bool get isActive => activeStatuses.contains(rideStatus);

  factory ActiveRideModel.fromJson(Map<String, dynamic> json) {
    return ActiveRideModel(
      rideId: _toInt(json['ride_id']),
      requestId: _toInt(json['request_id']),
      passengerId: _toInt(json['passenger_id']),
      passengerName: (json['passenger_name'] ?? 'راكب مساري').toString(),
      passengerPhone: (json['passenger_phone'] ?? '').toString(),
      driverId: _toInt(json['driver_id']),
      vehicleId: _toInt(json['vehicle_id']),
      plateNumber: (json['plate_number'] ?? '').toString(),
      categoryName: (json['category_name'] ?? '').toString(),
      pickupAddress: (json['pickup_address'] ?? '').toString(),
      pickupLatitude: _toDouble(json['pickup_latitude']),
      pickupLongitude: _toDouble(json['pickup_longitude']),
      dropoffAddress: (json['dropoff_address'] ?? '').toString(),
      dropoffLatitude: _toDouble(json['dropoff_latitude']),
      dropoffLongitude: _toDouble(json['dropoff_longitude']),
      estimatedDistanceKm: _toDouble(json['estimated_distance_km']),
      estimatedDurationMinutes: _toInt(json['estimated_duration_minutes']),
      estimatedFare: _toDouble(json['estimated_fare']),
      rideStatus: (json['ride_status'] ?? 'accepted').toString(),
      actualDistanceKm: json['actual_distance_km'] != null
          ? _toDouble(json['actual_distance_km'])
          : null,
      actualDurationMinutes: json['actual_duration_minutes'] != null
          ? _toInt(json['actual_duration_minutes'])
          : null,
      finalFare: json['final_fare'] != null
          ? _toDouble(json['final_fare'])
          : null,
      paymentMethod: (json['payment_method'] ?? 'cash').toString(),
      cancelledBy: json['cancelled_by']?.toString(),
      cancellationReason: json['cancellation_reason']?.toString(),
    );
  }
}

int _toInt(dynamic val, [int fallback = 0]) {
  if (val is int) return val;
  if (val is num) return val.toInt();
  return int.tryParse(val?.toString() ?? '') ?? fallback;
}

double _toDouble(dynamic val, [double fallback = 0.0]) {
  if (val is double) return val;
  if (val is num) return val.toDouble();
  return double.tryParse(val?.toString() ?? '') ?? fallback;
}
