import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/constants/api_endpoints.dart';
import '../../core/network/dio_client.dart';
import '../../core/network/socket_service.dart';
import '../../models/driver_user_model.dart';
import '../home/screens/driver_home_screen.dart';
import '../rides/ride_controller.dart';
import '../profile/profile_controller.dart';
import '../vehicles/vehicle_controller.dart';
import 'screens/login_screen.dart';
import 'screens/pending_approval_screen.dart';

/// وحدة التحكم بالمصادقة وإدارة جلسة السائق والتوجيه حسب حالة الاعتماد
class AuthController extends GetxController {
  final DioClient _dioClient = DioClient();

  final Rxn<DriverUserModel> currentUser = Rxn<DriverUserModel>();
  final RxBool isLoading = false.obs;
  final RxBool isRefreshingStatus = false.obs;
  Worker? _connectionWorker;
  bool _refreshQueued = false;

  @override
  void onInit() {
    super.onInit();
    final socket = SocketService();
    socket.onOnboardingNotification = (_) {
      if (currentUser.value != null) refreshDriverStatus(showFeedback: false);
    };
    _connectionWorker = ever(socket.isConnected, (connected) {
      if (connected == true && currentUser.value != null) {
        refreshDriverStatus(showFeedback: false);
      }
    });
  }

  @override
  void onClose() {
    _connectionWorker?.dispose();
    SocketService().onOnboardingNotification = null;
    super.onClose();
  }

  /// التحقق من وجود جلسة محفوظة عند تشغيل التطبيق وتوجيه السائق للشاشة المناسبة
  Future<void> checkInitialSession() async {
    final prefs = await SharedPreferences.getInstance();
    final accessToken = prefs.getString(StorageKeys.accessToken);
    final cachedUserJson = prefs.getString(StorageKeys.userData);

    if (accessToken == null || accessToken.isEmpty) {
      Get.offAll(() => const LoginScreen());
      return;
    }

    // تحميل البيانات المخزنة مؤقتاً للعرض السريع في حال تعذر الاتصال بالشبكة
    DriverUserModel? cachedUser;
    if (cachedUserJson != null && cachedUserJson.isNotEmpty) {
      try {
        cachedUser = DriverUserModel.fromJson(
          jsonDecode(cachedUserJson) as Map<String, dynamic>,
        );
        currentUser.value = cachedUser;
      } catch (_) {
        cachedUser = null;
      }
    }

    // محاولة جلب أحدث بيانات السائق من السيرفر عبر /auth/me
    final fetchedUser = await _fetchMeWithRefreshFallback();
    if (fetchedUser != null) {
      if (!fetchedUser.isDriver) {
        await _clearLocalSession();
        Get.offAll(() => const LoginScreen());
        return;
      }
      currentUser.value = fetchedUser;
      await _saveUserLocally(fetchedUser);
      _routeByApprovalStatus(fetchedUser);
      return;
    }

    // إذا كان هناك مستخدم محفوظ محلياً ولم يُرفض التوكن (مثل انقطاع الشبكة) نوجّهه وفق آخر حالة معروفة
    final tokenStillExists = prefs.getString(StorageKeys.accessToken);
    if (cachedUser != null && tokenStillExists != null && tokenStillExists.isNotEmpty) {
      _routeByApprovalStatus(cachedUser);
    } else {
      await _clearLocalSession();
      Get.offAll(() => const LoginScreen());
    }
  }

  /// تسجيل الدخول عبر البريد الإلكتروني أو رقم الهاتف
  Future<void> login({
    required String identifier,
    required String password,
  }) async {
    if (isLoading.value) return;
    isLoading.value = true;

    try {
      final response = await _dioClient.post(
        ApiEndpoints.login,
        data: {
          'identifier': identifier.trim(),
          'password': password,
        },
      );

      final body = response.data as Map<String, dynamic>;
      final data = body['data'] as Map<String, dynamic>;
      final user = DriverUserModel.fromJson(
        data['user'] as Map<String, dynamic>,
      );
      final tokens = data['tokens'] as Map<String, dynamic>;

      if (!user.isDriver) {
        _showErrorSnackbar('هذا التطبيق مخصص للسائقين فقط. يرجى استخدام حساب سائق.');
        return;
      }

      await _persistSession(
        user: user,
        accessToken: (tokens['access_token'] ?? '').toString(),
        refreshToken: (tokens['refresh_token'] ?? '').toString(),
      );

      _showSuccessSnackbar(
        (body['message'] ?? 'تم تسجيل الدخول بنجاح').toString(),
      );
      _routeByApprovalStatus(user);
    } catch (error) {
      _showErrorSnackbar(DioClient.extractErrorMessage(error));
    } finally {
      isLoading.value = false;
    }
  }

