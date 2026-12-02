/// نموذج فئة المركبة العائد من GET /api/v1/vehicle-categories
class VehicleCategoryModel {
  final int categoryId;
  final String categoryCode;
  final String categoryName;
  final int maxCapacity;

  const VehicleCategoryModel({
    required this.categoryId,
    required this.categoryCode,
    required this.categoryName,
    required this.maxCapacity,
  });

  factory VehicleCategoryModel.fromJson(Map<String, dynamic> json) {
    return VehicleCategoryModel(
      categoryId: _parseInt(json['category_id'], 1),
      categoryCode: (json['category_code'] ?? '').toString(),
      categoryName: (json['category_name'] ?? '').toString(),
      maxCapacity: _parseInt(json['max_capacity'] ?? json['seat_capacity'], 4),
    );
  }

  /// قائمة فئات افتراضية احتياطية مطابقة لقاعدة البيانات
  static const List<VehicleCategoryModel> defaultCategories = [
    VehicleCategoryModel(
      categoryId: 1,
      categoryCode: 'economy',
      categoryName: 'اقتصادي',
      maxCapacity: 4,
    ),
    VehicleCategoryModel(
      categoryId: 2,
      categoryCode: 'comfort',
      categoryName: 'مريح',
      maxCapacity: 4,
    ),
    VehicleCategoryModel(
      categoryId: 3,
      categoryCode: 'family',
      categoryName: 'عائلي',
      maxCapacity: 7,
    ),
  ];

  static int _parseInt(dynamic val, int fallback) {
    if (val is int) return val;
    if (val is num) return val.toInt();
    return int.tryParse(val?.toString() ?? '') ?? fallback;
  }
}

/// نموذج مركبة السائق المطابق لاستجابة GET / POST /api/v1/drivers/me/vehicles
class VehicleModel {
  final int vehicleId;
  final int driverId;
  final int categoryId;
  final String categoryCode;
  final String categoryName;
  final String plateNumber;
  final String make;
  final String model;
  final int manufactureYear;
  final String color;
  final int capacity;
  final String status;

  const VehicleModel({
    required this.vehicleId,
    required this.driverId,
    required this.categoryId,
    required this.categoryCode,
    required this.categoryName,
    required this.plateNumber,
    required this.make,
    required this.model,
    required this.manufactureYear,
    required this.color,
    required this.capacity,
    required this.status,
  });

  bool get isActive => status == 'active';

  factory VehicleModel.fromJson(Map<String, dynamic> json) {
    return VehicleModel(
      vehicleId: _parseInt(json['vehicle_id']),
      driverId: _parseInt(json['driver_id']),
      categoryId: _parseInt(json['category_id']),
      categoryCode: (json['category_code'] ?? '').toString(),
      categoryName: (json['category_name'] ?? '').toString(),
      plateNumber: (json['plate_number'] ?? '').toString(),
      make: (json['make'] ?? '').toString(),
      model: (json['model'] ?? '').toString(),
      manufactureYear: _parseInt(json['manufacture_year']),
      color: (json['color'] ?? '').toString(),
      capacity: _parseInt(json['capacity'], 4),
      status: (json['status'] ?? 'inactive').toString(),
    );
  }

  static int _parseInt(dynamic val, [int fallback = 0]) {
    if (val is int) return val;
    if (val is num) return val.toInt();
    return int.tryParse(val?.toString() ?? '') ?? fallback;
  }
}
