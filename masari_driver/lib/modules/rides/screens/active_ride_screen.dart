import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../core/utils/geo_utils.dart';
import '../../../models/ride_models.dart';
import '../../home/driver_home_controller.dart';
import '../../home/widgets/ibb_interactive_map.dart';
import '../ride_controller.dart';

/// شاشة تنفيذ الرحلة النشطة للسائق (accepted -> arriving -> in_progress -> completed)
class ActiveRideScreen extends StatelessWidget {
  const ActiveRideScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final rideController = Get.isRegistered<RideController>()
        ? Get.find<RideController>()
        : Get.put(RideController(), permanent: true);
    final homeController = Get.isRegistered<DriverHomeController>()
        ? Get.find<DriverHomeController>()
        : Get.put(DriverHomeController(), permanent: true);

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text('الرحلة النشطة'),
        centerTitle: true,
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
      ),
      body: SafeArea(
        child: Obx(() {
          final ride = rideController.activeRide.value;
          if (ride == null) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(
                      Icons.directions_car_outlined,
                      size: 56,
                      color: Color(0xFF94A3B8),
                    ),
                    const SizedBox(height: 12),
                    const Text(
                      'لا توجد رحلة نشطة حالياً',
                      style: TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF0F172A),
                      ),
                    ),
                    const SizedBox(height: 16),
                    FilledButton(
                      onPressed: () => Get.back(),
                      child: const Text('العودة للوحة السائق'),
                    ),
                  ],
                ),
              ),
            );
          }

          final stageInfo = _stageMetadata(ride.rideStatus);
          final isDropoffStage = ride.rideStatus == 'in_progress';
          final fresh = homeController.hasFreshLocation.value;
          final liveDistanceMeters = GeoUtils.calculateDistanceMeters(
            homeController.currentLat.value,
            homeController.currentLng.value,
            isDropoffStage ? ride.dropoffLatitude : ride.pickupLatitude,
            isDropoffStage ? ride.dropoffLongitude : ride.pickupLongitude,
          );
          final liveEta = GeoUtils.estimateEtaMinutes(liveDistanceMeters);
          final isNearPickup = fresh && ride.rideStatus == 'accepted' &&
              liveDistanceMeters <= RideController.proximityThresholdMeters;
          final isNearDropoff = fresh && ride.rideStatus == 'in_progress' &&
              liveDistanceMeters <= RideController.proximityThresholdMeters;

          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              // 1. شريط حالة الرحلة الحالية ومراحلها
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: stageInfo.gradient,
                    begin: Alignment.topRight,
                    end: Alignment.bottomLeft,
                  ),
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 5,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.2),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            'رحلة #${ride.rideId} • ${stageInfo.badge}',
                            style: const TextStyle(
                              color: Colors.white,
                              fontWeight: FontWeight.bold,
                              fontSize: 12.5,
                            ),
                          ),
                        ),
                        const Spacer(),
                        if (rideController.rideLocationBroadcastCount.value > 0)
                          Text(
                            'رصد مؤكد (${rideController.rideLocationBroadcastCount.value})',
                            style: const TextStyle(
                              color: Color(0xFFE2E8F0),
                              fontSize: 11.5,
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Text(
                      stageInfo.headline,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 19,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      stageInfo.subtext,
                      style: const TextStyle(
                        color: Color(0xFFE2E8F0),
                        fontSize: 13,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),

              // شريط التنبيه الذكي البارز أعلى الخريطة عند الاقتراب (< 200 متر)
              if (isNearPickup || isNearDropoff) ...[
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 14,
                    vertical: 12,
                  ),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFEF3C7),
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(
                      color: const Color(0xFFD97706),
                      width: 1.5,
                    ),
                  ),
                  child: Row(
                    children: [
                      const Icon(
                        Icons.notifications_active_rounded,
                        color: Color(0xFFB45309),
                        size: 26,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          isNearPickup
                              ? 'أنت قريب جداً من موقع الراكب - تبعد ${liveDistanceMeters.round()} متر'
                              : 'أنت قريب جداً من الوجهة - تبعد ${liveDistanceMeters.round()} متر',
                          style: const TextStyle(
                            color: Color(0xFF92400E),
                            fontWeight: FontWeight.bold,
                            fontSize: 13,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      FilledButton(
                        onPressed: rideController.isUpdatingStatus.value
                            ? null
                            : () => rideController.updateRideStatus(
                                  isNearPickup ? 'arriving' : 'completed',
                                ),
                        style: FilledButton.styleFrom(
                          backgroundColor: const Color(0xFFD97706),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 8,
                          ),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(10),
                          ),
                        ),
                        child: Text(
                          isNearPickup ? 'وصلت للراكب' : 'إنهاء الرحلة',
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
              ],

              // 2. الخريطة التفاعلية مع علامتي الراكب والوجهة وخط المسار المباشر والـ ETA
              Text(fresh
                  ? 'الخط والمسافة تقريبيان ولا يمثلان طريق الملاحة'
                  : 'لا يوجد رصد حديث. حدّد موقعك أو فعّل GPS'),
              IbbInteractiveMap(
                latitude: homeController.currentLat.value,
                longitude: homeController.currentLng.value,
                heading: homeController.currentHeading.value,
                isOnline: true,
                pickupLatitude: ride.pickupLatitude,
                pickupLongitude: ride.pickupLongitude,
                pickupLabel: 'الراكب: ${ride.passengerName}',
                dropoffLatitude: ride.dropoffLatitude,
                dropoffLongitude: ride.dropoffLongitude,
                dropoffLabel: 'الوجهة',
                activeTarget: isDropoffStage ? 'dropoff' : 'pickup',
                remainingDistanceText:
                    fresh ? GeoUtils.formatDistanceArabic(liveDistanceMeters) : null,
                etaMinutes: fresh ? liveEta : null,
                isNearTarget: isNearPickup || isNearDropoff,
                onSelectLocation: (lat, lng) {
                  homeController.updatePinFromMap(lat, lng);
                  rideController.emitActiveRideLocationNow();
                },
                onRecenter: () {
                  homeController.recenterOnIbb();
                  rideController.emitActiveRideLocationNow();
                },
              ),
              const SizedBox(height: 14),

              // 3. بطاقة بيانات الراكب والمسار والأجرة
              _RideDetailsCard(ride: ride),
              const SizedBox(height: 16),

              // 4. زر الانتقال للمرحلة التالية
              if (stageInfo.nextStatus != null)
                FilledButton.icon(
                  onPressed: rideController.isUpdatingStatus.value
                      ? null
                      : () =>
                          rideController.updateRideStatus(stageInfo.nextStatus!),
                  style: FilledButton.styleFrom(
                    backgroundColor: stageInfo.actionColor,
                    foregroundColor: Colors.white,
                    minimumSize: const Size.fromHeight(54),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(16),
                    ),
                  ),
                  icon: rideController.isUpdatingStatus.value
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(
                            strokeWidth: 2.3,
                            color: Colors.white,
                          ),
                        )
                      : Icon(stageInfo.actionIcon),
                  label: Text(
                    stageInfo.actionLabel,
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
              const SizedBox(height: 10),

              // 5. زر إلغاء الرحلة مع إدخال السبب
              OutlinedButton.icon(
                onPressed: rideController.isUpdatingStatus.value
                    ? null
                    : () => _openCancelDialog(context, rideController),
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size.fromHeight(48),
                  foregroundColor: const Color(0xFFDC2626),
                  side: const BorderSide(color: Color(0xFFFCA5A5)),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
                icon: const Icon(Icons.cancel_outlined, size: 20),
                label: const Text(
                  'إلغاء الرحلة',
                  style: TextStyle(fontWeight: FontWeight.bold),
                ),
              ),
            ],
          );
        }),
      ),
    );
  }

  void _openCancelDialog(BuildContext context, RideController rideController) {
    final reasonController = TextEditingController();
    Get.dialog(
      AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
        title: const Text(
          'إلغاء الرحلة',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'هل أنت متأكد من إلغاء الرحلة الحالية؟ يمكنك كتابة سبب الإلغاء:',
              style: TextStyle(fontSize: 13.5, color: Color(0xFF475569)),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: reasonController,
              maxLines: 2,
              decoration: const InputDecoration(
                labelText: 'سبب الإلغاء (اختياري)',
                hintText: 'مثال: تعذر الوصول لموقع الراكب',
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Get.back(),
            child: const Text('تراجع'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: const Color(0xFFDC2626),
            ),
            onPressed: () {
              final reason = reasonController.text.trim().isNotEmpty
                  ? reasonController.text.trim()
                  : 'تم الإلغاء من قِبل السائق';
              Get.back();
              rideController.updateRideStatus(
                'cancelled',
                cancellationReason: reason,
              );
            },
            child: const Text('تأكيد الإلغاء'),
          ),
        ],
      ),
    );
  }

  _StageMetadata _stageMetadata(String status) {
    switch (status) {
      case 'accepted':
        return const _StageMetadata(
          badge: 'تم القبول (accepted)',
          headline: 'توجه الآن إلى موقع الراكب',
          subtext: 'عند وصولك لنقطة الانطلاق اضغط على الزر أدناه لإشعار الراكب.',
          gradient: [Color(0xFF0F766E), Color(0xFF115E59)],
          nextStatus: 'arriving',
          actionLabel: 'وصلت لموقع العميل',
          actionIcon: Icons.where_to_vote_rounded,
          actionColor: Color(0xFF0F766E),
        );
      case 'arriving':
        return const _StageMetadata(
          badge: 'في نقطة الالتقاء (arriving)',
          headline: 'بانتظار صعود الراكب',
          subtext: 'بمجرد صعود الراكب للمركبة اضغط «بدء الرحلة» للانطلاق نحو الوجهة.',
          gradient: [Color(0xFF1D4ED8), Color(0xFF1E40AF)],
          nextStatus: 'in_progress',
          actionLabel: 'بدء الرحلة',
          actionIcon: Icons.play_arrow_rounded,
          actionColor: Color(0xFF1D4ED8),
        );
      case 'in_progress':
      default:
        return const _StageMetadata(
          badge: 'الرحلة جارية (in_progress)',
          headline: 'في الطريق إلى الوجهة',
          subtext: 'عند الوصول للوجهة اضغط «إنهاء الرحلة وتحصيل الأجرة» لحساب الأجرة النهائية.',
          gradient: [Color(0xFF059669), Color(0xFF047857)],
          nextStatus: 'completed',
          actionLabel: 'إنهاء الرحلة وتحصيل الأجرة',
          actionIcon: Icons.flag_rounded,
          actionColor: Color(0xFF059669),
        );
    }
  }
}

