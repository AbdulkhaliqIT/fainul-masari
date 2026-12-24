import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../auth/passenger_auth_controller.dart';
import '../../notifications/screens/notifications_screen.dart';
import '../../profile/screens/passenger_profile_screen.dart';
import '../../ratings/screens/passenger_ratings_screen.dart';
import '../../rides/passenger_ride_controller.dart';
import '../../rides/screens/passenger_active_ride_screen.dart';
import '../../rides/screens/ride_history_screen.dart';
import '../../support/screens/lost_items_screen.dart';
import '../../support/screens/support_complaints_screen.dart';
import '../../wallet/screens/passenger_wallet_screen.dart';
import '../widgets/ibb_interactive_map.dart';

/// الواجهة الرئيسية لتطبيق عميل مساري بشريط تنقل سفلي واضح (4 تبويبات):
/// 1) الرئيسية (طلب رحلة)  2) رحلاتي  3) المحفظة والولاء  4) حسابي والدعم
class PassengerHomeScreen extends StatefulWidget {
  const PassengerHomeScreen({super.key});

  @override
  State<PassengerHomeScreen> createState() => _PassengerHomeScreenState();
}

class _PassengerHomeScreenState extends State<PassengerHomeScreen> {
  int _currentTab = 0;

  @override
  void initState() {
    super.initState();
    if (!Get.isRegistered<PassengerRideController>()) {
      Get.put(PassengerRideController(), permanent: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final authCtrl = Get.find<PassengerAuthController>();
    final rideCtrl = Get.find<PassengerRideController>();

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      body: IndexedStack(
        index: _currentTab,
        children: [
          _BookRideTab(authCtrl: authCtrl, rideCtrl: rideCtrl),
          RideHistoryScreen(
            onRebookRequested: () => setState(() => _currentTab = 0),
          ),
          const PassengerWalletScreen(),
          _AccountHubTab(authCtrl: authCtrl),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _currentTab,
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        elevation: 8,
        indicatorColor: const Color(0xFFCCFBF1),
        onDestinationSelected: (idx) => setState(() => _currentTab = idx),
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.local_taxi_outlined),
            selectedIcon: Icon(
              Icons.local_taxi_rounded,
              color: Color(0xFF0F766E),
            ),
            label: 'الرئيسية',
          ),
          NavigationDestination(
            icon: Icon(Icons.history_rounded),
            selectedIcon: Icon(
              Icons.history_rounded,
              color: Color(0xFF0F766E),
            ),
            label: 'رحلاتي',
          ),
          NavigationDestination(
            icon: Icon(Icons.account_balance_wallet_outlined),
            selectedIcon: Icon(
              Icons.account_balance_wallet_rounded,
              color: Color(0xFF0F766E),
            ),
            label: 'المحفظة',
          ),
          NavigationDestination(
            icon: Icon(Icons.person_outline_rounded),
            selectedIcon: Icon(
              Icons.person_rounded,
              color: Color(0xFF0F766E),
            ),
            label: 'حسابي',
          ),
        ],
      ),
    );
  }
}

/// التبويب الأول: تجربة حجز رحلة سهلة وسريعة بخطوتين واضحتين
class _BookRideTab extends StatelessWidget {
  final PassengerAuthController authCtrl;
  final PassengerRideController rideCtrl;

