import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../core/constants/api_endpoints.dart';
import '../../../core/network/dio_client.dart';
import '../../../models/ride_models.dart';
import '../ride_controller.dart';

/// شاشة سجل الرحلات السابقة (المكتملة والملغاة) والرحلات المجدولة القادمة
class RideHistoryScreen extends StatefulWidget {
  const RideHistoryScreen({super.key});

  @override
  State<RideHistoryScreen> createState() => _RideHistoryScreenState();
}

class _RideHistoryScreenState extends State<RideHistoryScreen>
    with SingleTickerProviderStateMixin {
  final DioClient _dioClient = DioClient();
  late final TabController _tabController;

  List<ActiveRideModel> _history = [];
  List<RideRequestModel> _scheduled = [];
  bool _loadingHistory = true;
  bool _loadingScheduled = true;
  String _statusFilter = 'all';

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
    _loadHistory();
    _loadScheduled();
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  Future<void> _loadHistory() async {
    setState(() => _loadingHistory = true);
    try {
      final query =
          _statusFilter == 'all' ? null : {'status': _statusFilter};
      final res = await _dioClient.get(
        ApiEndpoints.rideHistory,
        queryParameters: query,
      );
      final body = res.data as Map<String, dynamic>;
      final list = body['data'] as List<dynamic>? ?? const [];
      setState(() {
        _history = list
            .whereType<Map<String, dynamic>>()
            .map(ActiveRideModel.fromJson)
            .toList();
      });
    } catch (_) {
    } finally {
      if (mounted) setState(() => _loadingHistory = false);
    }
  }

  Future<void> _loadScheduled() async {
    setState(() => _loadingScheduled = true);
    try {
      final res = await _dioClient.get(ApiEndpoints.scheduledRideRequests);
      final body = res.data as Map<String, dynamic>;
      final list = body['data'] as List<dynamic>? ?? const [];
      setState(() {
        _scheduled = list
            .whereType<Map<String, dynamic>>()
            .map(RideRequestModel.fromJson)
            .toList();
      });
    } catch (_) {
    } finally {
      if (mounted) setState(() => _loadingScheduled = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final rideController = Get.isRegistered<RideController>()
        ? Get.find<RideController>()
        : Get.put(RideController());

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text('سجل الرحلات والمجدولة'),
        centerTitle: true,
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        bottom: TabBar(
          controller: _tabController,
          labelColor: const Color(0xFF0F766E),
          indicatorColor: const Color(0xFF0F766E),
          tabs: const [
            Tab(icon: Icon(Icons.history_rounded), text: 'سجل الرحلات'),
            Tab(icon: Icon(Icons.schedule_rounded), text: 'الرحلات المجدولة'),
          ],
        ),
      ),
      body: TabBarView(
        controller: _tabController,
        children: [
          // التبويب 1: سجل الرحلات السابقة
          Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
                child: Wrap(
                  spacing: 8,
                  children: [
                    _FilterChipBtn(
                      label: 'الكل',
                      selected: _statusFilter == 'all',
                      onTap: () {
                        setState(() => _statusFilter = 'all');
                        _loadHistory();
                      },
                    ),
                    _FilterChipBtn(
                      label: 'المكتملة',
                      selected: _statusFilter == 'completed',
                      onTap: () {
                        setState(() => _statusFilter = 'completed');
                        _loadHistory();
                      },
                    ),
                    _FilterChipBtn(
                      label: 'الملغاة',
                      selected: _statusFilter == 'cancelled',
                      onTap: () {
                        setState(() => _statusFilter = 'cancelled');
                        _loadHistory();
                      },
                    ),
                  ],
                ),
              ),
              Expanded(
                child: _loadingHistory
                    ? const Center(child: CircularProgressIndicator())
                    : _history.isEmpty
                        ? const Center(
                            child: Text(
                              'لا توجد رحلات في السجل حالياً',
                              style: TextStyle(color: Color(0xFF64748B)),
                            ),
                          )
                        : RefreshIndicator(
                            onRefresh: _loadHistory,
                            child: ListView.separated(
                              padding: const EdgeInsets.all(16),
                              itemCount: _history.length,
                              separatorBuilder: (_, _) =>
                                  const SizedBox(height: 12),
                              itemBuilder: (_, i) =>
                                  _HistoryRideCard(ride: _history[i]),
                            ),
                          ),
              ),
            ],
          ),

          // التبويب 2: الرحلات المجدولة والقادمة
          _loadingScheduled
              ? const Center(child: CircularProgressIndicator())
              : _scheduled.isEmpty
                  ? Center(
                      child: Padding(
                        padding: const EdgeInsets.all(24),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.event_available_outlined,
                                size: 52, color: Color(0xFF94A3B8)),
                            const SizedBox(height: 10),
                            const Text(
                              'لا توجد رحلات مجدولة قادمة حالياً',
                              style: TextStyle(
                                  fontWeight: FontWeight.bold, fontSize: 16),
                            ),
                            const SizedBox(height: 6),
                            const Text(
                              'ستظهر هنا أي رحلات مجدولة أو طلبات قادمة فور توفرها مع تنبيه قبل الموعد.',
                              textAlign: TextAlign.center,
                              style: TextStyle(color: Color(0xFF64748B)),
                            ),
                            const SizedBox(height: 14),
                            OutlinedButton.icon(
                              onPressed: _loadScheduled,
                              icon: const Icon(Icons.refresh_rounded),
                              label: const Text('تحديث القائمة'),
                            ),
                          ],
                        ),
                      ),
                    )
                  : RefreshIndicator(
                      onRefresh: _loadScheduled,
                      child: ListView.separated(
                        padding: const EdgeInsets.all(16),
                        itemCount: _scheduled.length,
                        separatorBuilder: (_, _) =>
                            const SizedBox(height: 12),
                        itemBuilder: (_, i) {
                          final req = _scheduled[i];
                          return Container(
                            padding: const EdgeInsets.all(15),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(16),
                              border:
                                  Border.all(color: const Color(0xFF99F6E4)),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Row(
                                  children: [
                                    const Icon(Icons.schedule_rounded,
                                        color: Color(0xFF0F766E)),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: Text(
                                        req.passengerName,
                                        style: const TextStyle(
                                            fontWeight: FontWeight.bold,
                                            fontSize: 15),
                                      ),
                                    ),
                                    Text(
                                      '${req.estimatedFare.toStringAsFixed(0)} ر.ي',
                                      style: const TextStyle(
                                        fontWeight: FontWeight.bold,
                                        color: Color(0xFF0F766E),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 8),
                                Text('من: ${req.pickupAddress}',
                                    style: const TextStyle(fontSize: 13)),
                                Text('إلى: ${req.dropoffAddress}',
                                    style: const TextStyle(fontSize: 13)),
                                const SizedBox(height: 10),
                                FilledButton(
                                  onPressed: () =>
                                      rideController.acceptRequest(req),
                                  child: const Text('قبول الرحلة'),
                                ),
                              ],
                            ),
                          );
                        },
                      ),
                    ),
        ],
      ),
    );
  }
}