class _StageMetadata {
  final String badge;
  final String headline;
  final String subtext;
  final List<Color> gradient;
  final String? nextStatus;
  final String actionLabel;
  final IconData actionIcon;
  final Color actionColor;

  const _StageMetadata({
    required this.badge,
    required this.headline,
    required this.subtext,
    required this.gradient,
    required this.nextStatus,
    required this.actionLabel,
    required this.actionIcon,
    required this.actionColor,
  });
}

class _RideDetailsCard extends StatelessWidget {
  final ActiveRideModel ride;

  const _RideDetailsCard({required this.ride});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: const Color(0xFFE2E8F0)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const CircleAvatar(
                radius: 22,
                backgroundColor: Color(0xFFF0FDFA),
                child: Icon(Icons.person_rounded, color: Color(0xFF0F766E)),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      ride.passengerName,
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF0F172A),
                      ),
                    ),
                    if (ride.passengerPhone.isNotEmpty)
                      Text(
                        ride.passengerPhone,
                        style: const TextStyle(
                          fontSize: 13,
                          color: Color(0xFF64748B),
                        ),
                      ),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                decoration: BoxDecoration(
                  color: const Color(0xFFF0FDFA),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: const Color(0xFF99F6E4)),
                ),
                child: Text(
                  '${ride.estimatedFare.toStringAsFixed(0)} ريال',
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.bold,
                    color: Color(0xFF0F766E),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          const Divider(height: 1),
          const SizedBox(height: 12),
          _AddressRow(
            icon: Icons.trip_origin_rounded,
            iconColor: const Color(0xFF059669),
            label: 'نقطة الانطلاق',
            address: ride.pickupAddress,
          ),
          const SizedBox(height: 10),
          _AddressRow(
            icon: Icons.location_on_rounded,
            iconColor: const Color(0xFFDC2626),
            label: 'الوجهة',
            address: ride.dropoffAddress,
          ),
          const SizedBox(height: 12),
          const Divider(height: 1),
          const SizedBox(height: 10),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'المسافة التقديرية: ${ride.estimatedDistanceKm.toStringAsFixed(1)} كم',
                style: const TextStyle(fontSize: 12.5, color: Color(0xFF475569)),
              ),
              Text(
                'المدة: ${ride.estimatedDurationMinutes} د  •  الدفع: نقداً',
                style: const TextStyle(fontSize: 12.5, color: Color(0xFF475569)),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _AddressRow extends StatelessWidget {
  final IconData icon;
  final Color iconColor;
  final String label;
  final String address;

  const _AddressRow({
    required this.icon,
    required this.iconColor,
    required this.label,
    required this.address,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 19, color: iconColor),
        const SizedBox(width: 8),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: const TextStyle(fontSize: 11.5, color: Color(0xFF64748B)),
              ),
              Text(
                address,
                style: const TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w600,
                  color: Color(0xFF0F172A),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
