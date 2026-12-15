import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../auth/passenger_auth_controller.dart';
import '../../notifications/screens/notifications_screen.dart';
import '../../profile/screens/passenger_profile_screen.dart';
import '../../ratings/screens/passenger_ratings_screen.dart';
import '../../rides/passenger_ride_controller.dart';
import '../../rides/screens/passenger_active_ride_screen.dart';
import '../../rides/screens/ride_history_screen.dart';
import '../../support/screens/support_complaints_screen.dart';
import '../../wallet/screens/passenger_wallet_screen.dart';
import '../widgets/ibb_interactive_map.dart';

/// الشاشة الرئيسية لتطبيق العميل: الخريطة، اختيار الانطلاق والوجهة، التسعير، ونوع الرحلة والدفع
class PassengerHomeScreen extends StatelessWidget {
  const PassengerHomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final authCtrl = Get.find<PassengerAuthController>();
    final rideCtrl = Get.isRegistered<PassengerRideController>()
        ? Get.find<PassengerRideController>()
        : Get.put(PassengerRideController(), permanent: true);

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      drawer: _PassengerDrawer(authCtrl: authCtrl),
      appBar: AppBar(
        title: const Text(
          'مساري — طلب رحلة',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
        centerTitle: true,
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        actions: [
          IconButton(
            tooltip: 'الإشعارات',
            onPressed: () => Get.to(() => const NotificationsScreen()),
            icon: const Icon(
              Icons.notifications_outlined,
              color: Color(0xFF0F766E),
            ),
          ),
          IconButton(
            tooltip: 'المحفظة',
            onPressed: () => Get.to(() => const PassengerWalletScreen()),
            icon: const Icon(
              Icons.account_balance_wallet_outlined,
              color: Color(0xFF0F766E),
            ),
          ),
        ],
      ),
      body: SafeArea(
        child: Obx(() {
          final hasActive = rideCtrl.activeRide.value != null ||
              rideCtrl.pendingRequest.value != null;
          final estimate = rideCtrl.fareEstimate.value;

          return ListView(
            padding: const EdgeInsets.all(14),
            children: [
              if (hasActive) ...[
                Material(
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
                              'لديك رحلة نشطة حالياً — اضغط للتتبع المباشر',
                              style: TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ),
                          Icon(Icons.arrow_forward_ios_rounded,
                              color: Colors.white, size: 16),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
              ],

              // 1. الخريطة التفاعلية لمدينة إب
              IbbInteractiveMap(
                centerLatitude: rideCtrl.selectionMode.value == 'pickup'
                    ? rideCtrl.pickupLat.value
                    : (rideCtrl.dropoffLat.value ?? rideCtrl.pickupLat.value),
                centerLongitude: rideCtrl.selectionMode.value == 'pickup'
                    ? rideCtrl.pickupLng.value
                    : (rideCtrl.dropoffLng.value ?? rideCtrl.pickupLng.value),
                pickupLatitude: rideCtrl.pickupLat.value,
                pickupLongitude: rideCtrl.pickupLng.value,
                dropoffLatitude: rideCtrl.dropoffLat.value,
                dropoffLongitude: rideCtrl.dropoffLng.value,
                onlineDrivers: rideCtrl.onlineDrivers.toList(),
                topPlaceLabel: rideCtrl.selectionMode.value == 'pickup'
                    ? 'وضع تحديد الانطلاق (الدبوس الأخضر) — انقر على الخريطة'
                    : 'وضع تحديد الوجهة (الدبوس البرتقالي) — انقر على الخريطة',
                topLabelColor: rideCtrl.selectionMode.value == 'pickup'
                    ? const Color(0xFF059669)
                    : const Color(0xFFEA580C),
                topLabelIcon: rideCtrl.selectionMode.value == 'pickup'
                    ? Icons.trip_origin_rounded
                    : Icons.location_on_rounded,
                bottomHudText: estimate != null
                    ? '${estimate.distanceKm.toStringAsFixed(1)} كم • ${estimate.durationMinutes} دقيقة • ${estimate.estimatedFare.toStringAsFixed(0)} ريال'
                    : 'اختر وجهتك على خريطة إب لعرض السعر التقديري',
                onTapMap: rideCtrl.onMapTapped,
                onRecenter: rideCtrl.detectCurrentLocationAsPickup,
              ),
              const SizedBox(height: 12),

              // 1.5 معالم مدينة إب المرجعية من جدول locations
              if (rideCtrl.referenceLocations.isNotEmpty) ...[
                Padding(
                  padding: const EdgeInsets.only(bottom: 6, right: 2),
                  child: Text(
                    rideCtrl.selectionMode.value == 'pickup'
                        ? 'أو اختر نقطة الانطلاق من معالم إب:'
                        : 'أو اختر الوجهة من معالم إب:',
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.bold,
                      color: rideCtrl.selectionMode.value == 'pickup'
                          ? const Color(0xFF059669)
                          : const Color(0xFFEA580C),
                    ),
                  ),
                ),
                SizedBox(
                  height: 40,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: rideCtrl.referenceLocations.length,
                    separatorBuilder: (_, _) => const SizedBox(width: 8),
                    itemBuilder: (_, idx) {
                      final loc = rideCtrl.referenceLocations[idx];
                      final isPickupMode =
                          rideCtrl.selectionMode.value == 'pickup';
                      return ActionChip(
                        avatar: Icon(
                          isPickupMode
                              ? Icons.trip_origin_rounded
                              : Icons.location_on_rounded,
                          size: 16,
                          color: isPickupMode
                              ? const Color(0xFF059669)
                              : const Color(0xFFEA580C),
                        ),
                        label: Text(
                          loc.title,
                          style: const TextStyle(fontSize: 12.5),
                        ),
                        backgroundColor: Colors.white,
                        side: BorderSide(
                          color: isPickupMode
                              ? const Color(0xFFA7F3D0)
                              : const Color(0xFFFED7AA),
                        ),
                        onPressed: () => rideCtrl.selectReferenceLocation(loc),
                      );
                    },
                  ),
                ),
                const SizedBox(height: 10),
              ],

              // 2. بطاقة تحديد الانطلاق والوجهة
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                ),
                child: Column(
                  children: [
                    _LocationSelectRow(
                      icon: Icons.trip_origin_rounded,
                      color: const Color(0xFF059669),
                      label: 'نقطة الانطلاق (الدبوس الأخضر)',
                      value: rideCtrl.pickupAddress.value,
                      selected: rideCtrl.selectionMode.value == 'pickup',
                      onTap: () => rideCtrl.selectionMode.value = 'pickup',
                      trailing: IconButton(
                        tooltip: 'تحديد موقعي الحالي عبر GPS',
                        onPressed: rideCtrl.detectCurrentLocationAsPickup,
                        icon: const Icon(
                          Icons.my_location_rounded,
                          color: Color(0xFF059669),
                          size: 20,
                        ),
                        style: IconButton.styleFrom(
                          backgroundColor: const Color(0xFFD1FAE5),
                          padding: const EdgeInsets.all(6),
                          minimumSize: const Size(34, 34),
                        ),
                      ),
                    ),
                    const SizedBox(height: 8),
                    _LocationSelectRow(
                      icon: Icons.location_on_rounded,
                      color: const Color(0xFFEA580C),
                      label: 'الوجهة المطلوبة (الدبوس البرتقالي)',
                      value: rideCtrl.dropoffAddress.value.isNotEmpty
                          ? rideCtrl.dropoffAddress.value
                          : 'انقر على الخريطة لتحديد الوجهة',
                      selected: rideCtrl.selectionMode.value == 'dropoff',
                      onTap: () => rideCtrl.selectionMode.value = 'dropoff',
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),

              // 3. اختيار فئة المركبة + فورية/مجدولة + وسيلة الدفع
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Text(
                      'فئة المركبة',
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 13.5,
                        color: Color(0xFF0F172A),
                      ),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      children: rideCtrl.categories.map((cat) {
                        final sel =
                            rideCtrl.selectedCategoryId.value == cat.categoryId;
                        return ChoiceChip(
                          label: Text(cat.categoryName),
                          selected: sel,
                          selectedColor: const Color(0xFF0F766E),
                          labelStyle: TextStyle(
                            color: sel ? Colors.white : const Color(0xFF334155),
                            fontWeight: FontWeight.bold,
                          ),
                          onSelected: (_) {
                            rideCtrl.selectedCategoryId.value = cat.categoryId;
                            rideCtrl.estimateFare();
                          },
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 12),

                    // نوع الرحلة: فورية أو مجدولة
                    Row(
                      children: [
                        Expanded(
                          child: ChoiceChip(
                            label: const Center(child: Text('رحلة فورية')),
                            selected: !rideCtrl.isScheduled.value,
                            selectedColor: const Color(0xFF0F766E),
                            labelStyle: TextStyle(
                              color: !rideCtrl.isScheduled.value
                                  ? Colors.white
                                  : const Color(0xFF334155),
                              fontWeight: FontWeight.bold,
                            ),
                            onSelected: (_) =>
                                rideCtrl.isScheduled.value = false,
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: ChoiceChip(
                            label: const Center(child: Text('رحلة مجدولة')),
                            selected: rideCtrl.isScheduled.value,
                            selectedColor: const Color(0xFF1D4ED8),
                            labelStyle: TextStyle(
                              color: rideCtrl.isScheduled.value
                                  ? Colors.white
                                  : const Color(0xFF334155),
                              fontWeight: FontWeight.bold,
                            ),
                            onSelected: (_) async {
                              rideCtrl.isScheduled.value = true;
                              await _pickSchedule(context, rideCtrl);
                            },
                          ),
                        ),
                      ],
                    ),
                    if (rideCtrl.isScheduled.value &&
                        rideCtrl.scheduledDateTime.value != null) ...[
                      const SizedBox(height: 8),
                      Text(
                        'موعد الرحلة: ${rideCtrl.scheduledDateTime.value.toString().substring(0, 16)}',
                        style: const TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.bold,
                          color: Color(0xFF1D4ED8),
                        ),
                      ),
                    ],
                    const SizedBox(height: 12),

                    // وسيلة الدفع: نقداً أو المحفظة الإلكترونية
                    Row(
                      children: [
                        const Text(
                          'الدفع:',
                          style: TextStyle(
                              fontWeight: FontWeight.bold, fontSize: 13.5),
                        ),
                        const SizedBox(width: 10),
                        ChoiceChip(
                          label: const Text('نقداً'),
                          selected: rideCtrl.paymentMethod.value == 'cash',
                          selectedColor: const Color(0xFF059669),
                          labelStyle: TextStyle(
                            color: rideCtrl.paymentMethod.value == 'cash'
                                ? Colors.white
                                : const Color(0xFF334155),
                            fontWeight: FontWeight.bold,
                          ),
                          onSelected: (_) =>
                              rideCtrl.paymentMethod.value = 'cash',
                        ),
                        const SizedBox(width: 8),
                        ChoiceChip(
                          label: const Text('المحفظة الإلكترونية'),
                          selected: rideCtrl.paymentMethod.value == 'wallet',
                          selectedColor: const Color(0xFF0F766E),
                          labelStyle: TextStyle(
                            color: rideCtrl.paymentMethod.value == 'wallet'
                                ? Colors.white
                                : const Color(0xFF334155),
                            fontWeight: FontWeight.bold,
                          ),
                          onSelected: (_) =>
                              rideCtrl.paymentMethod.value = 'wallet',
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),

              // 4. بطاقة السعر التقديري + زر تأكيد الطلب
              if (estimate != null)
                Container(
                  padding: const EdgeInsets.all(14),
                  margin: const EdgeInsets.only(bottom: 12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF0FDFA),
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: const Color(0xFF99F6E4)),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.payments_outlined,
                          color: Color(0xFF0F766E), size: 28),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'الأجرة التقديرية: ${estimate.estimatedFare.toStringAsFixed(0)} ريال يمني',
                              style: const TextStyle(
                                fontSize: 15.5,
                                fontWeight: FontWeight.bold,
                                color: Color(0xFF0F766E),
                              ),
                            ),
                            Text(
                              'المسافة: ${estimate.distanceKm.toStringAsFixed(1)} كم  •  الوقت المتوقع: ${estimate.durationMinutes} دقيقة',
                              style: const TextStyle(
                                  fontSize: 12, color: Color(0xFF475569)),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                )
              else if (rideCtrl.isEstimating.value)
                const Text('جارٍ حساب الأجرة…')
              else if (rideCtrl.fareEstimateFailed.value)
                TextButton(
                  onPressed: rideCtrl.estimateFare,
                  child: const Text('تعذّر حساب الأجرة، إعادة المحاولة'),
                ),

              FilledButton.icon(
                onPressed: rideCtrl.isRequestingRide.value || rideCtrl.isEstimating.value
                    ? null
                    : rideCtrl.confirmAndRequestRide,
                style: FilledButton.styleFrom(
                  minimumSize: const Size.fromHeight(54),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(16),
                  ),
                ),
                icon: rideCtrl.isRequestingRide.value
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(
                            strokeWidth: 2.2, color: Colors.white),
                      )
                    : const Icon(Icons.local_taxi_rounded),
                label: Text(
                  rideCtrl.isScheduled.value
                      ? 'تأكيد وحجز الرحلة المجدولة'
                      : 'تأكيد وطلب الرحلة الآن',
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
            ],
          );
        }),
      ),
    );
  }

