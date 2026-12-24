import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../core/constants/api_endpoints.dart';
import '../../core/network/dio_client.dart';
import '../../core/network/socket_service.dart';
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
  final RxBool profileLoaded = false.obs;
  final RxString profileError = ''.obs;
  final RxnString approvalReason = RxnString();
  final RxDouble uploadProgress = 0.0.obs;
  final List<Worker> _workers = [];
  int _loadRevision = 0;

  @override
  void onInit() {
    super.onInit();
    final socket = SocketService();
    _workers.add(ever(socket.onboardingRevision, (_) => fetchDocumentsAndVehicles()));
    _workers.add(ever(socket.isConnected, (connected) {
      if (connected == true) fetchDocumentsAndVehicles();
    }));
  }

  @override
  void onClose() {
    for (final worker in _workers) {
      worker.dispose();
    }
    super.onClose();
  }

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
    var personalSaved = false;

    try {
      await _dioClient.patch(
        ApiEndpoints.userProfile,
        data: {
          'full_name': fullName.trim(),
          'phone': phone.trim(),
          'email': email.trim(),
        },
      );

      personalSaved = true;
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
      final message = DioClient.extractErrorMessage(error);
      if (personalSaved) {
        await _authController.refreshDriverStatus(showFeedback: false);
      }
      if (!isClosed) {
        _showError(personalSaved ? 'حُفظت البيانات الشخصية وتعذر تأكيد تعديل الرخصة. $message' : message);
      }
      return false;
    } finally {
      isSavingProfile.value = false;
    }
  }

  /// جلب وثائق السائق والمركبات المرتبطة
  Future<void> fetchDocumentsAndVehicles() async {
    final revision = ++_loadRevision;
    final userId = _authController.currentUser.value?.userId;
    if (userId == null || isClosed) return;
    isLoadingDocuments.value = true;
    profileError.value = '';
    try {
      final response = await _dioClient.get(ApiEndpoints.driverMe);
      if (isClosed || revision != _loadRevision ||
          _authController.currentUser.value?.userId != userId) {
        return;
      }
      final data = (response.data as Map<String, dynamic>)['data'] as Map<String, dynamic>;
      final rawDocs = data['documents'] as List<dynamic>? ?? const [];
      documents.assignAll(
        rawDocs
            .whereType<Map<String, dynamic>>()
            .map(DriverDocumentModel.fromJson)
            .toList(),
      );

      final rawVehs = data['vehicles'] as List<dynamic>? ?? const [];
      vehicles.assignAll(
        rawVehs
            .whereType<Map<String, dynamic>>()
            .map(VehicleModel.fromJson)
            .toList(),
      );
      approvalReason.value = data['approval_reason']?.toString();
      profileLoaded.value = true;
    } catch (error) {
      if (!isClosed && revision == _loadRevision) {
        profileError.value = DioClient.extractErrorMessage(error);
      }
    } finally {
      if (!isClosed && revision == _loadRevision) isLoadingDocuments.value = false;
    }
  }

  /// رفع وثيقة جديدة إلى POST /api/v1/drivers/me/documents
  Future<bool> uploadDocument({
    required String documentType,
    required Uint8List fileBytes,
    required String contentType,
    int? vehicleId,
    String? documentNumber,
    String? expiryDate,
  }) async {
    if (isUploadingDocument.value) return false;
    isUploadingDocument.value = true;
    uploadProgress.value = 0;

    try {
      final payload = <String, dynamic>{
        'document_type': documentType,
        'file_base64': base64Encode(fileBytes),
        'content_type': contentType,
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
        onSendProgress: (sent, total) {
          if (total > 0 && !isClosed) uploadProgress.value = sent / total;
        },
      );
      final body = response.data as Map<String, dynamic>;
      final data = body['data'];
      if (!isClosed && data is Map<String, dynamic>) {
        final document = DriverDocumentModel.fromJson(data);
        final index = documents.indexWhere((item) => item.documentId == document.documentId);
        if (index == -1) {
          documents.insert(0, document);
        } else {
          documents[index] = document;
        }
        if (document.verificationStatus == 'rejected') {
          _showError('سبق رفض هذه النسخة من الوثيقة. اختر الملف المصحح ثم أعد الإرسال.');
          return false;
        }
      }
      await fetchDocumentsAndVehicles();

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
