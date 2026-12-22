import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../core/constants/api_endpoints.dart';
import '../../../core/network/dio_client.dart';

/// شاشة الإشعارات والتنبيهات للعميل
class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  final DioClient _dio = DioClient();
  bool _isLoading = true;
  bool _isMarkingAll = false;
  String? _error;
  List<Map<String, dynamic>> _items = [];

  @override
  void initState() {
    super.initState();
    _loadNotifications();
  }

  Future<void> _loadNotifications() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final res = await _dio.get(ApiEndpoints.notifications);
      final body = res.data as Map<String, dynamic>;
      final rawData = body['data'];
      final List<dynamic> list;
      if (rawData is List) {
        list = rawData;
      } else if (rawData is Map<String, dynamic> && rawData['items'] is List) {
        list = rawData['items'] as List<dynamic>;
      } else {
        list = const [];
      }
      if (!mounted) return;
      setState(() {
        _items = list.whereType<Map<String, dynamic>>().toList();
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = DioClient.extractErrorMessage(e));
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _markAsRead(Map<String, dynamic> item) async {
    final isRead = item['is_read'] == true;
    final id = int.tryParse((item['notification_id'] ?? item['id'] ?? '').toString());
    if (isRead || id == null) return;
    try {
      await _dio.patch(ApiEndpoints.notificationRead(id));
      if (!mounted) return;
      setState(() {
        item['is_read'] = true;
      });
    } catch (e) {
      Get.snackbar(
        'تنبيه',
        DioClient.extractErrorMessage(e),
        snackPosition: SnackPosition.TOP,
        backgroundColor: const Color(0xFFDC2626),
        colorText: Colors.white,
        margin: const EdgeInsets.all(14),
      );
    }
  }

  Future<void> _deleteNotification(Map<String, dynamic> item) async {
    final id =
        int.tryParse((item['notification_id'] ?? item['id'] ?? '').toString());
    if (id == null) return;
    try {
      await _dio.delete(ApiEndpoints.notificationDelete(id));
      if (!mounted) return;
      setState(() {
        _items.removeWhere(
          (e) =>
              int.tryParse((e['notification_id'] ?? e['id'] ?? '').toString()) ==
              id,
        );
      });
      Get.snackbar(
        'تم الحذف',
        'تم حذف الإشعار بنجاح',
        snackPosition: SnackPosition.TOP,
        backgroundColor: const Color(0xFF0F766E),
        colorText: Colors.white,
        margin: const EdgeInsets.all(14),
      );
    } catch (e) {
      Get.snackbar(
        'تنبيه',
        DioClient.extractErrorMessage(e),
        snackPosition: SnackPosition.TOP,
        backgroundColor: const Color(0xFFDC2626),
        colorText: Colors.white,
        margin: const EdgeInsets.all(14),
      );
    }
  }

  Future<void> _markAllAsRead() async {
    if (_isMarkingAll || _items.every((e) => e['is_read'] == true)) return;
    setState(() => _isMarkingAll = true);
    try {
      await _dio.patch(ApiEndpoints.notificationsReadAll);
      if (!mounted) return;
      setState(() {
        for (final item in _items) {
          item['is_read'] = true;
        }
      });
      Get.snackbar(
        'تم',
        'تم تحديد جميع الإشعارات كمقروءة',
        snackPosition: SnackPosition.TOP,
        backgroundColor: const Color(0xFF0F766E),
        colorText: Colors.white,
        margin: const EdgeInsets.all(14),
      );
    } catch (e) {
      Get.snackbar(
        'تنبيه',
        DioClient.extractErrorMessage(e),
        snackPosition: SnackPosition.TOP,
        backgroundColor: const Color(0xFFDC2626),
        colorText: Colors.white,
        margin: const EdgeInsets.all(14),
      );
    } finally {
      if (mounted) setState(() => _isMarkingAll = false);
    }
  }

  String _formatDate(dynamic value) {
    final dt = DateTime.tryParse(value?.toString() ?? '');
    if (dt == null) return '';
    final local = dt.toLocal();
    final h = local.hour.toString().padLeft(2, '0');
    final m = local.minute.toString().padLeft(2, '0');
    return '${local.year}/${local.month.toString().padLeft(2, '0')}/${local.day.toString().padLeft(2, '0')} - $h:$m';
  }

  @override
  Widget build(BuildContext context) {
    final hasUnread = _items.any((e) => e['is_read'] != true);
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        backgroundColor: Colors.white,
        foregroundColor: const Color(0xFF0F172A),
        elevation: 0.5,
        title: const Text(
          'الإشعارات',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
        actions: [
          if (hasUnread)
            TextButton.icon(
              onPressed: _isMarkingAll ? null : _markAllAsRead,
              icon: _isMarkingAll
                  ? const SizedBox(
                      width: 14,
                      height: 14,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.done_all_rounded, size: 18),
              label: const Text('قراءة الكل'),
            ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _loadNotifications,
        child: _isLoading
            ? const Center(
                child: CircularProgressIndicator(color: Color(0xFF0F766E)),
              )
            : _error != null
                ? ListView(
                    padding: const EdgeInsets.all(24),
                    children: [
                      const SizedBox(height: 80),
                      const Icon(
                        Icons.error_outline_rounded,
                        size: 52,
                        color: Color(0xFFDC2626),
                      ),
                      const SizedBox(height: 12),
                      Text(
                        _error!,
                        textAlign: TextAlign.center,
                        style: const TextStyle(color: Color(0xFF475569)),
                      ),
                      const SizedBox(height: 16),
                      Center(
                        child: FilledButton(
                          onPressed: _loadNotifications,
                          child: const Text('إعادة المحاولة'),
                        ),
                      ),
                    ],
                  )
                : _items.isEmpty
                    ? ListView(
                        padding: const EdgeInsets.all(24),
                        children: const [
                          SizedBox(height: 100),
                          Icon(
                            Icons.notifications_none_rounded,
                            size: 64,
                            color: Color(0xFF94A3B8),
                          ),
                          SizedBox(height: 12),
                          Text(
                            'لا توجد إشعارات حالياً',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.bold,
                              color: Color(0xFF334155),
                            ),
                          ),
                        ],
                      )
                    : ListView.separated(
                        padding: const EdgeInsets.all(16),
                        itemCount: _items.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 10),
                        itemBuilder: (context, index) {
                          final item = _items[index];
                          final isRead = item['is_read'] == true;
                          final title =
                              (item['title'] ?? 'إشعار جديد').toString();
                          final body =
                              (item['body'] ?? item['message'] ?? '').toString();
                          final createdAt = _formatDate(item['created_at']);

                          return InkWell(
                            onTap: () => _markAsRead(item),
                            borderRadius: BorderRadius.circular(14),
                            child: Container(
                              padding: const EdgeInsets.all(14),
                              decoration: BoxDecoration(
                                color: isRead
                                    ? Colors.white
                                    : const Color(0xFFF0FDFA),
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(
                                  color: isRead
                                      ? const Color(0xFFE2E8F0)
                                      : const Color(0xFF99F6E4),
                                ),
                              ),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  CircleAvatar(
                                    radius: 20,
                                    backgroundColor: isRead
                                        ? const Color(0xFFF1F5F9)
                                        : const Color(0xFFCCFBF1),
                                    child: Icon(
                                      isRead
                                          ? Icons.notifications_outlined
                                          : Icons.notifications_active_rounded,
                                      size: 20,
                                      color: isRead
                                          ? const Color(0xFF64748B)
                                          : const Color(0xFF0F766E),
                                    ),
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Row(
                                          children: [
                                            Expanded(
                                              child: Text(
                                                title,
                                                style: TextStyle(
                                                  fontWeight: isRead
                                                      ? FontWeight.w600
                                                      : FontWeight.bold,
                                                  fontSize: 14,
                                                  color:
                                                      const Color(0xFF0F172A),
                                                ),
                                              ),
                                            ),
                                            if (!isRead)
                                              Container(
                                                width: 8,
                                                height: 8,
                                                margin: const EdgeInsets.only(
                                                    left: 6),
                                                decoration: const BoxDecoration(
                                                  color: Color(0xFF0F766E),
                                                  shape: BoxShape.circle,
                                                ),
                                              ),
                                            IconButton(
                                              tooltip: 'حذف الإشعار',
                                              onPressed: () =>
                                                  _deleteNotification(item),
                                              icon: const Icon(
                                                Icons.delete_outline_rounded,
                                                size: 19,
                                                color: Color(0xFF94A3B8),
                                              ),
                                              constraints:
                                                  const BoxConstraints(),
                                              padding: const EdgeInsets.all(4),
                                            ),
                                          ],
                                        ),
                                        if (body.isNotEmpty) ...[
                                          const SizedBox(height: 4),
                                          Text(
                                            body,
                                            style: const TextStyle(
                                              fontSize: 13,
                                              color: Color(0xFF475569),
                                              height: 1.4,
                                            ),
                                          ),
                                        ],
                                        if (createdAt.isNotEmpty) ...[
                                          const SizedBox(height: 6),
                                          Text(
                                            createdAt,
                                            style: const TextStyle(
                                              fontSize: 11,
                                              color: Color(0xFF94A3B8),
                                            ),
                                          ),
                                        ],
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
      ),
    );
  }
}
