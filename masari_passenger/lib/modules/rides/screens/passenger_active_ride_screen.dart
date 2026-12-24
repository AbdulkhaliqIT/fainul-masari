import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:get/get.dart';

import '../../auth/passenger_auth_controller.dart';
import '../../home/widgets/ibb_interactive_map.dart';
import '../passenger_ride_controller.dart';

/// شاشة تتبع الرحلة النشطة للعميل (بانتظار قبول سائق -> السائق في الطريق -> وصل -> بدأت الرحلة)
/// تشمل: شريط المراحل التفاعلي، التتبع اللحظي، مشاركة مسار الرحلة (FR-P08)، ونداء الاستغاثة SOS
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
        title: const Text(
          'تتبع الرحلة المباشر',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
        centerTitle: true,
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        actions: [
          IconButton(
            tooltip: 'تحديث الحالة',
            onPressed: () => rideCtrl.checkActiveRide(),
            icon: const Icon(Icons.refresh_rounded, color: Color(0xFF0F766E)),
          ),
        ],
      ),
      body: SafeArea(
        child: Obx(() {
          final ride = rideCtrl.activeRide.value;
          final pending = rideCtrl.pendingRequest.value;

          if (ride == null && pending == null) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(
                      Icons.check_circle_outline_rounded,
                      size: 64,
                      color: Color(0xFF0F766E),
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
                    FilledButton.icon(
                      onPressed: () => Get.back(),
                      icon: const Icon(Icons.home_rounded),
                      label: const Text('العودة للرئيسية'),
                    ),
                  ],
                ),
              ),
            );
          }

          final isWaiting = ride == null && pending != null;
          final currentStep = isWaiting
              ? 0
              : switch (ride!.rideStatus) {
                  'accepted' => 1,
                  'arriving' => 2,
                  'in_progress' => 3,
                  _ => 1,
                };

          final statusTitle = isWaiting
              ? 'جارٍ البحث عن أقرب سائق...'
              : switch (ride!.rideStatus) {
                  'accepted' => 'السائق في الطريق إليك',
                  'arriving' => 'السائق وصل إلى نقطة الانطلاق!',
                  'in_progress' => 'بدأت الرحلة — في الطريق للوجهة',
                  _ => 'حالة الرحلة: ${ride.rideStatus}',
                };

          final pickupLat = ride?.pickupLatitude ?? pending!.pickupLatitude;
          final pickupLng = ride?.pickupLongitude ?? pending!.pickupLongitude;
          final dropoffLat = ride?.dropoffLatitude ?? pending!.dropoffLatitude;
          final dropoffLng =
              ride?.dropoffLongitude ?? pending!.dropoffLongitude;

          final live = rideCtrl.hasLiveFix;
          final last = rideCtrl.lastDriverLocationTime.value?.toLocal();
          final distText = live ? rideCtrl.formattedLiveDistanceArabic : '';
          final etaText = live ? rideCtrl.formattedLiveEtaArabic : '';
          final arrivedBanner = (live && rideCtrl.isDriverArrivedNearby.value) ||
              ride?.rideStatus == 'arriving';

          final hudText = (distText.isNotEmpty && etaText.isNotEmpty)
              ? '$distText • $etaText'
              : isWaiting
                  ? 'جارٍ مطابقة طلبك مع أقرب سائق متاح في إب...'
                  : !rideCtrl.trackingConnected
                      ? 'التتبع غير متصل'
                      : last != null ? 'موقع قديم' : 'بانتظار موقع السائق...';

          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              // 1. بطاقة حالة الرحلة + مؤشر المراحل الواضح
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
                child: Column(
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.18),
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: Icon(
                            isWaiting
                                ? Icons.hourglass_top_rounded
                                : Icons.local_taxi_rounded,
                            color: Colors.white,
                            size: 28,
                          ),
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
                                  fontSize: 16.5,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                isWaiting
                                    ? 'الأجرة المسبقة: ${pending.estimatedFare.toStringAsFixed(0)} ريال يمني'
                                    : 'رحلة #${ride!.rideId} • الأجرة: ${ride.estimatedFare.toStringAsFixed(0)} ريال',
                                style: const TextStyle(
                                  color: Color(0xFFCCFBF1),
                                  fontSize: 13,
                                ),
                              ),
                            ],
                          ),
                        ),
                        if (isWaiting)
                          const SizedBox(
                            width: 22,
                            height: 22,
                            child: CircularProgressIndicator(
                              strokeWidth: 2.2,
                              color: Colors.white,
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    _RideStatusStepper(currentStep: currentStep),
                  ],
                ),
              ),
              const SizedBox(height: 12),

              // 2. تنبيه وصول السائق عند نقطة الالتقاء (< 50 متر أو حالة arriving)
              if (arrivedBanner) ...[
                Container(
                  padding: const EdgeInsets.all(14),
                  margin: const EdgeInsets.only(bottom: 12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFD1FAE5),
                    borderRadius: BorderRadius.circular(16),
                    border:
                        Border.all(color: const Color(0xFF059669), width: 1.5),
                  ),
                  child: const Row(
                    children: [
                      Icon(
                        Icons.notifications_active_rounded,
                        color: Color(0xFF047857),
                        size: 26,
                      ),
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

              // 3. الخريطة الحية مع موقع السائق المتحرك والمسار الديناميكي
              if (!isWaiting) ...[
                Text(last == null
                    ? hudText
                    : '${live ? "آخر رصد" : "آخر موقع معروف"} • ${last.toString().substring(11, 19)}'),
                const Text('الخط والمسافة للتقريب، وقد يختلف مسار الطريق'),
              ],
              IbbInteractiveMap(
                centerLatitude: rideCtrl.liveDriverLat.value ?? pickupLat,
                centerLongitude: rideCtrl.liveDriverLng.value ?? pickupLng,
                pickupLatitude: pickupLat,
                pickupLongitude: pickupLng,
                dropoffLatitude: dropoffLat,
                dropoffLongitude: dropoffLng,
                driverLatitude: live ? rideCtrl.liveDriverLat.value : null,
                driverLongitude: live ? rideCtrl.liveDriverLng.value : null,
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

              // 4. بطاقة بيانات السائق والمركبة عند قبول الطلب (FR-P09)
              if (ride != null)
                Container(
                  padding: const EdgeInsets.all(16),
                  margin: const EdgeInsets.only(bottom: 12),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: const Color(0xFF99F6E4)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Row(
                        children: [
                          Icon(
                            Icons.verified_user_rounded,
                            size: 18,
                            color: Color(0xFF0F766E),
                          ),
                          SizedBox(width: 6),
                          Text(
                            'بيانات السائق والمركبة',
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              color: Color(0xFF0F766E),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Row(
                        children: [
                          const CircleAvatar(
                            radius: 24,
                            backgroundColor: Color(0xFFF0FDFA),
                            child: Icon(
                              Icons.person_rounded,
                              color: Color(0xFF0F766E),
                            ),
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
                                      color: Color(0xFF64748B),
                                      fontSize: 13,
                                    ),
                                  ),
                              ],
                            ),
                          ),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 6,
                            ),
                            decoration: BoxDecoration(
                              color: const Color(0xFFF1F5F9),
                              borderRadius: BorderRadius.circular(10),
                              border:
                                  Border.all(color: const Color(0xFFCBD5E1)),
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
                      const SizedBox(height: 10),
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              ride.vehicleSummary,
                              style: const TextStyle(
                                fontSize: 13,
                                color: Color(0xFF475569),
                              ),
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
                              label: const Text('نسخ الرقم'),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),

              // 5. تفاصيل المسار (نقطة الانطلاق -> الوجهة)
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
                    Row(
                      children: [
                        const Icon(
                          Icons.trip_origin_rounded,
                          size: 18,
                          color: Color(0xFF059669),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            ride?.pickupAddress ?? pending!.pickupAddress,
                            style: const TextStyle(
                              fontWeight: FontWeight.w600,
                              fontSize: 13.5,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const Padding(
                      padding: EdgeInsets.only(right: 8, top: 4, bottom: 4),
                      child: SizedBox(
                        height: 14,
                        child: VerticalDivider(
                          width: 2,
                          thickness: 1.5,
                          color: Color(0xFFCBD5E1),
                        ),
                      ),
                    ),
                    Row(
                      children: [
                        const Icon(
                          Icons.location_on_rounded,
                          size: 18,
                          color: Color(0xFFEA580C),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            ride?.dropoffAddress ?? pending!.dropoffAddress,
                            style: const TextStyle(
                              fontWeight: FontWeight.w600,
                              fontSize: 13.5,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),

              // 6. أدوات الأمان ومشاركة المسار (FR-P08 + SOS)
              Row(
                children: [
                  Expanded(
                    child: FilledButton.tonalIcon(
                      onPressed: () => _openShareTripSheet(
                        context,
                        rideCtrl: rideCtrl,
                        pickupLat: pickupLat,
                        pickupLng: pickupLng,
                        dropoffLat: dropoffLat,
                        dropoffLng: dropoffLng,
                      ),
                      style: FilledButton.styleFrom(
                        minimumSize: const Size.fromHeight(48),
                        backgroundColor: const Color(0xFFE0F2FE),
                        foregroundColor: const Color(0xFF0369A1),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                      icon: const Icon(Icons.share_location_rounded, size: 20),
                      label: const Text(
                        'مشاركة المسار',
                        style: TextStyle(fontWeight: FontWeight.bold),
                      ),
                    ),
                  ),
                  if (ride != null) ...[
                    const SizedBox(width: 10),
                    Expanded(
                      child: FilledButton.icon(
                        onPressed: () => _confirmSosDialog(rideCtrl),
                        style: FilledButton.styleFrom(
                          minimumSize: const Size.fromHeight(48),
                          backgroundColor: const Color(0xFFB91C1C),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(14),
                          ),
                        ),
                        icon: const Icon(Icons.sos_rounded, size: 20),
                        label: const Text(
                          'طوارئ SOS',
                          style: TextStyle(fontWeight: FontWeight.bold),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
              const SizedBox(height: 10),

              // 7. زر تعديل الوجهة أو نقطة الالتقاء + زر إلغاء الرحلة
              if (ride != null) ...[
                OutlinedButton.icon(
                  onPressed: rideCtrl.isUpdatingDestination.value
                      ? null
                      : () => _openEditDestinationSheet(context, rideCtrl),
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size.fromHeight(48),
                    foregroundColor: const Color(0xFF0F766E),
                    side: const BorderSide(color: Color(0xFF5EEAD4)),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  icon: rideCtrl.isUpdatingDestination.value
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.edit_location_alt_outlined),
                  label: const Text(
                    'تعديل الوجهة أو نقطة الالتقاء',
                    style: TextStyle(fontWeight: FontWeight.bold),
                  ),
                ),
                const SizedBox(height: 10),
              ],

              OutlinedButton.icon(
                onPressed: rideCtrl.isCancelling.value
                    ? null
                    : () => _openCancelDialog(context, rideCtrl),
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

  /// نافذة مشاركة مسار الرحلة الحي مع شخص موثوق (FR-P08)
  void _openShareTripSheet(
    BuildContext context, {
    required PassengerRideController rideCtrl,
    required double pickupLat,
    required double pickupLng,
    required double dropoffLat,
    required double dropoffLng,
  }) {
    final ride = rideCtrl.activeRide.value;
    final pending = rideCtrl.pendingRequest.value;
    final authCtrl = Get.isRegistered<PassengerAuthController>()
        ? Get.find<PassengerAuthController>()
        : null;
    final user = authCtrl?.currentUser.value;
    final emName = user?.passengerProfile?.emergencyContactName ?? '';
    final emPhone = user?.passengerProfile?.emergencyContactPhone ?? '';

    final liveLat = rideCtrl.liveDriverLat.value ?? pickupLat;
    final liveLng = rideCtrl.liveDriverLng.value ?? pickupLng;
    final mapsUrl =
        'https://www.google.com/maps/search/?api=1&query=${liveLat.toStringAsFixed(6)},${liveLng.toStringAsFixed(6)}';

    final shareText = StringBuffer()
      ..writeln('🚖 متابعة رحلتي عبر تطبيق مساري — إب')
      ..writeln('الراكب: ${user?.fullName ?? 'عميل مساري'}')
      ..writeln(
        ride != null ? 'رقم الرحلة: #${ride.rideId}' : 'طلب رحلة قيد المطابقة',
      )
      ..writeln('من: ${ride?.pickupAddress ?? pending?.pickupAddress ?? ''}')
      ..writeln('إلى: ${ride?.dropoffAddress ?? pending?.dropoffAddress ?? ''}')
      ..writeln(
        ride != null
            ? 'السائق: ${ride.driverName} (${ride.driverPhone})'
            : 'السائق: بانتظار التعيين',
      )
      ..writeln(
        ride != null
            ? 'المركبة: ${ride.vehicleSummary} — اللوحة: ${ride.plateNumber}'
            : '',
      )
      ..writeln('${rideCtrl.liveDriverLat.value == null ? "نقطة الانطلاق" : "آخر موقع معروف للسائق"} على الخريطة $mapsUrl');

    final finalMessage = shareText.toString().trim();

    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.white,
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
              const Row(
                children: [
                  CircleAvatar(
                    backgroundColor: Color(0xFFE0F2FE),
                    child: Icon(
                      Icons.share_location_rounded,
                      color: Color(0xFF0369A1),
                    ),
                  ),
                  SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'مشاركة مسار الرحلة الحي',
                          style: TextStyle(
                            fontSize: 16.5,
                            fontWeight: FontWeight.bold,
                            color: Color(0xFF0F172A),
                          ),
                        ),
                        Text(
                          'شارك تفاصيل المركبة والموقع اللحظي مع شخص موثوق',
                          style: TextStyle(
                            fontSize: 12,
                            color: Color(0xFF64748B),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              if (emName.isNotEmpty || emPhone.isNotEmpty) ...[
                Container(
                  padding: const EdgeInsets.all(12),
                  margin: const EdgeInsets.only(bottom: 10),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF0FDFA),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: const Color(0xFF99F6E4)),
                  ),
                  child: Row(
                    children: [
                      const Icon(
                        Icons.shield_outlined,
                        color: Color(0xFF0F766E),
                        size: 20,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'جهة الطوارئ المحفوظة: $emName ${emPhone.isNotEmpty ? '($emPhone)' : ''}',
                          style: const TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.bold,
                            color: Color(0xFF134E4A),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFFF8FAFC),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                ),
                child: Text(
                  finalMessage,
                  style: const TextStyle(
                    fontSize: 12.5,
                    height: 1.5,
                    color: Color(0xFF334155),
                  ),
                ),
              ),
              const SizedBox(height: 16),
              FilledButton.icon(
                onPressed: () {
                  Clipboard.setData(ClipboardData(text: finalMessage));
                  Navigator.of(ctx).pop();
                  Get.snackbar(
                    'تم نسخ مسار الرحلة',
                    'يمكنك الآن لصق التفاصيل وإرسالها عبر واتساب أو الرسائل لأهلك',
                    snackPosition: SnackPosition.TOP,
                    backgroundColor: const Color(0xFF0F766E),
                    colorText: Colors.white,
                    margin: const EdgeInsets.all(14),
                  );
                },
                style: FilledButton.styleFrom(
                  minimumSize: const Size.fromHeight(48),
                ),
                icon: const Icon(Icons.copy_rounded),
                label: const Text(
                  'نسخ تفاصيل ورابط المسار للمشاركة',
                  style: TextStyle(fontWeight: FontWeight.bold),
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  void _confirmSosDialog(PassengerRideController rideCtrl) {
    Get.dialog(
      AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Row(
          children: [
            Icon(Icons.sos_rounded, color: Color(0xFFB91C1C)),
            SizedBox(width: 8),
            Text(
              'تأكيد نداء الطوارئ (SOS)',
              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 17),
            ),
          ],
        ),
        content: const Text(
          'سيتم إرسال موقعك الجغرافي الحالي وبيانات الرحلة والمركبة فوراً إلى لوحة تحكم إدارة مساري للتدخل السريع.\n\nهل تريد إطلاق نداء الاستغاثة الآن؟',
          style: TextStyle(height: 1.5),
        ),
        actions: [
          TextButton(
            onPressed: () => Get.back(),
            child: const Text('تراجع'),
          ),
          FilledButton.icon(
            style: FilledButton.styleFrom(
              backgroundColor: const Color(0xFFB91C1C),
            ),
            onPressed: () {
              Get.back();
              rideCtrl.triggerSosAlert();
            },
            icon: const Icon(Icons.warning_amber_rounded, size: 18),
            label: const Text('إرسال الاستغاثة فوراً'),
          ),
        ],
      ),
    );
  }

  void _openEditDestinationSheet(
    BuildContext context,
    PassengerRideController rideCtrl,
  ) {
    final ride = rideCtrl.activeRide.value;
    if (ride == null) return;
    final canEditPickup = ride.rideStatus != 'in_progress';
    bool editingPickup = false;
    final searchCtrl = TextEditingController();
    rideCtrl.searchQuery.value = '';
    rideCtrl.searchResults.clear();

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) {
        return StatefulBuilder(
          builder: (ctx, setModalState) {
            final accent = editingPickup
                ? const Color(0xFF059669)
                : const Color(0xFFEA580C);
            return Padding(
              padding: EdgeInsets.only(
                left: 16,
                right: 16,
                top: 14,
                bottom: MediaQuery.of(ctx).viewInsets.bottom + 16,
              ),
              child: SizedBox(
                height: 460,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Center(
                      child: Container(
                        width: 40,
                        height: 4,
                        margin: const EdgeInsets.only(bottom: 12),
                        decoration: BoxDecoration(
                          color: const Color(0xFFCBD5E1),
                          borderRadius: BorderRadius.circular(999),
                        ),
                      ),
                    ),
                    const Text(
                      'تعديل مسار الرحلة',
                      style: TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF0F172A),
                      ),
                    ),
                    const SizedBox(height: 10),
                    if (canEditPickup)
                      Row(
                        children: [
                          Expanded(
                            child: ChoiceChip(
                              label: const Center(child: Text('تغيير الوجهة')),
                              selected: !editingPickup,
                              selectedColor: const Color(0xFFEA580C),
                              labelStyle: TextStyle(
                                color: !editingPickup
                                    ? Colors.white
                                    : const Color(0xFF334155),
                                fontWeight: FontWeight.bold,
                              ),
                              onSelected: (_) =>
                                  setModalState(() => editingPickup = false),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: ChoiceChip(
                              label: const Center(
                                  child: Text('تغيير نقطة الالتقاء')),
                              selected: editingPickup,
                              selectedColor: const Color(0xFF059669),
                              labelStyle: TextStyle(
                                color: editingPickup
                                    ? Colors.white
                                    : const Color(0xFF334155),
                                fontWeight: FontWeight.bold,
                              ),
                              onSelected: (_) =>
                                  setModalState(() => editingPickup = true),
                            ),
                          ),
                        ],
                      ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: searchCtrl,
                      onChanged: rideCtrl.searchIbbPlaces,
                      decoration: InputDecoration(
                        hintText: editingPickup
                            ? 'ابحث عن نقطة الالتقاء الجديدة في إب...'
                            : 'ابحث عن الوجهة الجديدة في إب...',
                        prefixIcon: Icon(Icons.search_rounded, color: accent),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                    Expanded(
                      child: Obx(() {
                        final list = rideCtrl.filteredLocations;
                        if (rideCtrl.isSearchingPlaces.value && list.isEmpty) {
                          return const Center(
                            child: CircularProgressIndicator(),
                          );
                        }
                        if (list.isEmpty) {
                          return const Center(
                            child: Text(
                              'لم يتم العثور على نتائج مطابقة في إب',
                              style: TextStyle(color: Color(0xFF64748B)),
                            ),
                          );
                        }
                        return ListView.separated(
                          itemCount: list.length,
                          separatorBuilder: (_, _) => const Divider(height: 1),
                          itemBuilder: (_, idx) {
                            final loc = list[idx];
                            return ListTile(
                              leading: Icon(
                                editingPickup
                                    ? Icons.trip_origin_rounded
                                    : Icons.location_on_rounded,
                                color: accent,
                              ),
                              title: Text(
                                loc.title,
                                style: const TextStyle(
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                              subtitle: Text(
                                loc.addressText,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                              onTap: () async {
                                Navigator.of(ctx).pop();
                                await rideCtrl.updateActiveRideDestination(
                                  newPickupLat:
                                      editingPickup ? loc.latitude : null,
                                  newPickupLng:
                                      editingPickup ? loc.longitude : null,
                                  newPickupAddress:
                                      editingPickup ? loc.addressText : null,
                                  newDropoffLat:
                                      !editingPickup ? loc.latitude : null,
                                  newDropoffLng:
                                      !editingPickup ? loc.longitude : null,
                                  newDropoffAddress:
                                      !editingPickup ? loc.addressText : null,
                                );
                              },
                            );
                          },
                        );
                      }),
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    ).whenComplete(() {
      Future<void>.delayed(const Duration(milliseconds: 400), searchCtrl.dispose);
    });
  }

  void _openCancelDialog(
    BuildContext context,
    PassengerRideController rideCtrl,
  ) {
    const quickReasons = [
      'تأخر السائق',
      'غيرت رأيي',
      'خطأ في تحديد الموقع',
      'سبب آخر',
    ];
    String selectedReason = quickReasons.first;
    final customReasonCtrl = TextEditingController();

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) {
        return StatefulBuilder(
          builder: (ctx, setModalState) {
            return Padding(
              padding: EdgeInsets.only(
                left: 18,
                right: 18,
                top: 14,
                bottom: MediaQuery.of(ctx).viewInsets.bottom + 20,
              ),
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
                  const Text(
                    'إلغاء الرحلة',
                    style: TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.bold,
                      color: Color(0xFFDC2626),
                    ),
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'اختر سبب الإلغاء:',
                    style: TextStyle(fontSize: 13, color: Color(0xFF64748B)),
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: quickReasons.map((reason) {
                      final sel = selectedReason == reason;
                      return ChoiceChip(
                        label: Text(reason),
                        selected: sel,
                        selectedColor: const Color(0xFFDC2626),
                        labelStyle: TextStyle(
                          color: sel ? Colors.white : const Color(0xFF334155),
                          fontWeight: FontWeight.bold,
                        ),
                        onSelected: (_) =>
                            setModalState(() => selectedReason = reason),
                      );
                    }).toList(),
                  ),
                  if (selectedReason == 'سبب آخر') ...[
                    const SizedBox(height: 12),
                    TextField(
                      controller: customReasonCtrl,
                      decoration: InputDecoration(
                        labelText: 'اكتب سبب الإلغاء',
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                    ),
                  ],
                  const SizedBox(height: 18),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          onPressed: () => Navigator.of(ctx).pop(),
                          child: const Text('تراجع'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: FilledButton(
                          style: FilledButton.styleFrom(
                            backgroundColor: const Color(0xFFDC2626),
                          ),
                          onPressed: () {
                            final finalReason = selectedReason == 'سبب آخر' &&
                                    customReasonCtrl.text.trim().isNotEmpty
                                ? customReasonCtrl.text.trim()
                                : selectedReason;
                            Navigator.of(ctx).pop();
                            rideCtrl.cancelActiveRide(finalReason);
                          },
                          child: const Text('تأكيد الإلغاء'),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            );
          },
        );
      },
    ).whenComplete(() {
      Future<void>.delayed(
        const Duration(milliseconds: 400),
        customReasonCtrl.dispose,
      );
    });
  }
}

/// مؤشر بصري واضح لمراحل الرحلة الأربع لسهولة الفهم الفوري
class _RideStatusStepper extends StatelessWidget {
  final int currentStep; // 0..3

  const _RideStatusStepper({required this.currentStep});

  @override
  Widget build(BuildContext context) {
    const labels = ['تم الطلب', 'في الطريق', 'وصل الكابتن', 'في الرحلة'];
    return Row(
      children: List.generate(labels.length, (i) {
        final active = i <= currentStep;
        return Expanded(
          child: Column(
            children: [
              Row(
                children: [
                  Expanded(
                    child: Container(
                      height: 3,
                      color: i == 0
                          ? Colors.transparent
                          : (active ? Colors.white : Colors.white24),
                    ),
                  ),
                  Container(
                    width: 22,
                    height: 22,
                    decoration: BoxDecoration(
                      color: active ? Colors.white : Colors.white24,
                      shape: BoxShape.circle,
                    ),
                    child: Icon(
                      active ? Icons.check_rounded : Icons.circle,
                      size: active ? 14 : 7,
                      color: active ? const Color(0xFF0F766E) : Colors.white54,
                    ),
                  ),
                  Expanded(
                    child: Container(
                      height: 3,
                      color: i == labels.length - 1
                          ? Colors.transparent
                          : (i < currentStep ? Colors.white : Colors.white24),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              Text(
                labels[i],
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 10.5,
                  fontWeight: active ? FontWeight.bold : FontWeight.normal,
                  color: active ? Colors.white : Colors.white70,
                ),
              ),
            ],
          ),
        );
      }),
    );
  }
}
