import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../core/constants/api_endpoints.dart';
import '../../../core/network/dio_client.dart';
import '../../../models/passenger_ride_models.dart';
import '../../ratings/screens/rate_driver_screen.dart';
import '../../support/screens/lost_items_screen.dart';
import '../../support/screens/support_complaints_screen.dart';
import '../passenger_ride_controller.dart';
import 'passenger_active_ride_screen.dart';

/// شاشة سجل الرحلات السابقة للعميل مع تفاصيل كل رحلة وإجراءات سريعة (تقييم، مفقودات، شكوى، إعادة حجز)
class RideHistoryScreen extends StatefulWidget {
  final VoidCallback? onRebookRequested;

  const RideHistoryScreen({super.key, this.onRebookRequested});

  @override
  State<RideHistoryScreen> createState() => _RideHistoryScreenState();
}

class _RideHistoryScreenState extends State<RideHistoryScreen> {
  final DioClient _dio = DioClient();
  List<PassengerActiveRideModel> _rides = [];
  bool _loading = true;
  String _filter = 'all';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await _dio.get(
        ApiEndpoints.rideHistory,
        queryParameters: _filter == 'all' ? null : {'status': _filter},
      );
      final body = res.data as Map<String, dynamic>;
      final raw = body['data'] as List<dynamic>? ?? const [];
      if (!mounted) return;
      setState(() {
        _rides = raw
            .whereType<Map<String, dynamic>>()
            .map(PassengerActiveRideModel.fromJson)
            .toList();
      });
    } catch (_) {
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _openRideDetailsSheet(PassengerActiveRideModel r) {
    final fare = r.finalFare ?? r.estimatedFare;
    final isDone = r.rideStatus == 'completed';

    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.white,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) {
        return Padding(
          padding: const EdgeInsets.fromLTRB(18, 14, 18, 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  margin: const EdgeInsets.only(bottom: 14),
                  decoration: BoxDecoration(
                    color: const Color(0xFFCBD5E1),
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
              ),
              Row(
                children: [
                  Text(
                    'تفاصيل الرحلة #${r.rideId}',
                    style: const TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.bold,
                      color: Color(0xFF0F172A),
                    ),
                  ),
                  const Spacer(),
                  Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(
                      color: isDone
                          ? const Color(0xFFD1FAE5)
                          : const Color(0xFFFEE2E2),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      isDone ? 'مكتملة' : 'ملغاة',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.bold,
                        color: isDone
                            ? const Color(0xFF047857)
                            : const Color(0xFFDC2626),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: const Color(0xFFF8FAFC),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Icon(Icons.person_rounded,
                            size: 18, color: Color(0xFF0F766E)),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'السائق: ${r.driverName}  ${r.plateNumber.isNotEmpty ? '(${r.plateNumber})' : ''}',
                            style: const TextStyle(fontWeight: FontWeight.bold),
                          ),
                        ),
                      ],
                    ),
                    const Divider(height: 18),
                    Row(
                      children: [
                        const Icon(Icons.trip_origin_rounded,
                            size: 17, color: Color(0xFF059669)),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            r.pickupAddress,
                            style: const TextStyle(fontSize: 13),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        const Icon(Icons.location_on_rounded,
                            size: 17, color: Color(0xFFEA580C)),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            r.dropoffAddress,
                            style: const TextStyle(fontSize: 13),
                          ),
                        ),
                      ],
                    ),
                    const Divider(height: 18),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          'المسافة: ${(r.actualDistanceKm ?? r.estimatedDistanceKm).toStringAsFixed(1)} كم',
                          style: const TextStyle(
                              fontSize: 12.5, color: Color(0xFF475569)),
                        ),
                        Text(
                          'الدفع: ${r.paymentMethod == 'wallet' ? 'المحفظة' : 'نقدي'}',
                          style: const TextStyle(
                              fontSize: 12.5, color: Color(0xFF475569)),
                        ),
                        Text(
                          '${fare.toStringAsFixed(0)} ر.ي',
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.bold,
                            color: Color(0xFF0F766E),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  if (isDone)
                    FilledButton.icon(
                      onPressed: () {
                        Navigator.of(ctx).pop();
                        Get.to(() => RateDriverScreen(completedRide: r));
                      },
                      icon: const Icon(Icons.star_rounded, size: 18),
                      label: const Text('تقييم السائق'),
                    ),
                  FilledButton.tonalIcon(
                    onPressed: () {
                      Navigator.of(ctx).pop();
                      Get.to(
                        () => LostItemsScreen(
                          initialRideId: r.rideId,
                          openReportOnStart: true,
                        ),
                      );
                    },
                    style: FilledButton.styleFrom(
                      backgroundColor: const Color(0xFFFEF3C7),
                      foregroundColor: const Color(0xFFB45309),
                    ),
                    icon: const Icon(Icons.work_outline_rounded, size: 18),
                    label: const Text('بلاغ مفقودات'),
                  ),
                  FilledButton.tonalIcon(
                    onPressed: () {
                      Navigator.of(ctx).pop();
                      Get.to(
                        () => SupportComplaintsScreen(
                          initialRideId: r.rideId,
                          openNewOnStart: true,
                        ),
                      );
                    },
                    style: FilledButton.styleFrom(
                      backgroundColor: const Color(0xFFFEE2E2),
                      foregroundColor: const Color(0xFFB91C1C),
                    ),
                    icon: const Icon(Icons.report_problem_outlined, size: 18),
                    label: const Text('تقديم شكوى'),
                  ),
                  OutlinedButton.icon(
                    onPressed: () {
                      Navigator.of(ctx).pop();
                      if (Get.isRegistered<PassengerRideController>()) {
                        final rideCtrl = Get.find<PassengerRideController>();
                        rideCtrl.pickupLat.value = r.pickupLatitude;
                        rideCtrl.pickupLng.value = r.pickupLongitude;
                        rideCtrl.pickupAddress.value = r.pickupAddress;
                        rideCtrl.dropoffLat.value = r.dropoffLatitude;
                        rideCtrl.dropoffLng.value = r.dropoffLongitude;
                        rideCtrl.dropoffAddress.value = r.dropoffAddress;
                        rideCtrl.focusLat.value = r.dropoffLatitude;
                        rideCtrl.focusLng.value = r.dropoffLongitude;
                        rideCtrl.cameraRecenterTrigger.value++;
                        rideCtrl.estimateFare();
                      }
                      if (widget.onRebookRequested != null) {
                        widget.onRebookRequested!();
                      } else {
                        Get.back();
                      }
                      Get.snackbar(
                        'تم تجهيز المسار',
                        'يمكنك الآن تأكيد طلب الرحلة بنفس المسار',
                        snackPosition: SnackPosition.TOP,
                        backgroundColor: const Color(0xFF0F766E),
                        colorText: Colors.white,
                        margin: const EdgeInsets.all(14),
                      );
                    },
                    icon: const Icon(Icons.replay_rounded, size: 18),
                    label: const Text('إعادة طلب المسار'),
                  ),
                ],
              ),
            ],
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final rideCtrl = Get.isRegistered<PassengerRideController>()
        ? Get.find<PassengerRideController>()
        : null;

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text(
          'رحلاتي',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
        centerTitle: true,
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
      ),
      body: Column(
        children: [
          if (rideCtrl != null)
            Obx(() {
              final hasActive = rideCtrl.activeRide.value != null ||
                  rideCtrl.pendingRequest.value != null;
              if (!hasActive) return const SizedBox.shrink();
              return Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                child: Material(
                  color: const Color(0xFF0F766E),
                  borderRadius: BorderRadius.circular(14),
                  child: InkWell(
                    onTap: () =>
                        Get.to(() => const PassengerActiveRideScreen()),
                    borderRadius: BorderRadius.circular(14),
                    child: const Padding(
                      padding: EdgeInsets.all(14),
                      child: Row(
                        children: [
                          Icon(Icons.local_taxi_rounded, color: Colors.white),
                          SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              'لديك رحلة نشطة الآن — اضغط للتتبع المباشر',
                              style: TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ),
                          Icon(
                            Icons.arrow_forward_ios_rounded,
                            color: Colors.white,
                            size: 16,
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              );
            }),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
            child: Wrap(
              spacing: 8,
              children: [
                _chip('الكل', 'all'),
                _chip('المكتملة', 'completed'),
                _chip('الملغاة', 'cancelled'),
              ],
            ),
          ),
          Expanded(
            child: _loading
                ? const Center(
                    child: CircularProgressIndicator(color: Color(0xFF0F766E)),
                  )
                : _rides.isEmpty
                    ? const Center(
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                              Icons.route_outlined,
                              size: 56,
                              color: Color(0xFF94A3B8),
                            ),
                            SizedBox(height: 10),
                            Text(
                              'لا توجد رحلات سابقة بعد',
                              style: TextStyle(
                                color: Color(0xFF475569),
                                fontWeight: FontWeight.bold,
                                fontSize: 15,
                              ),
                            ),
                            SizedBox(height: 4),
                            Text(
                              'ستظهر هنا جميع رحلاتك مع خيارات التقييم والمفقودات',
                              style: TextStyle(
                                color: Color(0xFF94A3B8),
                                fontSize: 12.5,
                              ),
                            ),
                          ],
                        ),
                      )
                    : RefreshIndicator(
                        onRefresh: _load,
                        child: ListView.separated(
                          padding: const EdgeInsets.all(16),
                          itemCount: _rides.length,
                          separatorBuilder: (_, _) =>
                              const SizedBox(height: 12),
                          itemBuilder: (_, i) {
                            final r = _rides[i];
                            final fare = r.finalFare ?? r.estimatedFare;
                            final isDone = r.rideStatus == 'completed';
                            return InkWell(
                              onTap: () => _openRideDetailsSheet(r),
                              borderRadius: BorderRadius.circular(16),
                              child: Container(
                                padding: const EdgeInsets.all(14),
                                decoration: BoxDecoration(
                                  color: Colors.white,
                                  borderRadius: BorderRadius.circular(16),
                                  border: Border.all(
                                    color: const Color(0xFFE2E8F0),
                                  ),
                                ),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        Text(
                                          'رحلة #${r.rideId} • ${r.driverName}',
                                          style: const TextStyle(
                                            fontWeight: FontWeight.bold,
                                          ),
                                        ),
                                        const Spacer(),
                                        Container(
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 10,
                                            vertical: 3,
                                          ),
                                          decoration: BoxDecoration(
                                            color: isDone
                                                ? const Color(0xFFD1FAE5)
                                                : const Color(0xFFFEE2E2),
                                            borderRadius:
                                                BorderRadius.circular(999),
                                          ),
                                          child: Text(
                                            isDone ? 'مكتملة' : 'ملغاة',
                                            style: TextStyle(
                                              fontSize: 11.5,
                                              fontWeight: FontWeight.bold,
                                              color: isDone
                                                  ? const Color(0xFF047857)
                                                  : const Color(0xFFDC2626),
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: 8),
                                    Row(
                                      children: [
                                        const Icon(
                                          Icons.trip_origin_rounded,
                                          size: 14,
                                          color: Color(0xFF059669),
                                        ),
                                        const SizedBox(width: 6),
                                        Expanded(
                                          child: Text(
                                            r.pickupAddress,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style:
                                                const TextStyle(fontSize: 13),
                                          ),
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: 4),
                                    Row(
                                      children: [
                                        const Icon(
                                          Icons.location_on_rounded,
                                          size: 14,
                                          color: Color(0xFFEA580C),
                                        ),
                                        const SizedBox(width: 6),
                                        Expanded(
                                          child: Text(
                                            r.dropoffAddress,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style:
                                                const TextStyle(fontSize: 13),
                                          ),
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: 10),
                                    Row(
                                      mainAxisAlignment:
                                          MainAxisAlignment.spaceBetween,
                                      children: [
                                        Text(
                                          '${(r.actualDistanceKm ?? r.estimatedDistanceKm).toStringAsFixed(1)} كم • ${r.paymentMethod == 'wallet' ? 'محفظة' : 'نقدي'}',
                                          style: const TextStyle(
                                            fontSize: 12,
                                            color: Color(0xFF64748B),
                                          ),
                                        ),
                                        Row(
                                          children: [
                                            Text(
                                              '${fare.toStringAsFixed(0)} ر.ي',
                                              style: const TextStyle(
                                                fontWeight: FontWeight.bold,
                                                color: Color(0xFF0F766E),
                                              ),
                                            ),
                                            const SizedBox(width: 6),
                                            const Icon(
                                              Icons.chevron_right_rounded,
                                              size: 18,
                                              color: Color(0xFF94A3B8),
                                            ),
                                          ],
                                        ),
                                      ],
                                    ),
                                  ],
                                ),
                              ),
                            );
                          },
                        ),
                      ),
          ),
        ],
      ),
    );
  }

  Widget _chip(String label, String value) {
    final sel = _filter == value;
    return ChoiceChip(
      label: Text(label),
      selected: sel,
      selectedColor: const Color(0xFF0F766E),
      labelStyle: TextStyle(
        color: sel ? Colors.white : const Color(0xFF334155),
        fontWeight: FontWeight.bold,
      ),
      onSelected: (_) {
        setState(() => _filter = value);
        _load();
      },
    );
  }
}