  /// تسجيل حساب سائق جديد بالحقول الستة المطلوبة
  Future<void> registerDriver({
    required String fullName,
    required String phone,
    required String email,
    required String password,
    required String licenseNumber,
    required String licenseExpiry,
  }) async {
    if (isLoading.value) return;
    isLoading.value = true;

    try {
      final response = await _dioClient.post(
        ApiEndpoints.registerDriver,
        data: {
          'full_name': fullName.trim(),
          'phone': phone.trim(),
          'email': email.trim(),
          'password': password,
          'license_number': licenseNumber.trim(),
          'license_expiry': licenseExpiry.trim(),
        },
      );

      final body = response.data as Map<String, dynamic>;
      final data = body['data'] as Map<String, dynamic>;
      final user = DriverUserModel.fromJson(
        data['user'] as Map<String, dynamic>,
      );
      final tokens = data['tokens'] as Map<String, dynamic>;

      await _persistSession(
        user: user,
        accessToken: (tokens['access_token'] ?? '').toString(),
        refreshToken: (tokens['refresh_token'] ?? '').toString(),
      );

      _showSuccessSnackbar(
        (body['message'] ?? 'تم تسجيل حساب السائق بنجاح وهو بانتظار اعتماد الإدارة')
            .toString(),
      );
      _routeByApprovalStatus(user);
    } catch (error) {
      _showErrorSnackbar(DioClient.extractErrorMessage(error));
    } finally {
      isLoading.value = false;
    }
  }

  /// تحديث بيانات السائق وحالة اعتماده عبر GET /api/v1/auth/me
  Future<void> refreshDriverStatus({bool showFeedback = true}) async {
    if (isRefreshingStatus.value) {
      // An approval may arrive while an earlier document notification is loading.
      _refreshQueued = true;
      return;
    }
    isRefreshingStatus.value = true;

    try {
      final previousUser = currentUser.value;
      final updatedUser = await _fetchMeWithRefreshFallback();
      if (updatedUser == null) {
        final prefs = await SharedPreferences.getInstance();
        final hasToken = prefs.getString(StorageKeys.accessToken) != null;
        if (!hasToken) {
          if (showFeedback) {
            _showErrorSnackbar('انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً');
          }
          Get.offAll(() => const LoginScreen());
        } else if (showFeedback) {
          _showErrorSnackbar('تعذر تحديث الحالة حالياً، تأكد من الاتصال بالخادم');
        }
        return;
      }

      if (currentUser.value?.userId != previousUser?.userId) return;
      currentUser.value = updatedUser;
      await _saveUserLocally(updatedUser);

      if (updatedUser.approvalStatus == 'approved' &&
          previousUser?.approvalStatus != 'approved') {
        if (showFeedback) {
          _showSuccessSnackbar('مبارك! تم اعتماد حسابك كسائق بنجاح.');
        }
        Get.offAll(() => const DriverHomeScreen());
      } else if (updatedUser.approvalStatus != 'approved' &&
          previousUser?.approvalStatus == 'approved') {
        SocketService().leaveDriversOnline();
        if (Get.isRegistered<RideController>()) {
          Get.delete<RideController>(force: true);
        }
        Get.offAll(() => const PendingApprovalScreen());
      } else if (showFeedback) {
        final statusLabel = _approvalStatusArabic(updatedUser.approvalStatus);
        _showInfoSnackbar('حالة حسابك الحالية: $statusLabel');
      }
    } catch (error) {
      if (showFeedback) {
        _showErrorSnackbar(DioClient.extractErrorMessage(error));
      }
    } finally {
      isRefreshingStatus.value = false;
      if (_refreshQueued && !isClosed && currentUser.value != null) {
        _refreshQueued = false;
        await refreshDriverStatus(showFeedback: false);
      }
    }
  }

  /// تسجيل الخروج ومسح الجلسة المحلية والعودة لشاشة الدخول
  Future<void> logout() async {
    if (isLoading.value) return;
    isLoading.value = true;

    try {
      final prefs = await SharedPreferences.getInstance();
      final refreshToken = prefs.getString(StorageKeys.refreshToken);

      try {
        await _dioClient.post(
          ApiEndpoints.logout,
          data: refreshToken != null ? {'refresh_token': refreshToken} : null,
        );
      } catch (_) {
        // نكمل مسح الجلسة محلياً حتى لو تعذر الوصول للسيرفر
      }

      await _clearLocalSession();
      Get.offAll(() => const LoginScreen());
    } finally {
      isLoading.value = false;
    }
  }

