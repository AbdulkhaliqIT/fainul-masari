import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/constants/api_endpoints.dart';
import '../../core/network/dio_client.dart';
import '../../models/vehicle_model.dart';

/// وحدة التحكم بمركبات السائق وفئات المركبات والمركبة الافتراضية للعمل
class VehicleController extends GetxController {
  final DioClient _dioClient = DioClient();

  final RxList<VehicleModel> vehicles = <VehicleModel>[].obs;
  final RxList<VehicleCategoryModel> categories =
      <VehicleCategoryModel>[...VehicleCategoryModel.defaultCategories].obs;

  final RxnInt defaultVehicleId = RxnInt();
  final RxBool isLoading = false.obs;
  final RxBool isSubmitting = false.obs;

  @override
  void onInit() {
    super.onInit();
    _loadDefaultVehicleId();
    loadAll();
  }

  Future<void> _loadDefaultVehicleId() async {
    final prefs = await SharedPreferences.getInstance();
    defaultVehicleId.value = prefs.getInt(StorageKeys.defaultVehicleId);
  }

  /// تحديد المركبة النشطة الافتراضية للعمل
  Future<void> setDefaultVehicle(VehicleModel vehicle) async {
    if (!vehicle.isActive) {
      _showError('لا يمكن تعيين مركبة غير مفعّلة كمركبة افتراضية للعمل');
      return;
    }
    final prefs = await SharedPreferences.getInstance();
    await prefs.setInt(StorageKeys.defaultVehicleId, vehicle.vehicleId);
    defaultVehicleId.value = vehicle.vehicleId;
    Get.snackbar(
      'المركبة الافتراضية',
      'تم تعيين ${vehicle.make} ${vehicle.model} (${vehicle.plateNumber}) كمركبة العمل الافتراضية',
      snackPosition: SnackPosition.TOP,
      backgroundColor: const Color(0xFF0F766E),
      colorText: Colors.white,
      margin: const EdgeInsets.all(16),
      borderRadius: 12,
    );
  }

  Future<void> loadAll() async {
    await Future.wait([
      fetchMyVehicles(),
      fetchCategories(),
    ]);
  }

  /// جلب مركبات السائق الحالية من GET /api/v1/drivers/me/vehicles
  Future<void> fetchMyVehicles() async {
    isLoading.value = true;
    try {
      final response = await _dioClient.get(ApiEndpoints.driverVehicles);
      final body = response.data as Map<String, dynamic>;
      final rawList = body['data'] as List<dynamic>? ?? const [];
      vehicles.assignAll(
        rawList
            .whereType<Map<String, dynamic>>()
            .map(VehicleModel.fromJson)
            .toList(),
      );
    } catch (error) {
      _showError(DioClient.extractErrorMessage(error));
    } finally {
      isLoading.value = false;
    }
  }

  /// جلب فئات المركبات من GET /api/v1/vehicle-categories مع بديل افتراضي
  Future<void> fetchCategories() async {
    try {
      final response = await _dioClient.get(ApiEndpoints.vehicleCategories);
      final body = response.data as Map<String, dynamic>;
      final rawList = body['data'] as List<dynamic>? ?? const [];
      final fetched = rawList
          .whereType<Map<String, dynamic>>()
          .map(VehicleCategoryModel.fromJson)
          .toList();
      if (fetched.isNotEmpty) {
        categories.assignAll(fetched);
      }
    } catch (_) {
      // نحتفظ بالقائمة الافتراضية (1: اقتصادي، 2: مريح، 3: عائلي) عند تعذر الجلب
    }
  }

  /// إضافة مركبة جديدة عبر POST /api/v1/drivers/me/vehicles
  Future<bool> addVehicle({
    required int categoryId,
    required String plateNumber,
    required String make,
    required String model,
    required int manufactureYear,
    required String color,
    required int capacity,
  }) async {
    if (isSubmitting.value) return false;
    isSubmitting.value = true;

    try {
      final response = await _dioClient.post(
        ApiEndpoints.driverVehicles,
        data: {
          'category_id': categoryId,
          'plate_number': plateNumber.trim(),
          'make': make.trim(),
          'model': model.trim(),
          'manufacture_year': manufactureYear,
          'color': color.trim(),
          'capacity': capacity,
        },
      );

      final body = response.data as Map<String, dynamic>;
      final data = body['data'];
      if (data is Map<String, dynamic>) {
        vehicles.add(VehicleModel.fromJson(data));
      } else {
        await fetchMyVehicles();
      }

      Get.snackbar(
        'تم التسجيل',
        (body['message'] ?? 'تم تسجيل المركبة بنجاح وهي بانتظار التفعيل من الإدارة')
            .toString(),
        snackPosition: SnackPosition.TOP,
        backgroundColor: const Color(0xFF0F766E),
        colorText: Colors.white,
        margin: const EdgeInsets.all(16),
        borderRadius: 12,
        icon: const Icon(Icons.check_circle_outline, color: Colors.white),
      );
      return true;
    } catch (error) {
      _showError(DioClient.extractErrorMessage(error));
      return false;
    } finally {
      isSubmitting.value = false;
    }
  }

  void _showError(String message) {
    Get.snackbar(
      'تنبيه',
      message,
      snackPosition: SnackPosition.TOP,
      backgroundColor: const Color(0xFFDC2626),
      colorText: Colors.white,
      margin: const EdgeInsets.all(16),
      borderRadius: 12,
      icon: const Icon(Icons.error_outline, color: Colors.white),
    );
  }
}
