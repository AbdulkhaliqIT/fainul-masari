import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/constants/api_endpoints.dart';
import '../../core/network/dio_client.dart';
import '../../core/network/socket_service.dart';
import '../../models/passenger_user_model.dart';
import '../home/screens/passenger_home_screen.dart';
import '../rides/passenger_ride_controller.dart';
import 'screens/login_screen.dart';

/// وحدة التحكم بمصادقة وجلسة العميل (الراكب)
class PassengerAuthController extends GetxController {
  final DioClient _dioClient = DioClient();

  final Rxn<PassengerUserModel> currentUser = Rxn<PassengerUserModel>();
  final RxBool isLoading = false.obs;
  final RxBool isSavingProfile = false.obs;
  final RxBool isChangingPassword = false.obs;

  Future<void> checkInitialSession() async {
    final prefs = await SharedPreferences.getInstance();
    final token = prefs.getString(StorageKeys.accessToken);
    final cachedJson = prefs.getString(StorageKeys.userData);

    if (token == null || token.isEmpty) {
      Get.offAll(() => const LoginScreen());
      return;
    }

    PassengerUserModel? cachedUser;
    if (cachedJson != null && cachedJson.isNotEmpty) {
      try {
        cachedUser = PassengerUserModel.fromJson(
          jsonDecode(cachedJson) as Map<String, dynamic>,
        );
        currentUser.value = cachedUser;
      } catch (_) {}
    }

    final fetched = await _fetchMeWithRefreshFallback();
    if (fetched != null) {
      currentUser.value = fetched;
      await _saveUserLocally(fetched);
      Get.offAll(() => const PassengerHomeScreen());
      return;
    }

    if (cachedUser != null &&
        (prefs.getString(StorageKeys.accessToken)?.isNotEmpty ?? false)) {
      Get.offAll(() => const PassengerHomeScreen());
    } else {
      await _clearSession();
      Get.offAll(() => const LoginScreen());
    }
  }

  Future<void> login({
    required String identifier,
    required String password,
  }) async {
    if (isLoading.value) return;
    isLoading.value = true;
    try {
      final res = await _dioClient.post(
        ApiEndpoints.login,
        data: {'identifier': identifier.trim(), 'password': password},
      );
      final body = res.data as Map<String, dynamic>;
      final data = body['data'] as Map<String, dynamic>;
      final user =
          PassengerUserModel.fromJson(data['user'] as Map<String, dynamic>);
      final tokens = data['tokens'] as Map<String, dynamic>;

      await _persistSession(
        user: user,
        accessToken: (tokens['access_token'] ?? '').toString(),
        refreshToken: (tokens['refresh_token'] ?? '').toString(),
      );

      _showSuccess((body['message'] ?? 'تم تسجيل الدخول بنجاح').toString());
      Get.offAll(() => const PassengerHomeScreen());
    } catch (error) {
      _showError(DioClient.extractErrorMessage(error));
    } finally {
      isLoading.value = false;
    }
  }

  Future<void> registerPassenger({
    required String fullName,
    required String phone,
    required String email,
    required String password,
    String? emergencyName,
    String? emergencyPhone,
  }) async {
    if (isLoading.value) return;
    isLoading.value = true;
    try {
      final payload = <String, dynamic>{
        'full_name': fullName.trim(),
        'phone': phone.trim(),
        'email': email.trim(),
        'password': password,
      };
      if (emergencyName != null && emergencyName.trim().isNotEmpty) {
        payload['emergency_contact_name'] = emergencyName.trim();
      }
      if (emergencyPhone != null && emergencyPhone.trim().isNotEmpty) {
        payload['emergency_contact_phone'] = emergencyPhone.trim();
      }

      final res = await _dioClient.post(
        ApiEndpoints.registerPassenger,
        data: payload,
      );
      final body = res.data as Map<String, dynamic>;
      final data = body['data'] as Map<String, dynamic>;
      final user =
          PassengerUserModel.fromJson(data['user'] as Map<String, dynamic>);
      final tokens = data['tokens'] as Map<String, dynamic>;

      await _persistSession(
        user: user,
        accessToken: (tokens['access_token'] ?? '').toString(),
        refreshToken: (tokens['refresh_token'] ?? '').toString(),
      );

      _showSuccess((body['message'] ?? 'تم إنشاء حسابك بنجاح').toString());
      Get.offAll(() => const PassengerHomeScreen());
    } catch (error) {
      _showError(DioClient.extractErrorMessage(error));
    } finally {
      isLoading.value = false;
    }
  }

