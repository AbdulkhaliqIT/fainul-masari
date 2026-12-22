import 'package:dio/dio.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../constants/api_endpoints.dart';

/// عميل الشبكة الموحد المبني على Dio مع حقن تلقائي لرمز الوصول (Bearer Token)
class DioClient {
  DioClient._internal() {
    _dio = Dio(
      BaseOptions(
        baseUrl: ApiEndpoints.baseUrl,
        connectTimeout: const Duration(seconds: 15),
        receiveTimeout: const Duration(seconds: 15),
        sendTimeout: const Duration(seconds: 15),
        headers: const {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      ),
    );

    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final prefs = await SharedPreferences.getInstance();
          final token = prefs.getString(StorageKeys.accessToken);
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          handler.next(options);
        },
      ),
    );
  }

  static final DioClient _instance = DioClient._internal();

  factory DioClient() => _instance;

  late final Dio _dio;

  Dio get dio => _dio;

  Future<Response<dynamic>> get(
    String path, {
    Map<String, dynamic>? queryParameters,
    Options? options,
  }) {
    return _dio.get(
      path,
      queryParameters: queryParameters,
      options: options,
    );
  }

  Future<Response<dynamic>> post(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    Options? options,
    ProgressCallback? onSendProgress,
  }) {
    return _dio.post(
      path,
      data: data,
      queryParameters: queryParameters,
      options: options,
      onSendProgress: onSendProgress,
    );
  }

  Future<Response<dynamic>> put(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    Options? options,
  }) {
    return _dio.put(
      path,
      data: data,
      queryParameters: queryParameters,
      options: options,
    );
  }

  Future<Response<dynamic>> patch(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    Options? options,
  }) {
    return _dio.patch(
      path,
      data: data,
      queryParameters: queryParameters,
      options: options,
    );
  }

  Future<Response<dynamic>> delete(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    Options? options,
  }) {
    return _dio.delete(
      path,
      data: data,
      queryParameters: queryParameters,
      options: options,
    );
  }

  /// استخراج رسالة خطأ عربية واضحة من استجابة الخادم أو أخطاء الاتصال
  static String extractErrorMessage(Object error) {
    if (error is DioException) {
      final responseData = error.response?.data;
      if (responseData is Map<String, dynamic>) {
        final nestedError = responseData['error'];
        if (nestedError is Map<String, dynamic>) {
          final details = nestedError['details'];
          if (details is List && details.isNotEmpty) {
            final first = details.first;
            if (first is Map<String, dynamic> && first['message'] != null) {
              return first['message'].toString();
            }
          }
          if (nestedError['message'] != null &&
              nestedError['message'].toString().trim().isNotEmpty) {
            return nestedError['message'].toString();
          }
        }
        if (responseData['message'] != null &&
            responseData['message'].toString().trim().isNotEmpty) {
          return responseData['message'].toString();
        }
      }

      switch (error.type) {
        case DioExceptionType.connectionTimeout:
        case DioExceptionType.sendTimeout:
        case DioExceptionType.receiveTimeout:
          return 'انتهت مهلة الاتصال بالخادم، يرجى المحاولة مرة أخرى';
        case DioExceptionType.connectionError:
          return 'تعذر الاتصال بالخادم، تأكد من تشغيل السيرفر والاتصال بالشبكة';
        case DioExceptionType.badResponse:
          return 'حدث خطأ من الخادم (رمز الحالة: ${error.response?.statusCode ?? '-'})';
        default:
          return 'حدث خطأ غير متوقع في الاتصال بالشبكة';
      }
    }

    return error.toString();
  }
}
