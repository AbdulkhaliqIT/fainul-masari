import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/constants/api_endpoints.dart';
import '../../core/network/dio_client.dart';
import '../../core/network/socket_service.dart';
import '../../models/vehicle_model.dart';

/// وحدة التحكم بمركبات السائق وفئات المركبات والمركبة الافتراضية للعمل
class VehicleController extends GetxController {
  final DioClient _dioClient = DioClient();

  final RxList<VehicleModel> vehicles = <VehicleModel>[].obs;
  final List<Worker> _workers = [];
  final RxList<VehicleCategoryModel> categories = <VehicleCategoryModel>[].obs;
  final categoryError = ''.obs;
  int _revision = 0;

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
    if (_workers.isEmpty) {
      _workers.add(ever(SocketService().onboardingRevision, (_) => fetchMyVehicles()));
      _workers.add(ever(SocketService().isConnected, (connected) {
        if (connected == true) fetchMyVehicles();
      }));
    }
    await Future.wait([
      fetchMyVehicles(),
      fetchCategories(),
    ]);
  }

  /// جلب مركبات السائق الحالية من GET /api/v1/drivers/me/vehicles
  Future<void> fetchMyVehicles() async {
    final revision = ++_revision;
    isLoading.value = true;
    try {
      final response = await _dioClient.get(ApiEndpoints.driverVehicles);
      final body = response.data as Map<String, dynamic>;
      final rawList = body['data'] as List<dynamic>? ?? const [];
      if (isClosed || revision != _revision) return;
      vehicles.assignAll(
        rawList
            .whereType<Map<String, dynamic>>()
            .map(VehicleModel.fromJson)
            .toList(),
      );
    } catch (error) {
      if (!isClosed && revision == _revision) _showError(DioClient.extractErrorMessage(error));
    } finally {
      if (!isClosed && revision == _revision) isLoading.value = false;
    }
  }

  /// جلب فئات المركبات من GET /api/v1/vehicle-categories
  Future<void> fetchCategories() async {
    categoryError.value = '';
    try {
      final response = await _dioClient.get(ApiEndpoints.vehicleCategories);
      final body = response.data as Map<String, dynamic>;
      final rawList = body['data'] as List<dynamic>? ?? const [];
      final fetched = rawList
          .whereType<Map<String, dynamic>>()
          .map(VehicleCategoryModel.fromJson)
          .toList();
      categories.assignAll(fetched);
      if (fetched.isEmpty) categoryError.value = 'لا توجد فئات مركبات متاحة حاليًا';
    } catch (error) {
      categoryError.value = DioClient.extractErrorMessage(error);
    }
  }

  /// إضافة مركبة جديدة عبر POST /api/v1/drivers/me/vehicles
  Future<bool> addVehicle({
    int? vehicleId,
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
      final payload = {
          'category_id': categoryId,
          'plate_number': plateNumber.trim(),
          'make': make.trim(),
          'model': model.trim(),
          'manufacture_year': manufactureYear,
          'color': color.trim(),
          'capacity': capacity,
      };
      final response = vehicleId == null
          ? await _dioClient.post(ApiEndpoints.driverVehicles, data: payload)
          : await _dioClient.patch('${ApiEndpoints.driverVehicles}/$vehicleId', data: payload);

      final body = response.data as Map<String, dynamic>;
      final data = body['data'];
      if (data is Map<String, dynamic>) {
        final vehicle = VehicleModel.fromJson(data);
        final index = vehicles.indexWhere((item) => item.vehicleId == vehicle.vehicleId);
        if (index == -1) {
          vehicles.add(vehicle);
        } else {
          vehicles[index] = vehicle;
        }
      } else {
        await fetchMyVehicles();
      }

      Get.snackbar(
        vehicleId == null ? 'تم التسجيل' : 'تم التعديل',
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
  @override
  void onClose() {
    for (final worker in _workers) {
      worker.dispose();
    }
    super.onClose();
  }
}