class _FilterChipBtn extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _FilterChipBtn({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return ChoiceChip(
      label: Text(label),
      selected: selected,
      onSelected: (_) => onTap(),
      selectedColor: const Color(0xFF0F766E),
      labelStyle: TextStyle(
        color: selected ? Colors.white : const Color(0xFF334155),
        fontWeight: FontWeight.bold,
      ),
    );
  }
}

class _HistoryRideCard extends StatelessWidget {
  final ActiveRideModel ride;

  const _HistoryRideCard({required this.ride});

  @override
  Widget build(BuildContext context) {
    final isCompleted = ride.rideStatus == 'completed';
    final isCancelled = ride.rideStatus == 'cancelled';
    final badgeBg = isCompleted
        ? const Color(0xFFD1FAE5)
        : isCancelled
            ? const Color(0xFFFEE2E2)
            : const Color(0xFFDBEAFE);
    final badgeFg = isCompleted
        ? const Color(0xFF047857)
        : isCancelled
            ? const Color(0xFFDC2626)
            : const Color(0xFF1D4ED8);
    final statusLabel = isCompleted
        ? 'مكتملة'
        : isCancelled
            ? 'ملغاة'
            : 'نشطة (${ride.rideStatus})';
    final fare = ride.finalFare ?? ride.estimatedFare;
    final dist = ride.actualDistanceKm ?? ride.estimatedDistanceKm;
    final dur = ride.actualDurationMinutes ?? ride.estimatedDurationMinutes;
    final payLabel = ride.paymentMethod == 'wallet' ? 'محفظة' : 'نقدي';

    return Container(
      padding: const EdgeInsets.all(15),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFFE2E8F0)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(
                'رحلة #${ride.rideId} • ${ride.passengerName}',
                style: const TextStyle(
                  fontWeight: FontWeight.bold,
                  fontSize: 14.5,
                  color: Color(0xFF0F172A),
                ),
              ),
              const Spacer(),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: badgeBg,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  statusLabel,
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.bold,
                    color: badgeFg,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text('من: ${ride.pickupAddress}',
              style: const TextStyle(fontSize: 13, color: Color(0xFF334155))),
          const SizedBox(height: 4),
          Text('إلى: ${ride.dropoffAddress}',
              style: const TextStyle(fontSize: 13, color: Color(0xFF334155))),
          const SizedBox(height: 10),
          const Divider(height: 1),
          const SizedBox(height: 8),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                '${dist.toStringAsFixed(1)} كم • $dur د • الدفع: $payLabel',
                style: const TextStyle(fontSize: 12, color: Color(0xFF64748B)),
              ),
              Text(
                '${fare.toStringAsFixed(0)} ر.ي',
                style: const TextStyle(
                  fontSize: 14.5,
                  fontWeight: FontWeight.bold,
                  color: Color(0xFF0F766E),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