  const _BookRideTab({
    required this.authCtrl,
    required this.rideCtrl,
  });

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        elevation: 0.5,
        title: Obx(() {
          final name = authCtrl.currentUser.value?.fullName ?? 'عميل مساري';
          final firstName = name.trim().split(' ').first;
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'مرحباً، $firstName 👋',
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.bold,
                  color: Color(0xFF0F172A),
                ),
              ),
              const Text(
                'إلى أين تريد الذهاب في إب اليوم؟',
                style: TextStyle(
                  fontSize: 11.5,
                  color: Color(0xFF64748B),
                ),
              ),
            ],
          );
        }),
        actions: [
          IconButton(
            tooltip: 'دليل الاستخدام السريع',
            onPressed: () => _showQuickHelpSheet(context),
            icon: const Icon(
              Icons.help_outline_rounded,
              color: Color(0xFF0F766E),
            ),
          ),
          IconButton(
            tooltip: 'الإشعارات',
            onPressed: () => Get.to(() => const NotificationsScreen()),
            icon: const Icon(
              Icons.notifications_outlined,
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
          final mode = rideCtrl.selectionMode.value;
          final hasDropoff = rideCtrl.dropoffLat.value != null &&
              rideCtrl.dropoffLng.value != null;

          return ListView(
            padding: const EdgeInsets.fromLTRB(14, 12, 14, 24),
            children: [
              // شريط الرحلة النشطة إن وُجدت
              if (hasActive) ...[
                Material(
                  color: const Color(0xFF0F766E),
                  borderRadius: BorderRadius.circular(16),
                  child: InkWell(
                    onTap: () =>
                        Get.to(() => const PassengerActiveRideScreen()),
                    borderRadius: BorderRadius.circular(16),
                    child: const Padding(
                      padding: EdgeInsets.all(14),
                      child: Row(
                        children: [
                          CircleAvatar(
                            radius: 18,
                            backgroundColor: Colors.white24,
                            child: Icon(
                              Icons.local_taxi_rounded,
                              color: Colors.white,
                              size: 20,
                            ),
                          ),
                          SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'لديك رحلة نشطة حالياً',
                                  style: TextStyle(
                                    color: Colors.white,
                                    fontWeight: FontWeight.bold,
                                    fontSize: 14,
                                  ),
                                ),
                                Text(
                                  'اضغط هنا للتتبع المباشر ومشاركة المسار',
                                  style: TextStyle(
                                    color: Color(0xFFCCFBF1),
                                    fontSize: 12,
                                  ),
                                ),
                              ],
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
                const SizedBox(height: 12),
              ],

              // 1. الخريطة التفاعلية لمدينة إب
              IbbInteractiveMap(
                centerLatitude: rideCtrl.focusLat.value,
                centerLongitude: rideCtrl.focusLng.value,
                pickupLatitude: rideCtrl.pickupLat.value,
                pickupLongitude: rideCtrl.pickupLng.value,
                dropoffLatitude: rideCtrl.dropoffLat.value,
                dropoffLongitude: rideCtrl.dropoffLng.value,
                onlineDrivers: rideCtrl.onlineDrivers.toList(),
                topPlaceLabel: switch (mode) {
                  SelectionMode.pickup =>
                    'حدّد نقطة الانطلاق: ${rideCtrl.pickupAddress.value}',
                  SelectionMode.dropoff =>
                    rideCtrl.dropoffAddress.value.isNotEmpty
                        ? 'حدّد الوجهة: ${rideCtrl.dropoffAddress.value}'
                        : 'حرّك الخريطة أو انقر أو ابحث لتحديد وجهتك',
                  SelectionMode.locked =>
                    'تم تحديد المسار: من ${rideCtrl.pickupAddress.value} إلى ${rideCtrl.dropoffAddress.value}',
                },
                topLabelColor: switch (mode) {
                  SelectionMode.pickup => const Color(0xFF059669),
                  SelectionMode.dropoff => const Color(0xFFEA580C),
                  SelectionMode.locked => const Color(0xFF0F766E),
                },
                topLabelIcon: switch (mode) {
                  SelectionMode.pickup => Icons.trip_origin_rounded,
                  SelectionMode.dropoff => Icons.location_on_rounded,
                  SelectionMode.locked => Icons.alt_route_rounded,
                },
                bottomHudText: estimate != null
                    ? '${estimate.distanceKm.toStringAsFixed(1)} كم • ${estimate.durationMinutes} دقيقة • ${estimate.estimatedFare.toStringAsFixed(0)} ريال'
                    : '${rideCtrl.onlineDrivers.length} سائق متاح • المواقع تقريبية',
                cameraMoveTrigger: rideCtrl.cameraRecenterTrigger.value,
                showCenterPinSelector: mode != SelectionMode.locked,
                centerPinButtonLabel: mode == SelectionMode.pickup
                    ? 'تثبيت نقطة الانطلاق هنا'
                    : 'تثبيت الوجهة هنا',
                hidePickupMarker: mode == SelectionMode.pickup,
                hideDropoffMarker: mode == SelectionMode.dropoff,
                onTapTopLabel: mode == SelectionMode.locked
                    ? () => rideCtrl.startEditing(SelectionMode.dropoff)
                    : rideCtrl.toggleSelectionMode,
                onTapMap:
                    mode == SelectionMode.locked ? null : rideCtrl.onMapTapped,
                onRecenter: () =>
                    rideCtrl.detectCurrentLocationAsPickup(forceManual: true),
              ),
              if (mode == SelectionMode.locked)
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton.icon(
                    onPressed: () =>
                        rideCtrl.startEditing(SelectionMode.pickup),
                    icon: const Icon(Icons.edit_location_alt_rounded, size: 18),
                    label: const Text('تعديل المسار'),
                  ),
                ),
              const SizedBox(height: 14),

              // 2. الخطوة الأولى: تحديد مسار الرحلة (من -> إلى) بشكل بسيط وواضح
              _StepSectionHeader(
                stepNumber: '1',
                title: 'حدد نقطة الانطلاق والوجهة',
                completed: hasDropoff,
              ),
              const SizedBox(height: 8),
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.03),
                      blurRadius: 10,
                      offset: const Offset(0, 4),
                    ),
                  ],
                ),
                child: Column(
                  children: [
                    _RouteFieldTile(
                      icon: Icons.trip_origin_rounded,
                      color: const Color(0xFF059669),
                      label: 'من (نقطة الانطلاق)',
                      value: rideCtrl.pickupAddress.value,
                      isActive: mode == SelectionMode.pickup,
                      onTap: () {
                        rideCtrl.startEditing(SelectionMode.pickup);
                      },
                      trailing: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          IconButton(
                            tooltip: 'بحث عن نقطة انطلاق',
                            onPressed: () {
                              rideCtrl.startEditing(SelectionMode.pickup);
                              _openPlaceSearchSheet(
                                context,
                                rideCtrl,
                                isPickup: true,
                              );
                            },
                            icon: const Icon(
                              Icons.search_rounded,
                              color: Color(0xFF059669),
                              size: 19,
                            ),
                            style: IconButton.styleFrom(
                              backgroundColor: const Color(0xFFECFDF5),
                              padding: const EdgeInsets.all(6),
                              minimumSize: const Size(34, 34),
                            ),
                          ),
                          const SizedBox(width: 4),
                          IconButton(
                            tooltip: 'موقعي الحالي (GPS)',
                            onPressed: () => rideCtrl
                                .detectCurrentLocationAsPickup(forceManual: true),
                            icon: const Icon(
                              Icons.my_location_rounded,
                              color: Color(0xFF059669),
                              size: 19,
                            ),
                            style: IconButton.styleFrom(
                              backgroundColor: const Color(0xFFD1FAE5),
                              padding: const EdgeInsets.all(6),
                              minimumSize: const Size(34, 34),
                            ),
                          ),
                        ],
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 4),
                      child: Row(
                        children: [
                          const Expanded(child: Divider(height: 1)),
                          TextButton.icon(
                            onPressed: rideCtrl.swapPickupAndDropoff,
                            style: TextButton.styleFrom(
                              foregroundColor: const Color(0xFF0F766E),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 2,
                              ),
                              minimumSize: Size.zero,
                              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                            ),
                            icon: const Icon(Icons.swap_vert_rounded, size: 18),
                            label: const Text(
                              'تبديل',
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ),
                          const Expanded(child: Divider(height: 1)),
                        ],
                      ),
                    ),
                    _RouteFieldTile(
                      icon: Icons.location_on_rounded,
                      color: const Color(0xFFEA580C),
                      label: 'إلى (الوجهة المطلوبة)',
                      value: rideCtrl.dropoffAddress.value.isNotEmpty
                          ? rideCtrl.dropoffAddress.value
                          : 'اضغط للبحث عن وجهتك في إب...',
                      isPlaceholder: rideCtrl.dropoffAddress.value.isEmpty,
                      isActive: mode == SelectionMode.dropoff,
                      onTap: () {
                        rideCtrl.startEditing(SelectionMode.dropoff);
                        _openPlaceSearchSheet(
                          context,
                          rideCtrl,
                          isPickup: false,
                        );
                      },
                      trailing: IconButton(
                        tooltip: 'بحث عن وجهة',
                        onPressed: () {
                          rideCtrl.startEditing(SelectionMode.dropoff);
                          _openPlaceSearchSheet(
                            context,
                            rideCtrl,
                            isPickup: false,
                          );
                        },
                        icon: const Icon(
                          Icons.search_rounded,
                          color: Color(0xFFEA580C),
                          size: 20,
                        ),
                        style: IconButton.styleFrom(
                          backgroundColor: const Color(0xFFFFF7ED),
                        ),
                      ),
                    ),
                    if (rideCtrl.referenceLocations.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      Align(
                        alignment: Alignment.centerRight,
                        child: Text(
                          mode == SelectionMode.pickup
                              ? 'اختيار سريع لنقطة الانطلاق:'
                              : 'وجهات شائعة في إب:',
                          style: const TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.bold,
                            color: Color(0xFF64748B),
                          ),
                        ),
                      ),
                      const SizedBox(height: 6),
                      SizedBox(
                        height: 36,
                        child: ListView.separated(
                          scrollDirection: Axis.horizontal,
                          itemCount: rideCtrl.referenceLocations.length,
                          separatorBuilder: (_, _) => const SizedBox(width: 8),
                          itemBuilder: (_, idx) {
                            final loc = rideCtrl.referenceLocations[idx];
                            final isPickupMode = mode == SelectionMode.pickup;
                            return ActionChip(
                              visualDensity: VisualDensity.compact,
                              avatar: Icon(
                                isPickupMode
                                    ? Icons.trip_origin_rounded
                                    : Icons.place_outlined,
                                size: 15,
                                color: isPickupMode
                                    ? const Color(0xFF059669)
                                    : const Color(0xFFEA580C),
                              ),
                              label: Text(
                                loc.title,
                                style: const TextStyle(fontSize: 12),
                              ),
                              backgroundColor: const Color(0xFFF8FAFC),
                              side: BorderSide(
                                color: isPickupMode
                                    ? const Color(0xFFA7F3D0)
                                    : const Color(0xFFFED7AA),
                              ),
                              onPressed: () =>
                                  rideCtrl.selectReferenceLocation(loc),
                            );
                          },
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // 3. الخطوة الثانية: اختيار نوع المركبة وخيارات الدفع والموعد
              _StepSectionHeader(
                stepNumber: '2',
                title: 'اختر المركبة وطريقة الدفع',
                completed: estimate != null,
              ),
              const SizedBox(height: 8),
              SizedBox(
                height: 110,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: rideCtrl.categories.length,
                  separatorBuilder: (_, _) => const SizedBox(width: 10),
                  itemBuilder: (_, idx) {
                    final cat = rideCtrl.categories[idx];
                    final selected =
                        rideCtrl.selectedCategoryId.value == cat.categoryId;
                    final icon = switch (cat.categoryCode.toLowerCase()) {
                      'comfort' => Icons.directions_car_filled_rounded,
                      'family' || 'bus' => Icons.airport_shuttle_rounded,
                      _ => Icons.local_taxi_rounded,
                    };
                    return InkWell(
                      onTap: () {
                        rideCtrl.selectedCategoryId.value = cat.categoryId;
                        rideCtrl.estimateFare();
                      },
                      borderRadius: BorderRadius.circular(16),
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 180),
                        width: 132,
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: selected
                              ? const Color(0xFF0F766E)
                              : Colors.white,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(
                            color: selected
                                ? const Color(0xFF0F766E)
                                : const Color(0xFFE2E8F0),
                            width: selected ? 2 : 1,
                          ),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Icon(
                                  icon,
                                  color: selected
                                      ? Colors.white
                                      : const Color(0xFF0F766E),
                                  size: 26,
                                ),
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 6,
                                    vertical: 2,
                                  ),
                                  decoration: BoxDecoration(
                                    color: selected
                                        ? Colors.white24
                                        : const Color(0xFFF1F5F9),
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: Text(
                                    '${cat.maxCapacity} ركاب',
                                    style: TextStyle(
                                      fontSize: 10.5,
                                      fontWeight: FontWeight.bold,
                                      color: selected
                                          ? Colors.white
                                          : const Color(0xFF475569),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  cat.categoryName,
                                  style: TextStyle(
                                    fontWeight: FontWeight.bold,
                                    fontSize: 14,
                                    color: selected
                                        ? Colors.white
                                        : const Color(0xFF0F172A),
                                  ),
                                ),
                                Text(
                                  cat.baseFare != null
                                      ? 'تبدأ من ${cat.baseFare!.toStringAsFixed(0)} ر.ي'
                                      : cat.description ?? 'مركبة مساري',
                                  style: TextStyle(
                                    fontSize: 11,
                                    color: selected
                                        ? const Color(0xFFCCFBF1)
                                        : const Color(0xFF64748B),
                                  ),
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
              const SizedBox(height: 10),

              // خيارات سريعة: الدفع + فورية/مجدولة
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                ),
                child: Column(
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: _CompactTogglePill(
                            icon: Icons.payments_outlined,
                            label: 'نقداً',
                            selected: rideCtrl.paymentMethod.value == 'cash',
                            onTap: () => rideCtrl.paymentMethod.value = 'cash',
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: _CompactTogglePill(
                            icon: Icons.account_balance_wallet_outlined,
                            label: 'المحفظة',
                            selected: rideCtrl.paymentMethod.value == 'wallet',
                            onTap: () =>
                                rideCtrl.paymentMethod.value = 'wallet',
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          child: _CompactTogglePill(
                            icon: Icons.flash_on_rounded,
                            label: 'رحلة فورية',
                            selected: !rideCtrl.isScheduled.value,
                            onTap: () => rideCtrl.isScheduled.value = false,
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: _CompactTogglePill(
                            icon: Icons.schedule_rounded,
                            label: 'حجز مجدول',
                            selected: rideCtrl.isScheduled.value,
                            activeColor: const Color(0xFF1D4ED8),
                            onTap: () async {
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
                      Row(
                        children: [
                          const Icon(
                            Icons.event_available_rounded,
                            size: 16,
                            color: Color(0xFF1D4ED8),
                          ),
                          const SizedBox(width: 6),
                          Text(
                            'الموعد: ${rideCtrl.scheduledDateTime.value.toString().substring(0, 16)}',
                            style: const TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.bold,
                              color: Color(0xFF1D4ED8),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 12),

              // 4. بطاقة التسعيرة المسبقة الشفافة (FR-P06)
              if (estimate != null)
                Container(
                  padding: const EdgeInsets.all(14),
                  margin: const EdgeInsets.only(bottom: 12),
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      colors: [Color(0xFFF0FDFA), Color(0xFFCCFBF1)],
                    ),
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: const Color(0xFF5EEAD4)),
                  ),
                  child: Row(
                    children: [
                      const CircleAvatar(
                        backgroundColor: Color(0xFF0F766E),
                        child: Icon(
                          Icons.receipt_long_rounded,
                          color: Colors.white,
                          size: 20,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'التكلفة المحسوبة مسبقاً (بدون مساومة)',
                              style: TextStyle(
                                fontSize: 11.5,
                                color: Color(0xFF115E59),
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            Text(
                              '${estimate.estimatedFare.toStringAsFixed(0)} ريال يمني',
                              style: const TextStyle(
                                fontSize: 18,
                                fontWeight: FontWeight.bold,
                                color: Color(0xFF0F766E),
                              ),
                            ),
                            Text(
                              'المسافة: ${estimate.distanceKm.toStringAsFixed(1)} كم  •  المدة المتوقعة: ${estimate.durationMinutes} دقيقة',
                              style: const TextStyle(
                                fontSize: 12,
                                color: Color(0xFF334155),
                              ),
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

              // 5. زر التأكيد الرئيسي
              FilledButton.icon(
                onPressed: (rideCtrl.isRequestingRide.value ||
                        rideCtrl.isEstimating.value ||
                        rideCtrl.isResolvingPickup.value ||
                        rideCtrl.isResolvingDropoff.value)
                    ? null
                    : () {
                        if (!hasDropoff) {
                          rideCtrl.startEditing(SelectionMode.dropoff);
                          _openPlaceSearchSheet(
                            context,
                            rideCtrl,
                            isPickup: false,
                          );
                          return;
                        }
                        rideCtrl.confirmAndRequestRide();
                      },
                style: FilledButton.styleFrom(
                  minimumSize: const Size.fromHeight(56),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(16),
                  ),
                ),
                icon: rideCtrl.isRequestingRide.value
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(
                          strokeWidth: 2.2,
                          color: Colors.white,
                        ),
                      )
                    : Icon(
                        hasDropoff
                            ? Icons.local_taxi_rounded
                            : Icons.search_rounded,
                      ),
                label: Text(
                  !hasDropoff
                      ? 'اختر وجهتك للبدء'
                      : rideCtrl.isScheduled.value
                          ? 'تأكيد وحجز الرحلة المجدولة'
                          : estimate != null
                              ? 'تأكيد وطلب الرحلة (${estimate.estimatedFare.toStringAsFixed(0)} ر.ي)'
                              : 'تأكيد وطلب الرحلة الآن',
                  style: const TextStyle(
                    fontSize: 15.5,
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

  void _openPlaceSearchSheet(
    BuildContext context,
    PassengerRideController rideCtrl, {
    required bool isPickup,
  }) {
    final ctrl = TextEditingController();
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
        final accent =
            isPickup ? const Color(0xFF059669) : const Color(0xFFEA580C);
        return Padding(
          padding: EdgeInsets.only(
            left: 16,
            right: 16,
            top: 14,
            bottom: MediaQuery.of(ctx).viewInsets.bottom + 16,
          ),
          child: SizedBox(
            height: 430,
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
                Text(
                  isPickup
                      ? 'ابحث عن نقطة الانطلاق في إب'
                      : 'إلى أين تريد الذهاب في إب؟',
                  style: TextStyle(
                    fontSize: 16.5,
                    fontWeight: FontWeight.bold,
                    color: accent,
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: ctrl,
                  autofocus: true,
                  onChanged: rideCtrl.searchIbbPlaces,
                  decoration: InputDecoration(
                    hintText: 'اكتب مثلاً: جامعة إب، شارع تعز، مستشفى الثورة...',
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
                      return const Center(child: CircularProgressIndicator());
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
                            isPickup
                                ? Icons.trip_origin_rounded
                                : Icons.location_on_rounded,
                            color: accent,
                          ),
                          title: Text(
                            loc.title,
                            style: const TextStyle(fontWeight: FontWeight.bold),
                          ),
                          subtitle: Text(
                            loc.addressText,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          onTap: () {
                            Navigator.of(ctx).pop();
                            rideCtrl.selectReferenceLocation(
                              loc,
                              targetMode: isPickup ? 'pickup' : 'dropoff',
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
    ).whenComplete(() {
      Future<void>.delayed(const Duration(milliseconds: 400), ctrl.dispose);
    });
  }
}

/// التبويب الرابع: مركز الحساب والأمان والدعم الفني (كل وظائف المشروع في مكان واحد سهل)
class _AccountHubTab extends StatelessWidget {
  final PassengerAuthController authCtrl;

  const _AccountHubTab({required this.authCtrl});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        elevation: 0.5,
        centerTitle: true,
        title: const Text(
          'حسابي والأمان',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
      ),
      body: Obx(() {
        final u = authCtrl.currentUser.value;
        final profile = u?.passengerProfile;

        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // بطاقة العميل
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [Color(0xFF0F766E), Color(0xFF115E59)],
                ),
                borderRadius: BorderRadius.circular(20),
              ),
              child: Row(
                children: [
                  const CircleAvatar(
                    radius: 28,
                    backgroundColor: Colors.white24,
                    child: Icon(
                      Icons.person_rounded,
                      color: Colors.white,
                      size: 32,
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          u?.fullName ?? 'عميل مساري',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 17,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          u?.phone ?? u?.email ?? '',
                          style: const TextStyle(
                            color: Color(0xFFCCFBF1),
                            fontSize: 12.5,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          '${profile?.totalCompletedRides ?? 0} رحلة مكتملة • ${profile?.loyaltyPointsBalance ?? 0} نقطة ولاء',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),

            // شبكة الاختصارات السريعة
            Row(
              children: [
                Expanded(
                  child: _QuickHubCard(
                    icon: Icons.work_outline_rounded,
                    color: const Color(0xFFD97706),
                    bgColor: const Color(0xFFFEF3C7),
                    title: 'المفقودات',
                    subtitle: 'بلاغ ومتابعة',
                    onTap: () => Get.to(() => const LostItemsScreen()),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: _QuickHubCard(
                    icon: Icons.support_agent_rounded,
                    color: const Color(0xFFDC2626),
                    bgColor: const Color(0xFFFEE2E2),
                    title: 'الشكاوى والطوارئ',
                    subtitle: 'الدعم وأرقام إب',
                    onTap: () => Get.to(() => const SupportComplaintsScreen()),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),

            // قائمة الإعدادات والخدمات
            Container(
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: const Color(0xFFE2E8F0)),
              ),
              child: Column(
                children: [
                  _HubListTile(
                    icon: Icons.person_outline_rounded,
                    title: 'الملف الشخصي وأرقام الطوارئ',
                    subtitle: 'تحديث بياناتك وتغيير كلمة المرور',
                    onTap: () => Get.to(() => const PassengerProfileScreen()),
                  ),
                  const Divider(height: 1, indent: 56),
                  _HubListTile(
                    icon: Icons.star_outline_rounded,
                    title: 'تقييماتي',
                    subtitle: 'عرض تقييماتك السابقة للسائقين',
                    onTap: () => Get.to(() => const PassengerRatingsScreen()),
                  ),
                  const Divider(height: 1, indent: 56),
                  _HubListTile(
                    icon: Icons.notifications_outlined,
                    title: 'الإشعارات والتنبيهات',
                    subtitle: 'عرض وقراءة وحذف الإشعارات',
                    onTap: () => Get.to(() => const NotificationsScreen()),
                  ),
                  const Divider(height: 1, indent: 56),
                  _HubListTile(
                    icon: Icons.help_outline_rounded,
                    title: 'دليل الاستخدام السريع',
                    subtitle: 'تعرّف على خطوات طلب الرحلة والأمان في مساري',
                    onTap: () => _showQuickHelpSheet(context),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),

            OutlinedButton.icon(
              onPressed: () => authCtrl.logout(),
              style: OutlinedButton.styleFrom(
                minimumSize: const Size.fromHeight(50),
                foregroundColor: const Color(0xFFDC2626),
                side: const BorderSide(color: Color(0xFFFCA5A5)),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
              ),
              icon: const Icon(Icons.logout_rounded),
              label: const Text(
                'تسجيل الخروج',
                style: TextStyle(fontWeight: FontWeight.bold),
              ),
            ),
          ],
        );
      }),
    );
  }
}

void _showQuickHelpSheet(BuildContext context) {
  showModalBottomSheet<void>(
    context: context,
    backgroundColor: Colors.white,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (ctx) {
      return Padding(
        padding: const EdgeInsets.fromLTRB(20, 14, 20, 24),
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
              'كيف تستخدم تطبيق مساري بسهولة؟',
              style: TextStyle(
                fontSize: 17,
                fontWeight: FontWeight.bold,
                color: Color(0xFF0F766E),
              ),
            ),
            const SizedBox(height: 14),
            const _GuideStepRow(
              numText: '1',
              title: 'حدد وجهتك في إب',
              desc: 'اختر من المعالم الشائعة أو ابحث بالاسم أو انقر على الخريطة.',
            ),
            const _GuideStepRow(
              numText: '2',
              title: 'شاهد السعر المسبق واختر المركبة',
              desc: 'يُحسب السعر تلقائياً قبل الطلب بدون أي مساومة.',
            ),
            const _GuideStepRow(
              numText: '3',
              title: 'تتبع السائق وشارك مسارك بأمان',
              desc: 'تابع موقع المركبة لحظياً وشارك المسار مع أهلك أو استخدم SOS عند الطوارئ.',
            ),
            const _GuideStepRow(
              numText: '4',
              title: 'اكسب نقاط الولاء واستبدلها',
              desc: 'كل رحلة تمنحك نقاط ولاء يمكنك استبدالها بخصومات ومشاوير من تبويب المحفظة.',
            ),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: const Text('فهمت، لنبدأ!'),
            ),
          ],
        ),
      );
    },
  );
}

class _StepSectionHeader extends StatelessWidget {
  final String stepNumber;
  final String title;
  final bool completed;

  const _StepSectionHeader({
    required this.stepNumber,
    required this.title,
    required this.completed,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        CircleAvatar(
          radius: 12,
          backgroundColor:
              completed ? const Color(0xFF059669) : const Color(0xFF0F766E),
          child: completed
              ? const Icon(Icons.check_rounded, size: 14, color: Colors.white)
              : Text(
                  stepNumber,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 12,
                    fontWeight: FontWeight.bold,
                  ),
                ),
        ),
        const SizedBox(width: 8),
        Text(
          title,
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.bold,
            color: Color(0xFF0F172A),
          ),
        ),
      ],
    );
  }
}

class _RouteFieldTile extends StatelessWidget {
  final IconData icon;
  final Color color;
  final String label;
  final String value;
  final bool isActive;
  final bool isPlaceholder;
  final VoidCallback onTap;
  final Widget? trailing;

  const _RouteFieldTile({
    required this.icon,
    required this.color,
    required this.label,
    required this.value,
    required this.isActive,
    required this.onTap,
    this.isPlaceholder = false,
    this.trailing,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        decoration: BoxDecoration(
          color: isActive
              ? color.withValues(alpha: 0.07)
              : const Color(0xFFF8FAFC),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(
            color: isActive ? color : const Color(0xFFE2E8F0),
            width: isActive ? 1.5 : 1,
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
                  Text(
                    label,
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: isActive ? color : const Color(0xFF64748B),
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    value,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 13.5,
                      height: 1.35,
                      fontWeight:
                          isPlaceholder ? FontWeight.normal : FontWeight.bold,
                      color: isPlaceholder
                          ? const Color(0xFF94A3B8)
                          : const Color(0xFF0F172A),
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

class _CompactTogglePill extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;
  final Color activeColor;

  const _CompactTogglePill({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
    this.activeColor = const Color(0xFF0F766E),
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 10),
        decoration: BoxDecoration(
          color: selected ? activeColor : const Color(0xFFF8FAFC),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: selected ? activeColor : const Color(0xFFE2E8F0),
          ),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              icon,
              size: 17,
              color: selected ? Colors.white : const Color(0xFF475569),
            ),
            const SizedBox(width: 6),
            Text(
              label,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.bold,
                color: selected ? Colors.white : const Color(0xFF334155),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _QuickHubCard extends StatelessWidget {
  final IconData icon;
  final Color color;
  final Color bgColor;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  const _QuickHubCard({
    required this.icon,
    required this.color,
    required this.bgColor,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(18),
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: const Color(0xFFE2E8F0)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              CircleAvatar(
                radius: 20,
                backgroundColor: bgColor,
                child: Icon(icon, color: color, size: 22),
              ),
              const SizedBox(height: 10),
              Text(
                title,
                style: const TextStyle(
                  fontWeight: FontWeight.bold,
                  fontSize: 14,
                  color: Color(0xFF0F172A),
                ),
              ),
              Text(
                subtitle,
                style: const TextStyle(
                  fontSize: 11.5,
                  color: Color(0xFF64748B),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _HubListTile extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  const _HubListTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return ListTile(
      leading: CircleAvatar(
        radius: 19,
        backgroundColor: const Color(0xFFF0FDFA),
        child: Icon(icon, color: const Color(0xFF0F766E), size: 20),
      ),
      title: Text(
        title,
        style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
      ),
      subtitle: Text(
        subtitle,
        style: const TextStyle(fontSize: 12, color: Color(0xFF64748B)),
      ),
      trailing: const Icon(
        Icons.chevron_right_rounded,
        color: Color(0xFF94A3B8),
      ),
      onTap: onTap,
    );
  }
}

class _GuideStepRow extends StatelessWidget {
  final String numText;
  final String title;
  final String desc;

  const _GuideStepRow({
    required this.numText,
    required this.title,
    required this.desc,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          CircleAvatar(
            radius: 13,
            backgroundColor: const Color(0xFF0F766E),
            child: Text(
              numText,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 12,
                fontWeight: FontWeight.bold,
              ),
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(
                    fontWeight: FontWeight.bold,
                    fontSize: 13.5,
                  ),
                ),
                Text(
                  desc,
                  style: const TextStyle(
                    fontSize: 12,
                    color: Color(0xFF64748B),
                    height: 1.4,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
