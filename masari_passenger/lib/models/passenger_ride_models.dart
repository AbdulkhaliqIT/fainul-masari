// نماذج الرحلات وفئات المركبات والتسعير والمعالم المرجعية المطابقة حرفياً لملف database/schema.sql
// الجداول: vehicle_categories, pricing_rules, locations, ride_requests, rides, driver_realtime_locations

import '../core/constants/db_enums.dart';

export 'passenger_extra_models.dart';

class VehicleCategoryModel {
  final int categoryId;
  final String categoryCode;
  final String categoryName;
  final String? description;
  final int maxCapacity;
  final bool isActive;
  final int? pricingId;
  final double? baseFare;
  final double? pricePerKm;
  final double? pricePerMinute;
  final double? minimumFare;
  final String currency;

  const VehicleCategoryModel({
    required this.categoryId,
    required this.categoryCode,
    required this.categoryName,
    this.description,
    required this.maxCapacity,
    this.isActive = true,
    this.pricingId,
    this.baseFare,
    this.pricePerKm,
    this.pricePerMinute,
    this.minimumFare,
    this.currency = 'YER',
  });

  factory VehicleCategoryModel.fromJson(Map<String, dynamic> json) {
    final pricing = json['active_pricing'] as Map<String, dynamic>?;
    return VehicleCategoryModel(
      categoryId: _toInt(json['category_id'], 1),
      categoryCode: (json['category_code'] ?? '').toString(),
      categoryName: (json['category_name'] ?? '').toString(),
      description: json['description']?.toString(),
      maxCapacity: _toInt(json['max_capacity'], 4),
      isActive: json['is_active'] != false,
      pricingId:
          pricing?['pricing_id'] != null ? _toInt(pricing!['pricing_id']) : null,
      baseFare: pricing != null ? _toDouble(pricing['base_fare']) : null,
      pricePerKm: pricing != null ? _toDouble(pricing['price_per_km']) : null,
      pricePerMinute:
          pricing != null ? _toDouble(pricing['price_per_minute']) : null,
      minimumFare: pricing != null ? _toDouble(pricing['minimum_fare']) : null,
      currency: (pricing?['currency'] ?? 'YER').toString(),
    );
  }

  /// قيم احتياطية مطابقة حرفياً لبيانات التأسيس في schema.sql في حال تعذر الاتصال الأولي
  static const List<VehicleCategoryModel> defaultCategories = [
    VehicleCategoryModel(
      categoryId: 1,
      categoryCode: 'economy',
      categoryName: 'اقتصادي',
      description: 'سيارات صالون عادية',
      maxCapacity: 4,
      baseFare: 500,
      pricePerKm: 200,
      pricePerMinute: 20,
      minimumFare: 700,
    ),
    VehicleCategoryModel(
      categoryId: 2,
      categoryCode: 'comfort',
      categoryName: 'مريح',
      description: 'سيارات حديثة ومكيفة',
      maxCapacity: 4,
      baseFare: 800,
      pricePerKm: 300,
      pricePerMinute: 30,
      minimumFare: 1000,
    ),
    VehicleCategoryModel(
      categoryId: 3,
      categoryCode: 'family',
      categoryName: 'عائلي',
      description: 'سيارات عائلية حتى 7 ركاب',
      maxCapacity: 7,
      baseFare: 1200,
      pricePerKm: 450,
      pricePerMinute: 40,
      minimumFare: 1500,
    ),
  ];
}

/// معلم مرجعي من جدول locations (معالم مدينة إب)
class ReferenceLocationModel {
  final int locationId;
  final String title;
  final String addressText;
  final double latitude;
  final double longitude;
  final String city;
  final bool isActive;

  const ReferenceLocationModel({
    required this.locationId,
    required this.title,
    required this.addressText,
    required this.latitude,
    required this.longitude,
    required this.city,
    required this.isActive,
  });

  factory ReferenceLocationModel.fromJson(Map<String, dynamic> json) {
    return ReferenceLocationModel(
      locationId: _toInt(json['location_id']),
      title: (json['title'] ?? '').toString(),
      addressText: (json['address_text'] ?? '').toString(),
      latitude: _toDouble(json['latitude']),
      longitude: _toDouble(json['longitude']),
      city: (json['city'] ?? 'Ibb').toString(),
      isActive: json['is_active'] != false,
    );
  }
}

class FareEstimateModel {
  final int categoryId;
  final String categoryName;
  final int? pricingId;
  final double distanceKm;
  final int durationMinutes;
  final double estimatedFare;
  final String currency;

