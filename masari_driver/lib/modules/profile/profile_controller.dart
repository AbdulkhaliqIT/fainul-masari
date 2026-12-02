import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../core/constants/api_endpoints.dart';
import '../../core/network/dio_client.dart';
import '../../models/driver_extra_models.dart';
import '../../models/vehicle_model.dart';
import '../auth/auth_controller.dart';

/// وحدة التحكم بالملف الشخصي ووثائق السائق والمركبة
class ProfileController extends GetxController {
  final DioClient _dioClient = DioClient();
  final AuthController _authController = Get.find<AuthController>();

  final RxList<DriverDocumentModel> documents = <DriverDocumentModel>[].obs;
  final RxList<VehicleModel> vehicles = <VehicleModel>[].obs;

  final RxBool isSavingProfile = false.obs;
  final RxBool isLoadingDocuments = false.obs;
  final RxBool isUploadingDocument = false.obs;

  /// تحديث البيانات الشخصية (users/profile) + بيانات الرخصة (drivers/me)
  Future<bool> updateDriverProfile({
    required String fullName,
    required String phone,
    required String email,
    required String licenseNumber,
    required String licenseExpiry,
  }) async {
    if (isSavingProfile.value) return false;
    isSavingProfile.value = true;

    try {
      await _dioClient.patch(
        ApiEndpoints.userProfile,
        data: {
          'full_name': fullName.trim(),
          'phone': phone.trim(),
          'email': email.trim(),
        },
      );

      await _dioClient.patch(
        ApiEndpoints.driverMe,
        data: {
          'license_number': licenseNumber.trim(),
          'license_expiry': licenseExpiry.trim(),
        },
      );

      await _authController.refreshDriverStatus(showFeedback: false);
      _showSuccess('تم تحديث بيانات الملف الشخصي ورخصة القيادة بنجاح');
      return true;
    } catch (error) {
      _showError(DioClient.extractErrorMessage(error));
      return false;
    } finally {
      isSavingProfile.value = false;
    }
  }

  /// جلب وثائق السائق والمركبات المرتبطة
  Future<void> fetchDocumentsAndVehicles() async {
    isLoadingDocuments.value = true;
    try {
      final results = await Future.wait([
        _dioClient.get(ApiEndpoints.driverDocuments),
        _dioClient.get(ApiEndpoints.driverVehicles),
      ]);

      final docsBody = results[0].data as Map<String, dynamic>;
      final rawDocs = docsBody['data'] as List<dynamic>? ?? const [];
      documents.assignAll(
        rawDocs
            .whereType<Map<String, dynamic>>()
            .map(DriverDocumentModel.fromJson)
            .toList(),
      );

      final vehBody = results[1].data as Map<String, dynamic>;
      final rawVehs = vehBody['data'] as List<dynamic>? ?? const [];
      vehicles.assignAll(
        rawVehs
            .whereType<Map<String, dynamic>>()
            .map(VehicleModel.fromJson)
            .toList(),
      );
    } catch (error) {
      _showError(DioClient.extractErrorMessage(error));
    } finally {
      isLoadingDocuments.value = false;
    }
  }

  /// رفع وثيقة جديدة إلى POST /api/v1/drivers/me/documents
  Future<bool> uploadDocument({
    required String documentType,
    required String fileUrl,
    int? vehicleId,
    String? documentNumber,
    String? expiryDate,
  }) async {
    if (isUploadingDocument.value) return false;
    isUploadingDocument.value = true;

    try {
      final payload = <String, dynamic>{
        'document_type': documentType,
        'file_url': fileUrl.trim(),
      };
      if (vehicleId != null) {
        payload['vehicle_id'] = vehicleId;
      }
      if (documentNumber != null && documentNumber.trim().isNotEmpty) {
        payload['document_number'] = documentNumber.trim();
      }
      if (expiryDate != null && expiryDate.trim().isNotEmpty) {
        payload['expiry_date'] = expiryDate.trim();
      }

      final response = await _dioClient.post(
        ApiEndpoints.driverDocuments,
        data: payload,
      );
      final body = response.data as Map<String, dynamic>;
      final data = body['data'];
      if (data is Map<String, dynamic>) {
        documents.insert(0, DriverDocumentModel.fromJson(data));
      } else {
        await fetchDocumentsAndVehicles();
      }

      _showSuccess(
        (body['message'] ?? 'تم رفع الوثيقة بنجاح وهي قيد المراجعة').toString(),
      );
      return true;
    } catch (error) {
      _showError(DioClient.extractErrorMessage(error));
      return false;
    } finally {
      isUploadingDocument.value = false;
    }
  }

  void _showSuccess(String message) {
    Get.snackbar(
      'تم الحفظ',
      message,
      snackPosition: SnackPosition.TOP,
      backgroundColor: const Color(0xFF0F766E),
      colorText: Colors.white,
      margin: const EdgeInsets.all(16),
      borderRadius: 12,
      icon: const Icon(Icons.check_circle_outline, color: Colors.white),
    );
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