  Future<void> _pickSchedule(
    BuildContext context,
    PassengerRideController rideCtrl,
  ) async {
    final now = DateTime.now();
    final date = await showDatePicker(
      context: context,
      initialDate: now,
      firstDate: now,
      lastDate: now.add(const Duration(days: 30)),
    );
    if (date == null || !context.mounted) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(now.add(const Duration(hours: 1))),
    );
    if (time == null) return;
    rideCtrl.scheduledDateTime.value =
        DateTime(date.year, date.month, date.day, time.hour, time.minute);
  }
}

class _LocationSelectRow extends StatelessWidget {
  final IconData icon;
  final Color color;
  final String label;
  final String value;
  final bool selected;
  final VoidCallback onTap;
  final Widget? trailing;

  const _LocationSelectRow({
    required this.icon,
    required this.color,
    required this.label,
    required this.value,
    required this.selected,
    required this.onTap,
    this.trailing,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        decoration: BoxDecoration(
          color: selected ? color.withValues(alpha: 0.08) : const Color(0xFFF8FAFC),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: selected ? color : const Color(0xFFE2E8F0),
            width: selected ? 1.8 : 1,
          ),
        ),
        child: Row(
          children: [
            Icon(icon, color: color, size: 22),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Flexible(
                        child: Text(
                          label,
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight:
                                selected ? FontWeight.bold : FontWeight.normal,
                            color: selected ? color : const Color(0xFF64748B),
                          ),
                        ),
                      ),
                      if (selected) ...[
                        const SizedBox(width: 6),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 6,
                            vertical: 2,
                          ),
                          decoration: BoxDecoration(
                            color: color,
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: const Text(
                            'جاري التحديد',
                            style: TextStyle(
                              color: Colors.white,
                              fontSize: 9.5,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                  const SizedBox(height: 2),
                  Text(
                    value,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.bold,
                      color: Color(0xFF0F172A),
                    ),
                  ),
                ],
              ),
            ),
            if (trailing != null) ...[
              const SizedBox(width: 6),
              trailing!,
            ],
          ],
        ),
      ),
    );
  }
}