  const FareEstimateModel({
    required this.categoryId,
    required this.categoryName,
    this.pricingId,
    required this.distanceKm,
    required this.durationMinutes,
    required this.estimatedFare,
    required this.currency,
  });

  factory FareEstimateModel.fromJson(Map<String, dynamic> json) {
    final cat = json['category'] as Map<String, dynamic>?;
    final pricing = json['pricing_rule'] as Map<String, dynamic>?;
    return FareEstimateModel(
      categoryId: _toInt(json['category_id'] ?? cat?['category_id'], 1),
      categoryName:
          (json['category_name'] ?? cat?['category_name'] ?? 'اقتصادي')
              .toString(),
      pricingId: (json['pricing_id'] ?? pricing?['pricing_id']) != null
          ? _toInt(json['pricing_id'] ?? pricing?['pricing_id'])
          : null,
      distanceKm: _toDouble(json['distance_km'] ?? json['estimated_distance_km']),
      durationMinutes: _toInt(
        json['duration_minutes'] ?? json['estimated_duration_minutes'],
        1,
      ),
      estimatedFare: _toDouble(json['estimated_fare'] ?? json['fare']),
      currency: (json['currency'] ?? pricing?['currency'] ?? 'YER').toString(),
    );
  }
}

/// نموذج طلب الرحلة المطابق لجدول ride_requests
class PassengerRideRequestModel {
  final int requestId;
  final int passengerId;
  final int categoryId;
  final String categoryName;
  final int pricingId;
  final int? pickupLocationId;
  final String pickupAddress;
  final double pickupLatitude;
  final double pickupLongitude;
  final int? dropoffLocationId;
  final String dropoffAddress;
  final double dropoffLatitude;
  final double dropoffLongitude;
  final double estimatedDistanceKm;
  final int estimatedDurationMinutes;
  final double estimatedFare;
  final String requestStatus; // ride_request_status_enum: pending | accepted | cancelled | expired
  final String? requestedAt;
  final String? expiresAt;
  final String? cancelledAt;
  final String? scheduledAt;

  const PassengerRideRequestModel({
    required this.requestId,
    required this.passengerId,
    required this.categoryId,
    required this.categoryName,
    required this.pricingId,
    this.pickupLocationId,
    required this.pickupAddress,
    required this.pickupLatitude,
    required this.pickupLongitude,
    this.dropoffLocationId,
    required this.dropoffAddress,
    required this.dropoffLatitude,
    required this.dropoffLongitude,
    required this.estimatedDistanceKm,
    required this.estimatedDurationMinutes,
    required this.estimatedFare,
    required this.requestStatus,
    this.requestedAt,
    this.expiresAt,
    this.cancelledAt,
    this.scheduledAt,
  });

  factory PassengerRideRequestModel.fromJson(Map<String, dynamic> json) {
    return PassengerRideRequestModel(
      requestId: _toInt(json['request_id']),
      passengerId: _toInt(json['passenger_id']),
      categoryId: _toInt(json['category_id'], 1),
      categoryName: (json['category_name'] ?? 'اقتصادي').toString(),
      pricingId: _toInt(json['pricing_id']),
      pickupLocationId: json['pickup_location_id'] != null
          ? _toInt(json['pickup_location_id'])
          : null,
      pickupAddress: (json['pickup_address'] ?? '').toString(),
      pickupLatitude: _toDouble(json['pickup_latitude']),
      pickupLongitude: _toDouble(json['pickup_longitude']),
      dropoffLocationId: json['dropoff_location_id'] != null
          ? _toInt(json['dropoff_location_id'])
          : null,
      dropoffAddress: (json['dropoff_address'] ?? '').toString(),
      dropoffLatitude: _toDouble(json['dropoff_latitude']),
      dropoffLongitude: _toDouble(json['dropoff_longitude']),
      estimatedDistanceKm: _toDouble(json['estimated_distance_km']),
      estimatedDurationMinutes: _toInt(json['estimated_duration_minutes']),
      estimatedFare: _toDouble(json['estimated_fare']),
      requestStatus:
          (json['request_status'] ?? RideRequestStatusEnum.pending).toString(),
      requestedAt: json['requested_at']?.toString(),
      expiresAt: json['expires_at']?.toString(),
      cancelledAt: json['cancelled_at']?.toString(),
      scheduledAt: json['scheduled_at']?.toString(),
    );
  }
}

