import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../core/constants/api_endpoints.dart';
import '../../core/network/dio_client.dart';
import '../../models/driver_extra_models.dart';

/// وحدة التحكم بالمحفظة المالية والأرباح للسائق
class WalletController extends GetxController {
  final DioClient _dioClient = DioClient();

  final Rxn<DriverWalletModel> wallet = Rxn<DriverWalletModel>();
  final RxBool isLoading = false.obs;
  final RxBool isTransferring = false.obs;

  @override
  void onInit() {
    super.onInit();
    fetchWallet();
  }

  Future<void> fetchWallet() async {
    isLoading.value = true;
    try {
      final response = await _dioClient.get(ApiEndpoints.driverWallet);
      final body = response.data as Map<String, dynamic>;
      final data = body['data'] as Map<String, dynamic>;
      wallet.value = DriverWalletModel.fromJson(data);
    } catch (error) {
      Get.snackbar(
        'تنبيه',
        DioClient.extractErrorMessage(error),
        snackPosition: SnackPosition.TOP,
        backgroundColor: const Color(0xFFDC2626),
        colorText: Colors.white,
        margin: const EdgeInsets.all(16),
      );
    } finally {
      isLoading.value = false;
    }
  }

  /// إيداع مبلغ فائض (فكة) في محفظة الراكب عند الدفع النقدي الزائد
  Future<bool> transferChangeToPassenger({
    int? rideId,
    required double amount,
    String? notes,
  }) async {
    if (isTransferring.value) return false;
    isTransferring.value = true;
    try {
      final payload = <String, dynamic>{'amount': amount};
      if (rideId != null) payload['ride_id'] = rideId;
      if (notes != null && notes.trim().isNotEmpty) {
        payload['notes'] = notes.trim();
      }

      await _dioClient.post(
        ApiEndpoints.driverWalletTransferChange,
        data: payload,
      );
      await fetchWallet();
      Get.snackbar(
        'تم الإيداع',
        'تم إيداع ${amount.toStringAsFixed(0)} ريال في محفظة الراكب بنجاح',
        snackPosition: SnackPosition.TOP,
        backgroundColor: const Color(0xFF0F766E),
        colorText: Colors.white,
        margin: const EdgeInsets.all(16),
      );
      return true;
    } catch (error) {
      Get.snackbar(
        'تنبيه',
        DioClient.extractErrorMessage(error),
        snackPosition: SnackPosition.TOP,
        backgroundColor: const Color(0xFFDC2626),
        colorText: Colors.white,
        margin: const EdgeInsets.all(16),
      );
      return false;
    } finally {
      isTransferring.value = false;
    }
  }
}