class _PassengerDrawer extends StatelessWidget {
  final PassengerAuthController authCtrl;

  const _PassengerDrawer({required this.authCtrl});

  @override
  Widget build(BuildContext context) {
    return Drawer(
      backgroundColor: Colors.white,
      child: Obx(() {
        final u = authCtrl.currentUser.value;
        return ListView(
          padding: EdgeInsets.zero,
          children: [
            DrawerHeader(
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  colors: [Color(0xFF0F766E), Color(0xFF115E59)],
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisAlignment: MainAxisAlignment.end,
                children: [
                  const CircleAvatar(
                    radius: 26,
                    backgroundColor: Colors.white24,
                    child: Icon(Icons.person_rounded,
                        color: Colors.white, size: 30),
                  ),
                  const SizedBox(height: 10),
                  Text(
                    u?.fullName ?? 'عميل مساري',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 17,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  Text(
                    u?.phone ?? u?.email ?? '',
                    style: const TextStyle(
                        color: Color(0xFFCCFBF1), fontSize: 12.5),
                  ),
                ],
              ),
            ),
            _tile(Icons.person_outline_rounded, 'الملف الشخصي', () {
              Get.back();
              Get.to(() => const PassengerProfileScreen());
            }),
            _tile(Icons.history_rounded, 'سجل الرحلات السابقة', () {
              Get.back();
              Get.to(() => const RideHistoryScreen());
            }),
            _tile(Icons.account_balance_wallet_outlined, 'المحفظة والولاء', () {
              Get.back();
              Get.to(() => const PassengerWalletScreen());
            }),
            _tile(Icons.star_outline_rounded, 'تقييماتي', () {
              Get.back();
              Get.to(() => const PassengerRatingsScreen());
            }),
            _tile(Icons.notifications_outlined, 'الإشعارات', () {
              Get.back();
              Get.to(() => const NotificationsScreen());
            }),
            _tile(Icons.support_agent_outlined, 'الشكاوى والدعم الفني', () {
              Get.back();
              Get.to(() => const SupportComplaintsScreen());
            }),
            const Divider(),
            ListTile(
              leading:
                  const Icon(Icons.logout_rounded, color: Color(0xFFDC2626)),
              title: const Text(
                'تسجيل الخروج',
                style: TextStyle(
                    color: Color(0xFFDC2626), fontWeight: FontWeight.bold),
              ),
              onTap: () {
                Get.back();
                authCtrl.logout();
              },
            ),
          ],
        );
      }),
    );
  }

  Widget _tile(IconData icon, String title, VoidCallback onTap) => ListTile(
        leading: Icon(icon, color: const Color(0xFF0F766E)),
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w600)),
        onTap: onTap,
      );
}