/// نموذج الرحلة الفعلية المطابق لجدول rides
class PassengerActiveRideModel {
  final int rideId;
  final int requestId;
  final int passengerId;
  final int driverId;
  final int vehicleId;
  final String driverName;
  final String driverPhone;
  final String plateNumber;
  final String vehicleMake;
  final String vehicleModel;
  final String vehicleColor;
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
  final String rideStatus; // ride_status_enum: accepted | arriving | in_progress | completed | cancelled
  final String? acceptedAt;
  final String? arrivedAt;
  final String? startedAt;
  final String? completedAt;
  final String? cancelledAt;
  final double? actualDistanceKm;
  final int? actualDurationMinutes;
  final double? finalFare;
  final String paymentMethod; // 'cash' حسب قيد schema.sql
  final String? cancelledBy; // cancellation_party_enum
  final String? cancellationReason;

  const PassengerActiveRideModel({
    required this.rideId,
    required this.requestId,
    required this.passengerId,
    required this.driverId,
    required this.vehicleId,
    required this.driverName,
    required this.driverPhone,
    required this.plateNumber,
    required this.vehicleMake,
    required this.vehicleModel,
    required this.vehicleColor,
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
    this.acceptedAt,
    this.arrivedAt,
    this.startedAt,
    this.completedAt,
    this.cancelledAt,
    this.actualDistanceKm,
    this.actualDurationMinutes,
    this.finalFare,
    required this.paymentMethod,
    this.cancelledBy,
    this.cancellationReason,
  });

  bool get isActive =>
      rideStatus == RideStatusEnum.accepted ||
      rideStatus == RideStatusEnum.arriving ||
      rideStatus == RideStatusEnum.inProgress;

  String get vehicleSummary {
    final parts = [vehicleMake, vehicleModel, vehicleColor]
        .where((s) => s.trim().isNotEmpty)
        .toList();
    return parts.isNotEmpty ? parts.join(' • ') : 'مركبة مساري';
  }

  factory PassengerActiveRideModel.fromJson(Map<String, dynamic> json) {
    return PassengerActiveRideModel(
      rideId: _toInt(json['ride_id']),
      requestId: _toInt(json['request_id']),
      passengerId: _toInt(json['passenger_id']),
      driverId: _toInt(json['driver_id']),
      vehicleId: _toInt(json['vehicle_id']),
      driverName: (json['driver_name'] ?? 'سائق مساري').toString(),
      driverPhone: (json['driver_phone'] ?? '').toString(),
      plateNumber: (json['plate_number'] ?? '').toString(),
      vehicleMake: (json['vehicle_make'] ?? '').toString(),
      vehicleModel: (json['vehicle_model'] ?? '').toString(),
      vehicleColor: (json['vehicle_color'] ?? '').toString(),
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
      rideStatus: (json['ride_status'] ?? RideStatusEnum.accepted).toString(),
      acceptedAt: json['accepted_at']?.toString(),
      arrivedAt: json['arrived_at']?.toString(),
      startedAt: json['started_at']?.toString(),
      completedAt: json['completed_at']?.toString(),
      cancelledAt: json['cancelled_at']?.toString(),
      actualDistanceKm: json['actual_distance_km'] != null
          ? _toDouble(json['actual_distance_km'])
          : null,
      actualDurationMinutes: json['actual_duration_minutes'] != null
          ? _toInt(json['actual_duration_minutes'])
          : null,
      finalFare:
          json['final_fare'] != null ? _toDouble(json['final_fare']) : null,
      paymentMethod: (json['payment_method'] ?? 'cash').toString(),
      cancelledBy: json['cancelled_by']?.toString(),
      cancellationReason: json['cancellation_reason']?.toString(),
    );
  }
}

/// موقع السائق اللحظي المطابق لجدول driver_realtime_locations
class OnlineDriverPin {
  final int driverId;
  final String fullName;
  final String availabilityStatus; // driver_availability_enum: offline | online | on_trip
  final double latitude;
  final double longitude;
  final double heading;
  final String? plateNumber;

  const OnlineDriverPin({
    required this.driverId,
    required this.fullName,
    required this.availabilityStatus,
    required this.latitude,
    required this.longitude,
    required this.heading,
    this.plateNumber,
  });

  factory OnlineDriverPin.fromJson(Map<String, dynamic> json) {
    return OnlineDriverPin(
      driverId: _toInt(json['driver_id']),
      fullName: (json['full_name'] ?? 'سائق مساري').toString(),
      availabilityStatus: (json['availability_status'] ?? 'online').toString(),
      latitude: _toDouble(json['latitude'] ?? json['current_latitude']),
      longitude: _toDouble(json['longitude'] ?? json['current_longitude']),
      heading: _toDouble(json['heading']),
      plateNumber: json['plate_number']?.toString(),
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