  /// استدعاء /auth/me مع محاولة تجديد التوكن تلقائياً عند 401
  Future<DriverUserModel?> _fetchMeWithRefreshFallback() async {
    try {
      final response = await _dioClient.get(ApiEndpoints.authMe);
      final body = response.data as Map<String, dynamic>;
      final data = body['data'] as Map<String, dynamic>;
      return DriverUserModel.fromJson(data);
    } on DioException catch (e) {
      if (e.response?.statusCode == 401) {
        final refreshed = await _tryRefreshTokens();
        if (refreshed) {
          try {
            final retryRes = await _dioClient.get(ApiEndpoints.authMe);
            final retryBody = retryRes.data as Map<String, dynamic>;
            final retryData = retryBody['data'] as Map<String, dynamic>;
            return DriverUserModel.fromJson(retryData);
          } catch (_) {
            await _clearLocalSession();
            return null;
          }
        } else {
          await _clearLocalSession();
          return null;
        }
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  /// تجديد التوكنات عبر POST /api/v1/auth/refresh
  Future<bool> _tryRefreshTokens() async {
    final prefs = await SharedPreferences.getInstance();
    final refreshToken = prefs.getString(StorageKeys.refreshToken);
    if (refreshToken == null || refreshToken.isEmpty) return false;

    try {
      final response = await _dioClient.post(
        ApiEndpoints.refresh,
        data: {'refresh_token': refreshToken},
      );
      final body = response.data as Map<String, dynamic>;
      final data = body['data'] as Map<String, dynamic>;
      final tokens = data['tokens'] as Map<String, dynamic>;
      final user = DriverUserModel.fromJson(
        data['user'] as Map<String, dynamic>,
      );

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

  /// التوجيه التلقائي حسب approval_status
  void _routeByApprovalStatus(DriverUserModel user) {
    SocketService().connect();
    final status = user.approvalStatus;
    if (status == 'approved') {
      Get.offAll(() => const DriverHomeScreen());
    } else {
      // pending أو rejected أو suspended
      Get.offAll(() => const PendingApprovalScreen());
    }
  }

  Future<void> _persistSession({
    required DriverUserModel user,
    required String accessToken,
    required String refreshToken,
  }) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(StorageKeys.accessToken, accessToken);
    await prefs.setString(StorageKeys.refreshToken, refreshToken);
    await prefs.setString(StorageKeys.userData, jsonEncode(user.toJson()));
    currentUser.value = user;
  }

  Future<void> _saveUserLocally(DriverUserModel user) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(StorageKeys.userData, jsonEncode(user.toJson()));
  }

  /// تحديث حالة التوفر محلياً في الذاكرة و SharedPreferences بعد نجاح طلب الخادم
  Future<void> updateAvailabilityLocally(String availabilityStatus) async {
    final user = currentUser.value;
    if (user == null || user.driverProfile == null) return;
    final updated = user.copyWith(
      driverProfile: user.driverProfile!.copyWith(
        availabilityStatus: availabilityStatus,
      ),
    );
    currentUser.value = updated;
    await _saveUserLocally(updated);
  }

  Future<void> _clearLocalSession() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(StorageKeys.accessToken);
    await prefs.remove(StorageKeys.refreshToken);
    await prefs.remove(StorageKeys.userData);
    await prefs.remove(StorageKeys.defaultVehicleId);
    currentUser.value = null;
    _refreshQueued = false;
    SocketService().disconnect();
    if (Get.isRegistered<RideController>()) {
      Get.delete<RideController>(force: true);
    }
    if (Get.isRegistered<ProfileController>()) Get.delete<ProfileController>(force: true);
    if (Get.isRegistered<VehicleController>()) Get.delete<VehicleController>(force: true);
  }

  String _approvalStatusArabic(String status) {
    switch (status) {
      case 'approved':
        return 'معتمد';
      case 'rejected':
        return 'مرفوض';
      case 'suspended':
        return 'معلّق';
      case 'pending':
      default:
        return 'قيد المراجعة';
    }
  }

  void _showSuccessSnackbar(String message) {
    Get.snackbar(
      'نجاح',
      message,
      snackPosition: SnackPosition.TOP,
      backgroundColor: const Color(0xFF0F766E),
      colorText: Colors.white,
      margin: const EdgeInsets.all(16),
      borderRadius: 12,
      icon: const Icon(Icons.check_circle_outline, color: Colors.white),
    );
  }

  void _showInfoSnackbar(String message) {
    Get.snackbar(
      'تحديث الحالة',
      message,
      snackPosition: SnackPosition.TOP,
      backgroundColor: const Color(0xFF1D4ED8),
      colorText: Colors.white,
      margin: const EdgeInsets.all(16),
      borderRadius: 12,
      icon: const Icon(Icons.info_outline, color: Colors.white),
    );
  }

  void _showErrorSnackbar(String message) {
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
