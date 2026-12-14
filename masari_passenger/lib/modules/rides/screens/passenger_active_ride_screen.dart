import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:get/get.dart';

import '../../home/widgets/ibb_interactive_map.dart';
import '../passenger_ride_controller.dart';

/// شاشة تتبع الرحلة النشطة للعميل (بانتظار قبول سائق -> السائق في الطريق -> وصل -> بدأت الرحلة)
class PassengerActiveRideScreen extends StatelessWidget {
  const PassengerActiveRideScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final rideCtrl = Get.isRegistered<PassengerRideController>()
        ? Get.find<PassengerRideController>()
        : Get.put(PassengerRideController(), permanent: true);

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text('تتبع الرحلة'),
        centerTitle: true,
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        actions: [
          IconButton(
            tooltip: 'تحديث الحالة',
            onPressed: () => rideCtrl.checkActiveRide(),
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      body: SafeArea(
        child: Obx(() {
          final ride = rideCtrl.activeRide.value;
          final pending = rideCtrl.pendingRequest.value;

          if (ride == null && pending == null) {
            return Center(
              child: FilledButton(
                onPressed: () => Get.back(),
                child: const Text('العودة للرئيسية'),
              ),
            );
          }

          final isWaiting = ride == null && pending != null;
          final statusTitle = isWaiting
              ? 'بانتظار قبول سائق...'
              : switch (ride!.rideStatus) {
                  'accepted' => 'السائق في الطريق إليك',
                  'arriving' => 'السائق وصل إلى نقطة الانطلاق!',
                  'in_progress' => 'بدأت الرحلة — في الطريق للوجهة',
                  _ => 'حالة الرحلة: ${ride.rideStatus}',
                };

          final pickupLat =
              ride?.pickupLatitude ?? pending!.pickupLatitude;
          final pickupLng =
              ride?.pickupLongitude ?? pending!.pickupLongitude;
          final dropoffLat =
              ride?.dropoffLatitude ?? pending!.dropoffLatitude;
          final dropoffLng =
              ride?.dropoffLongitude ?? pending!.dropoffLongitude;

          final distText = rideCtrl.formattedLiveDistanceArabic;
          final etaText = rideCtrl.formattedLiveEtaArabic;
          final arrivedBanner = rideCtrl.isDriverArrivedNearby.value ||
              ride?.rideStatus == 'arriving';

          final hudText = (distText.isNotEmpty && etaText.isNotEmpty)
              ? '$distText • $etaText'
              : isWaiting
                  ? 'جارٍ البحث عن أقرب سائق في إب...'
                  : 'بانتظار الإحداثية الحية من جهاز السائق...';

          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              // شريط حالة الرحلة
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: isWaiting
                        ? const [Color(0xFFD97706), Color(0xFFB45309)]
                        : const [Color(0xFF0F766E), Color(0xFF115E59)],
                  ),
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Row(
                  children: [
                    Icon(
                      isWaiting
                          ? Icons.hourglass_top_rounded
                          : Icons.local_taxi_rounded,
                      color: Colors.white,
                      size: 32,
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            statusTitle,
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 17,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            isWaiting
                                ? 'الأجرة التقديرية: ${pending.estimatedFare.toStringAsFixed(0)} ريال يمني'
                                : 'رحلة #${ride!.rideId} • الأجرة التقديرية: ${ride.estimatedFare.toStringAsFixed(0)} ريال',
                            style: const TextStyle(
                                color: Color(0xFFCCFBF1), fontSize: 13),
                          ),
                        ],
                      ),
                    ),
                    if (isWaiting)
                      const SizedBox(
                        width: 22,
                        height: 22,
                        child: CircularProgressIndicator(
                            strokeWidth: 2.2, color: Colors.white),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 14),

              // تنبيه وصول السائق عند نقطة الالتقاء (< 50 متر أو حالة arriving)
              if (arrivedBanner) ...[
                Container(
                  padding: const EdgeInsets.all(14),
                  margin: const EdgeInsets.only(bottom: 12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFD1FAE5),
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: const Color(0xFF059669), width: 1.5),
                  ),
                  child: const Row(
                    children: [
                      Icon(Icons.notifications_active_rounded,
                          color: Color(0xFF047857), size: 26),
                      SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          'السائق وصل إلى نقطتك الآن! يرجى التوجه نحو المركبة.',
                          style: TextStyle(
                            color: Color(0xFF065F46),
                            fontWeight: FontWeight.bold,
                            fontSize: 13.5,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],

              // الخريطة الحية مع موقع السائق المتحرك بسلاسة والمسار الديناميكي
              IbbInteractiveMap(
                centerLatitude: rideCtrl.liveDriverLat.value ?? pickupLat,
                centerLongitude: rideCtrl.liveDriverLng.value ?? pickupLng,
                pickupLatitude: pickupLat,
                pickupLongitude: pickupLng,
                dropoffLatitude: dropoffLat,
                dropoffLongitude: dropoffLng,
                driverLatitude: rideCtrl.liveDriverLat.value,
                driverLongitude: rideCtrl.liveDriverLng.value,
                driverHeading: rideCtrl.liveDriverHeading.value,
                activeRideStatus: ride?.rideStatus,
                topPlaceLabel: (distText.isNotEmpty && etaText.isNotEmpty)
                    ? '$distText • $etaText'
                    : null,
                topLabelColor: arrivedBanner
                    ? const Color(0xFF059669)
                    : const Color(0xFF0284C7),
                topLabelIcon: Icons.directions_car_filled_rounded,
                bottomHudText: hudText,
              ),
              const SizedBox(height: 14),

              // بطاقة بيانات السائق والمركبة عند قبول الطلب
              if (ride != null)
                Container(
                  padding: const EdgeInsets.all(16),
                  margin: const EdgeInsets.only(bottom: 14),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: const Color(0xFF99F6E4)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'بيانات السائق والمركبة',
                        style: TextStyle(
                          fontWeight: FontWeight.bold,
                          color: Color(0xFF0F766E),
                        ),
                      ),
                      const SizedBox(height: 10),
                      Row(
                        children: [
                          const CircleAvatar(
                            radius: 24,
                            backgroundColor: Color(0xFFF0FDFA),
                            child: Icon(Icons.person_rounded,
                                color: Color(0xFF0F766E)),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  ride.driverName,
                                  style: const TextStyle(
                                    fontSize: 16,
                                    fontWeight: FontWeight.bold,
                                  ),
                                ),
                                if (ride.driverPhone.isNotEmpty)
                                  Text(
                                    ride.driverPhone,
                                    style: const TextStyle(
                                        color: Color(0xFF64748B), fontSize: 13),
                                  ),
                              ],
                            ),
                          ),
                          Container(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 10, vertical: 6),
                            decoration: BoxDecoration(
                              color: const Color(0xFFF1F5F9),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Text(
                              ride.plateNumber.isNotEmpty
                                  ? ride.plateNumber
                                  : 'مركبة مساري',
                              style: const TextStyle(
                                fontWeight: FontWeight.bold,
                                fontSize: 12.5,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              ride.vehicleSummary,
                              style: const TextStyle(
                                  fontSize: 13, color: Color(0xFF475569)),
                            ),
                          ),
                          if (ride.driverPhone.isNotEmpty)
                            FilledButton.tonalIcon(
                              onPressed: () {
                                Clipboard.setData(
                                  ClipboardData(text: ride.driverPhone),
                                );
                                Get.snackbar(
                                  'التواصل مع السائق',
                                  'تم نسخ رقم الكابتن: ${ride.driverPhone}',
                                  snackPosition: SnackPosition.TOP,
                                  backgroundColor: const Color(0xFF0F766E),
                                  colorText: Colors.white,
                                  margin: const EdgeInsets.all(14),
                                );
                              },
                              icon: const Icon(Icons.phone_rounded, size: 16),
                              label: const Text('اتصال / نسخ الرقم'),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),

              // تفاصيل المسار
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'من: ${ride?.pickupAddress ?? pending!.pickupAddress}',
                      style: const TextStyle(
                          fontWeight: FontWeight.w600, fontSize: 13.5),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'إلى: ${ride?.dropoffAddress ?? pending!.dropoffAddress}',
                      style: const TextStyle(
                          fontWeight: FontWeight.w600, fontSize: 13.5),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // زر نداء الاستغاثة SOS أثناء الرحلة النشطة (جدول sos_alerts)
              if (ride != null) ...[
                FilledButton.icon(
                  onPressed: () => rideCtrl.triggerSosAlert(),
                  style: FilledButton.styleFrom(
                    minimumSize: const Size.fromHeight(46),
                    backgroundColor: const Color(0xFFB91C1C),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  icon: const Icon(Icons.sos_rounded),
                  label: const Text(
                    'نداء استغاثة طارئ (SOS)',
                    style: TextStyle(fontWeight: FontWeight.bold),
                  ),
                ),
                const SizedBox(height: 10),
              ],

              // زر إلغاء الرحلة
              OutlinedButton.icon(
                onPressed: rideCtrl.isCancelling.value
                    ? null
                    : () => _openCancelDialog(rideCtrl),
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size.fromHeight(48),
                  foregroundColor: const Color(0xFFDC2626),
                  side: const BorderSide(color: Color(0xFFFCA5A5)),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
                icon: const Icon(Icons.cancel_outlined),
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

  void _openCancelDialog(PassengerRideController rideCtrl) {
    final reasonCtrl = TextEditingController();
    Get.dialog(
      AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
        title: const Text('إلغاء الرحلة',
            style: TextStyle(fontWeight: FontWeight.bold)),
        content: TextField(
          controller: reasonCtrl,
          decoration: const InputDecoration(
            labelText: 'سبب الإلغاء (اختياري)',
            hintText: 'مثال: تأخر السائق أو تغيير الوجهة',
          ),
        ),
        actions: [
          TextButton(onPressed: () => Get.back(), child: const Text('تراجع')),
          FilledButton(
            style: FilledButton.styleFrom(
                backgroundColor: const Color(0xFFDC2626)),
            onPressed: () {
              final r = reasonCtrl.text;
              Get.back();
              rideCtrl.cancelActiveRide(r);
            },
            child: const Text('تأكيد الإلغاء'),
          ),
        ],
      ),
    );
  }
}