  Future<void> refreshProfile() async {
    final fetched = await _fetchMeWithRefreshFallback();
    if (fetched != null) {
      currentUser.value = fetched;
      await _saveUserLocally(fetched);
    }
  }

  Future<bool> updateProfile({
    required String fullName,
    required String phone,
    required String email,
    String? emergencyName,
    String? emergencyPhone,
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
          if (emergencyName != null && emergencyName.trim().isNotEmpty)
            'emergency_contact_name': emergencyName.trim(),
          if (emergencyPhone != null && emergencyPhone.trim().isNotEmpty)
            'emergency_contact_phone': emergencyPhone.trim(),
        },
      );
      await refreshProfile();
      _showSuccess('تم تحديث بيانات ملفك الشخصي بنجاح');
      return true;
    } catch (error) {
      _showError(DioClient.extractErrorMessage(error));
      return false;
    } finally {
      isSavingProfile.value = false;
    }
  }

  Future<bool> changePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    if (isChangingPassword.value) return false;
    isChangingPassword.value = true;
    try {
      await _dioClient.patch(
        ApiEndpoints.changePassword,
        data: {
          'current_password': currentPassword,
          'new_password': newPassword,
        },
      );
      _showSuccess('تم تغيير كلمة المرور بنجاح');
      return true;
    } catch (error) {
      _showError(DioClient.extractErrorMessage(error));
      return false;
    } finally {
      isChangingPassword.value = false;
    }
  }

  Future<void> logout() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final refreshToken = prefs.getString(StorageKeys.refreshToken);
      try {
        await _dioClient.post(
          ApiEndpoints.logout,
          data: refreshToken != null ? {'refresh_token': refreshToken} : null,
        );
      } catch (_) {}
      await _clearSession();
      Get.offAll(() => const LoginScreen());
    } catch (_) {}
  }

  Future<PassengerUserModel?> _fetchMeWithRefreshFallback() async {
    try {
      final res = await _dioClient.get(ApiEndpoints.authMe);
      final body = res.data as Map<String, dynamic>;
      return PassengerUserModel.fromJson(body['data'] as Map<String, dynamic>);
    } on DioException catch (e) {
      if (e.response?.statusCode == 401) {
        final refreshed = await _tryRefresh();
        if (refreshed) {
          try {
            final retry = await _dioClient.get(ApiEndpoints.authMe);
            final body = retry.data as Map<String, dynamic>;
            return PassengerUserModel.fromJson(
              body['data'] as Map<String, dynamic>,
            );
          } catch (_) {
            await _clearSession();
            return null;
          }
        }
        await _clearSession();
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  Future<bool> _tryRefresh() async {
    final prefs = await SharedPreferences.getInstance();
    final rt = prefs.getString(StorageKeys.refreshToken);
    if (rt == null || rt.isEmpty) return false;
    try {
      final res =
          await _dioClient.post(ApiEndpoints.refresh, data: {'refresh_token': rt});
      final body = res.data as Map<String, dynamic>;
      final data = body['data'] as Map<String, dynamic>;
      final tokens = data['tokens'] as Map<String, dynamic>;
      final user =
          PassengerUserModel.fromJson(data['user'] as Map<String, dynamic>);
      await _persistSession(
        user: user,
        accessToken: (tokens['access_token'] ?? '').toString(),
        refreshToken: (tokens['refresh_token'] ?? '').toString(),
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<void> _persistSession({
    required PassengerUserModel user,
    required String accessToken,
    required String refreshToken,
  }) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(StorageKeys.accessToken, accessToken);
    await prefs.setString(StorageKeys.refreshToken, refreshToken);
    await prefs.setString(StorageKeys.userData, jsonEncode(user.toJson()));
    currentUser.value = user;
  }

  Future<void> _saveUserLocally(PassengerUserModel user) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(StorageKeys.userData, jsonEncode(user.toJson()));
  }

  Future<void> _clearSession() async {
    if (Get.isRegistered<PassengerRideController>()) {
      Get.delete<PassengerRideController>(force: true);
    }
    SocketService().disconnect();
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(StorageKeys.accessToken);
    await prefs.remove(StorageKeys.refreshToken);
    await prefs.remove(StorageKeys.userData);
    currentUser.value = null;
  }

  void _showSuccess(String message) {
    Get.snackbar(
      'نجاح',
      message,
      snackPosition: SnackPosition.TOP,
      backgroundColor: const Color(0xFF0F766E),
      colorText: Colors.white,
      margin: const EdgeInsets.all(16),
      borderRadius: 12,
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
    );
  }
}
