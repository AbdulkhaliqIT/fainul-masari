import 'package:flutter/material.dart';

import '../../../core/constants/api_endpoints.dart';
import '../../../core/network/dio_client.dart';
import '../../../models/driver_extra_models.dart';

/// شاشة الإشعارات الفورية للسائق
class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  final DioClient _dioClient = DioClient();
  List<AppNotificationModel> _items = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _fetchNotifications();
  }

  Future<void> _fetchNotifications() async {
    setState(() => _loading = true);
    try {
      final res = await _dioClient.get(ApiEndpoints.notifications);
      final body = res.data as Map<String, dynamic>;
      final data = body['data'] as Map<String, dynamic>;
      final rawItems = data['items'] as List<dynamic>? ?? const [];
      setState(() {
        _items = rawItems
            .whereType<Map<String, dynamic>>()
            .map(AppNotificationModel.fromJson)
            .toList();
      });
    } catch (_) {
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _markAsRead(AppNotificationModel item) async {
    if (item.isRead) return;
    try {
      await _dioClient.patch(ApiEndpoints.notificationRead(item.notificationId));
      setState(() {
        _items = _items
            .map((n) => n.notificationId == item.notificationId
                ? n.copyWith(isRead: true)
                : n)
            .toList();
      });
    } catch (_) {}
  }

  Future<void> _markAllRead() async {
    try {
      await _dioClient.patch(ApiEndpoints.notificationsReadAll);
      setState(() {
        _items = _items.map((n) => n.copyWith(isRead: true)).toList();
      });
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final hasUnread = _items.any((n) => !n.isRead);

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text('الإشعارات'),
        centerTitle: true,
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        actions: [
          if (hasUnread)
            TextButton(
              onPressed: _markAllRead,
              child: const Text('قراءة الكل'),
            ),
          IconButton(
            onPressed: _fetchNotifications,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      body: _loading && _items.isEmpty
          ? const Center(child: CircularProgressIndicator())
          : _items.isEmpty
              ? const Center(
                  child: Padding(
                    padding: EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(Icons.notifications_none_rounded,
                            size: 56, color: Color(0xFF94A3B8)),
                        SizedBox(height: 10),
                        Text(
                          'لا توجد إشعارات حالياً',
                          style: TextStyle(
                              fontWeight: FontWeight.bold, fontSize: 16),
                        ),
                        SizedBox(height: 6),
                        Text(
                          'ستصلك هنا تنبيهات اعتماد الحساب والمركبات وتحديثات الرحلات والمحفظة.',
                          textAlign: TextAlign.center,
                          style: TextStyle(color: Color(0xFF64748B)),
                        ),
                      ],
                    ),
                  ),
                )
              : RefreshIndicator(
                  onRefresh: _fetchNotifications,
                  child: ListView.separated(
                    padding: const EdgeInsets.all(16),
                    itemCount: _items.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 10),
                    itemBuilder: (_, i) {
                      final item = _items[i];
                      return Material(
                        color: item.isRead
                            ? Colors.white
                            : const Color(0xFFF0FDFA),
                        borderRadius: BorderRadius.circular(16),
                        child: InkWell(
                          onTap: () => _markAsRead(item),
                          borderRadius: BorderRadius.circular(16),
                          child: Container(
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              borderRadius: BorderRadius.circular(16),
                              border: Border.all(
                                color: item.isRead
                                    ? const Color(0xFFE2E8F0)
                                    : const Color(0xFF99F6E4),
                              ),
                            ),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                CircleAvatar(
                                  backgroundColor: item.isRead
                                      ? const Color(0xFFF1F5F9)
                                      : const Color(0xFF0F766E),
                                  child: Icon(
                                    Icons.notifications_active_outlined,
                                    size: 20,
                                    color: item.isRead
                                        ? const Color(0xFF64748B)
                                        : Colors.white,
                                  ),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        item.title,
                                        style: const TextStyle(
                                          fontWeight: FontWeight.bold,
                                          fontSize: 14.5,
                                          color: Color(0xFF0F172A),
                                        ),
                                      ),
                                      const SizedBox(height: 4),
                                      Text(
                                        item.message,
                                        style: const TextStyle(
                                          fontSize: 13,
                                          color: Color(0xFF475569),
                                        ),
                                      ),
                                      if (item.createdAt != null) ...[
                                        const SizedBox(height: 6),
                                        Text(
                                          item.createdAt!,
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
                        ),
                      );
                    },
                  ),
                ),
    );
  }
}
