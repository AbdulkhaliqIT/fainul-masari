import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../core/utils/geo_utils.dart';
import '../../../models/ride_models.dart';
import '../../auth/auth_controller.dart';
import '../../notifications/screens/notifications_screen.dart';
import '../../profile/screens/driver_documents_screen.dart';
import '../../profile/screens/driver_profile_screen.dart';
import '../../ratings/screens/driver_ratings_screen.dart';
import '../../rides/ride_controller.dart';
import '../../rides/screens/active_ride_screen.dart';
import '../../rides/screens/ride_history_screen.dart';
import '../../support/screens/support_complaints_screen.dart';
import '../../vehicles/screens/vehicles_screen.dart';
import '../../wallet/screens/driver_wallet_screen.dart';
import '../driver_home_controller.dart';
import '../widgets/ibb_interactive_map.dart';

/// لوحة السائق الرئيسية: التوفر، الخريطة التفاعلية، بث الموقع، والطلبات الواردة
class DriverHomeScreen extends StatelessWidget {
  const DriverHomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final authController = Get.find<AuthController>();
    final homeController = Get.isRegistered<DriverHomeController>()
        ? Get.find<DriverHomeController>()
        : Get.put(DriverHomeController(), permanent: true);
    final rideController = Get.isRegistered<RideController>()
        ? Get.find<RideController>()
        : Get.put(RideController(), permanent: true);

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      drawer: _DriverNavigationDrawer(authController: authController),
      appBar: AppBar(
        title: const Text(
          'لوحة السائق',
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
            tooltip: 'تحديث بيانات الحساب',
            onPressed: () {
              authController.refreshDriverStatus(showFeedback: false);
              if (homeController.isOnline) {
                rideController.fetchAvailableRequests();
              }
            },
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      body: SafeArea(
        child: Obx(() {
          final user = authController.currentUser.value;
          final profile = user?.driverProfile;
          final availability = user?.availabilityStatus ?? 'offline';
          final isOnline = availability == 'online';
          final isOnTrip = availability == 'on_trip';
          final activeRide = rideController.activeRide.value;
          final recovery = rideController.rideRecoveryState.value;

          final statusText = isOnline
              ? 'متصل — جاهز لاستقبال الرحلات'
              : isOnTrip
                  ? 'في رحلة نشطة حالياً'
                  : 'غير متصل — متوقف عن الاستقبال';

          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              if (recovery == RideRecoveryState.checking)
                const ListTile(
                  leading: SizedBox.square(
                    dimension: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  ),
                  title: Text('جارٍ التحقق من الرحلة النشطة'),
                )
              else if (recovery == RideRecoveryState.failed)
                ListTile(
                  title: const Text('تعذّر التحقق من الرحلة النشطة'),
                  trailing: TextButton(
                    onPressed: rideController.recoverActiveRide,
                    child: const Text('إعادة المحاولة'),
                  ),
                ),

              // شريط العودة السريعة للرحلة النشطة إن وجدت
              if (activeRide != null && activeRide.isActive) ...[
                Material(
                  color: const Color(0xFF1D4ED8),
                  borderRadius: BorderRadius.circular(16),
                  child: InkWell(
                    onTap: () => Get.to(() => const ActiveRideScreen()),
                    borderRadius: BorderRadius.circular(16),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 16,
                        vertical: 14,
                      ),
                      child: Row(
                        children: [
                          const Icon(
                            Icons.local_taxi_rounded,
                            color: Colors.white,
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Text(
                              'لديك رحلة نشطة مع ${activeRide.passengerName} — اضغط للمتابعة',
                              style: const TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.bold,
                                fontSize: 13.5,
                              ),
                            ),
                          ),
                          const Icon(
                            Icons.arrow_forward_ios_rounded,
                            color: Colors.white,
                            size: 16,
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
              ],

              // 1. بطاقة السائق وزر تبديل التوفر التفاعلي (Online / Offline)
              Container(
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: isOnline
                        ? const [Color(0xFF059669), Color(0xFF0F766E)]
                        : const [Color(0xFF1E293B), Color(0xFF334155)],
                    begin: Alignment.topRight,
                    end: Alignment.bottomLeft,
                  ),
                  borderRadius: BorderRadius.circular(22),
                  boxShadow: [
                    BoxShadow(
                      color: (isOnline
                              ? const Color(0xFF059669)
                              : const Color(0xFF1E293B))
                          .withValues(alpha: 0.22),
                      blurRadius: 16,
                      offset: const Offset(0, 8),
                    ),
                  ],
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        CircleAvatar(
                          radius: 26,
                          backgroundColor: Colors.white.withValues(alpha: 0.18),
                          child: const Icon(
                            Icons.person_rounded,
                            size: 30,
                            color: Colors.white,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                user?.fullName ?? 'سائق مساري',
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 18,
                                  fontWeight: FontWeight.bold,
                                ),
                                overflow: TextOverflow.ellipsis,
                              ),
                              const SizedBox(height: 3),
                              Row(
                                children: [
                                  const Icon(
                                    Icons.star_rounded,
                                    size: 16,
                                    color: Color(0xFFFBBF24),
                                  ),
                                  const SizedBox(width: 4),
                                  Text(
                                    '${(profile?.ratingAvg ?? 0.0).toStringAsFixed(1)} (${profile?.totalRatings ?? 0})',
                                    style: const TextStyle(
                                      color: Color(0xFFE2E8F0),
                                      fontSize: 12.5,
                                    ),
                                  ),
                                  const SizedBox(width: 12),
                                  const Icon(
                                    Icons.route_rounded,
                                    size: 15,
                                    color: Color(0xFF99F6E4),
                                  ),
                                  const SizedBox(width: 4),
                                  Text(
                                    '${profile?.totalCompletedRides ?? 0} رحلة',
                                    style: const TextStyle(
                                      color: Color(0xFFE2E8F0),
                                      fontSize: 12.5,
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),

                    // زر التبديل البارز (Online / Offline)
                    Material(
                      color: Colors.white.withValues(alpha: 0.14),
                      borderRadius: BorderRadius.circular(16),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 10,
                        ),
                        child: Row(
                          children: [
                            Container(
                              width: 12,
                              height: 12,
                              decoration: BoxDecoration(
                                color: isOnline
                                    ? const Color(0xFF34D399)
                                    : isOnTrip
                                        ? const Color(0xFF60A5FA)
                                        : const Color(0xFF94A3B8),
                                shape: BoxShape.circle,
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                statusText,
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontWeight: FontWeight.w600,
                                  fontSize: 13.5,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            FilledButton(
                              onPressed:
                                  homeController.isTogglingAvailability.value ||
                                          isOnTrip
                                      ? null
                                      : homeController.toggleAvailability,
                              style: FilledButton.styleFrom(
                                backgroundColor: isOnline
                                    ? const Color(0xFFDC2626)
                                    : const Color(0xFF10B981),
                                foregroundColor: Colors.white,
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 16,
                                  vertical: 10,
                                ),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(12),
                                ),
                              ),
                              child: homeController.isTogglingAvailability.value
                                  ? const SizedBox(
                                      width: 18,
                                      height: 18,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2.2,
                                        color: Colors.white,
                                      ),
                                    )
                                  : Text(
                                      isOnline
                                          ? 'إيقاف (Offline)'
                                          : 'اتصال (Online)',
                                      style: const TextStyle(
                                        fontWeight: FontWeight.bold,
                                        fontSize: 13,
                                      ),
                                    ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // 2. قائمة الطلبات الواردة الفورية عندما يكون السائق Online
              if (isOnline && recovery == RideRecoveryState.ready) ...[
                _IncomingRequestsSection(rideController: rideController),
                const SizedBox(height: 16),
              ],

              // 3. تنبيه فوري للطلبات القريبة (< 1.5 كم) + الخريطة التفاعلية لمدينة إب
              Builder(
                builder: (_) {
                  final nearbyList = isOnline
                      ? rideController.getNearbyRequests(
                          homeController.currentLat.value,
                          homeController.currentLng.value,
                        )
                      : const <(RideRequestModel, double)>[];

                  final nearbyPins = nearbyList
                      .map(
                        (entry) => NearbyRequestPin(
                          requestId: entry.$1.requestId,
                          passengerName: entry.$1.passengerName,
                          latitude: entry.$1.pickupLatitude,
                          longitude: entry.$1.pickupLongitude,
                          distanceText: GeoUtils.formatDistanceArabic(entry.$2),
                          estimatedFare: entry.$1.estimatedFare,
                        ),
                      )
                      .toList();

                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (nearbyList.isNotEmpty) ...[
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 14,
                            vertical: 10,
                          ),
                          decoration: BoxDecoration(
                            color: const Color(0xFFDBEAFE),
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: const Color(0xFF3B82F6)),
                          ),
                          child: Row(
                            children: [
                              const Icon(
                                Icons.near_me_rounded,
                                color: Color(0xFF1D4ED8),
                                size: 20,
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  'طلب رحلة قريب منك على بُعد ${GeoUtils.formatDistanceArabic(nearbyList.first.$2)} (${nearbyList.first.$1.passengerName})',
                                  style: const TextStyle(
                                    color: Color(0xFF1E3A8A),
                                    fontWeight: FontWeight.bold,
                                    fontSize: 12.5,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 10),
                      ],
                      IbbInteractiveMap(
                        latitude: homeController.currentLat.value,
                        longitude: homeController.currentLng.value,
                        heading: homeController.currentHeading.value,
                        isOnline: isOnline,
                        nearbyRequests: nearbyPins,
                        onlineDrivers: homeController.otherOnlineDrivers.toList(),
                        onSelectLocation: homeController.updatePinFromMap,
                        onRecenter: homeController.recenterOnIbb,
                      ),
                    ],
                  );
                },
              ),
              const SizedBox(height: 14),

              // 4. بطاقة بث الموقع اللحظي + زر "تحديث موقعي الآن"
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(8),
                          decoration: BoxDecoration(
                            color: isOnline
                                ? const Color(0xFFD1FAE5)
                                : const Color(0xFFF1F5F9),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Icon(
                            Icons.gps_fixed_rounded,
                            size: 20,
                            color: isOnline
                                ? const Color(0xFF059669)
                                : const Color(0xFF64748B),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                isOnline
                                    ? 'البث التلقائي للموقع نشط (كل 10 ثوانٍ)'
                                    : 'البث التلقائي متوقف (فعّل حالة متصل)',
                                style: const TextStyle(
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.bold,
                                  color: Color(0xFF0F172A),
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                homeController.locationStatusText.value,
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: Color(0xFF64748B),
                                ),
                              ),
                            ],
                          ),
                        ),
                        if (homeController.locationSyncCount.value > 0)
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 4,
                            ),
                            decoration: BoxDecoration(
                              color: const Color(0xFFF0FDFA),
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: Text(
                              '${homeController.locationSyncCount.value} إرسال',
                              style: const TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.bold,
                                color: Color(0xFF0F766E),
                              ),
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          flex: 3,
                          child: FilledButton.icon(
                            onPressed: homeController.isUpdatingLocation.value
                                ? null
                                : () => homeController.sendLocationNow(
                                      manual: true,
                                      tryGps: false,
                                    ),
                            style: FilledButton.styleFrom(
                              minimumSize: const Size.fromHeight(46),
                              padding:
                                  const EdgeInsets.symmetric(horizontal: 10),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                            ),
                            icon: homeController.isUpdatingLocation.value
                                ? const SizedBox(
                                    width: 18,
                                    height: 18,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2.2,
                                      color: Colors.white,
                                    ),
                                  )
                                : const Icon(Icons.send_rounded, size: 17),
                            label: const FittedBox(
                              fit: BoxFit.scaleDown,
                              child: Text(
                                'تحديث موقعي الآن',
                                style: TextStyle(fontWeight: FontWeight.bold),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Flexible(
                          flex: 2,
                          child: OutlinedButton.icon(
                            onPressed: () =>
                                Get.to(() => const VehiclesScreen()),
                            style: OutlinedButton.styleFrom(
                              minimumSize: const Size.fromHeight(46),
                              padding:
                                  const EdgeInsets.symmetric(horizontal: 10),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                            ),
                            icon: const Icon(
                              Icons.directions_car_outlined,
                              size: 17,
                            ),
                            label: const FittedBox(
                              fit: BoxFit.scaleDown,
                              child: Text(
                                'مركباتي',
                                style: TextStyle(fontWeight: FontWeight.bold),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),

              // 5. اختصارات سريعة لجميع خدمات السائق
              GridView.count(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                crossAxisCount: 3,
                crossAxisSpacing: 10,
                mainAxisSpacing: 10,
                childAspectRatio: 1.08,
                children: [
                  _QuickActionTile(
                    icon: Icons.account_balance_wallet_outlined,
                    label: 'المحفظة',
                    onTap: () => Get.to(() => const DriverWalletScreen()),
                  ),
                  _QuickActionTile(
                    icon: Icons.history_rounded,
                    label: 'سجل الرحلات',
                    onTap: () => Get.to(() => const RideHistoryScreen()),
                  ),
                  _QuickActionTile(
                    icon: Icons.directions_car_filled_outlined,
                    label: 'مركباتي',
                    onTap: () => Get.to(() => const VehiclesScreen()),
                  ),
                  _QuickActionTile(
                    icon: Icons.folder_shared_outlined,
                    label: 'الوثائق',
                    onTap: () => Get.to(() => const DriverDocumentsScreen()),
                  ),
                  _QuickActionTile(
                    icon: Icons.star_outline_rounded,
                    label: 'التقييمات',
                    onTap: () => Get.to(() => const DriverRatingsScreen()),
                  ),
                  _QuickActionTile(
                    icon: Icons.support_agent_outlined,
                    label: 'الدعم الفني',
                    onTap: () => Get.to(() => const SupportComplaintsScreen()),
                  ),
                ],
              ),
            ],
          );
        }),
      ),
    );
  }
}

class _QuickActionTile extends StatelessWidget {
  final IconData icon;
  final String label;
  final VoidCallback onTap;

  const _QuickActionTile({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: const Color(0xFFE2E8F0)),
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, color: const Color(0xFF0F766E), size: 26),
              const SizedBox(height: 6),
              Text(
                label,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.bold,
                  color: Color(0xFF0F172A),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _DriverNavigationDrawer extends StatelessWidget {
  final AuthController authController;

  const _DriverNavigationDrawer({required this.authController});

  @override
  Widget build(BuildContext context) {
    return Drawer(
      backgroundColor: Colors.white,
      child: Obx(() {
        final user = authController.currentUser.value;
        return ListView(
          padding: EdgeInsets.zero,
          children: [
            DrawerHeader(
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  colors: [Color(0xFF0F766E), Color(0xFF115E59)],
                  begin: Alignment.topRight,
                  end: Alignment.bottomLeft,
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
                    user?.fullName ?? 'سائق مساري',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 17,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  Text(
                    user?.phone ?? user?.email ?? '',
                    style: const TextStyle(
                      color: Color(0xFFCCFBF1),
                      fontSize: 12.5,
                    ),
                  ),
                ],
              ),
            ),
            _drawerTile(Icons.person_outline_rounded, 'الملف الشخصي', () {
              Get.back();
              Get.to(() => const DriverProfileScreen());
            }),
            _drawerTile(Icons.folder_shared_outlined, 'وثائق السائق والمركبة',
                () {
              Get.back();
              Get.to(() => const DriverDocumentsScreen());
            }),
            _drawerTile(Icons.directions_car_outlined, 'مركباتي', () {
              Get.back();
              Get.to(() => const VehiclesScreen());
            }),
            _drawerTile(
                Icons.account_balance_wallet_outlined, 'المحفظة والأرباح', () {
              Get.back();
              Get.to(() => const DriverWalletScreen());
            }),
            _drawerTile(Icons.history_rounded, 'سجل الرحلات والمجدولة', () {
              Get.back();
              Get.to(() => const RideHistoryScreen());
            }),
            _drawerTile(Icons.star_outline_rounded, 'تقييمات العملاء', () {
              Get.back();
              Get.to(() => const DriverRatingsScreen());
            }),
            _drawerTile(Icons.notifications_outlined, 'الإشعارات', () {
              Get.back();
              Get.to(() => const NotificationsScreen());
            }),
            _drawerTile(Icons.support_agent_outlined, 'الدعم الفني والشكاوى',
                () {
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
                authController.logout();
              },
            ),
          ],
        );
      }),
    );
  }

  Widget _drawerTile(IconData icon, String title, VoidCallback onTap) {
    return ListTile(
      leading: Icon(icon, color: const Color(0xFF0F766E)),
      title: Text(title, style: const TextStyle(fontWeight: FontWeight.w600)),
      onTap: onTap,
    );
  }
}

class _IncomingRequestsSection extends StatelessWidget {
  final RideController rideController;

  const _IncomingRequestsSection({required this.rideController});

  @override
  Widget build(BuildContext context) {
    return Obx(() {
      final requests = rideController.availableRequests;
      final loadState = rideController.requestsLoadState.value;
      final acceptingId = rideController.acceptingRequestId.value;

      return Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: const Color(0xFF99F6E4)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                const Icon(
                  Icons.notifications_active_outlined,
                  color: Color(0xFF0F766E),
                  size: 22,
                ),
                const SizedBox(width: 8),
                const Expanded(
                  child: Text(
                    'طلبات الرحلات الواردة',
                    style: TextStyle(
                      fontSize: 15.5,
                      fontWeight: FontWeight.bold,
                      color: Color(0xFF0F172A),
                    ),
                  ),
                ),
                IconButton(
                  tooltip: 'تحديث الطلبات',
                  onPressed: rideController.isLoadingRequests.value
                      ? null
                      : () => rideController.fetchAvailableRequests(),
                  icon: const Icon(Icons.refresh_rounded, size: 20),
                ),
              ],
            ),
            const SizedBox(height: 8),
            if (loadState == RideRequestsLoadState.loading)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 18),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (loadState == RideRequestsLoadState.failed) ...[
              const Text('تعذّر تحميل الطلبات', textAlign: TextAlign.center),
              Center(
                child: TextButton(
                  onPressed: () => rideController.fetchAvailableRequests(),
                  child: const Text('إعادة المحاولة'),
                ),
              ),
            ] else if (requests.isEmpty)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 14),
                child: Text(
                  'لا توجد طلبات متاحة',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 13,
                    color: Color(0xFF64748B),
                    height: 1.5,
                  ),
                ),
              )
            else
              ...requests.map(
                (req) => Padding(
                  padding: const EdgeInsets.only(top: 10),
                  child: _RideRequestCard(
                    request: req,
                    isAccepting: acceptingId == req.requestId,
                    onAccept: acceptingId == null
                        ? () => rideController.acceptRequest(req)
                        : null,
                  ),
                ),
              ),
          ],
        ),
      );
    });
  }
}

class _RideRequestCard extends StatelessWidget {
  final RideRequestModel request;
  final bool isAccepting;
  final VoidCallback? onAccept;

  const _RideRequestCard({
    required this.request,
    required this.isAccepting,
    required this.onAccept,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFFF8FAFC),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFFCBD5E1)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const Icon(Icons.person_pin_circle_rounded,
                  color: Color(0xFF0F766E), size: 22),
              const SizedBox(width: 6),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      request.passengerName,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF0F172A),
                      ),
                    ),
                    Text('طلب #${request.requestId}'),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: const Color(0xFF0F766E),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(
                  '${request.estimatedFare.toStringAsFixed(0)} ريال',
                  style: const TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.bold,
                    fontSize: 13,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              const Icon(Icons.trip_origin_rounded,
                  size: 16, color: Color(0xFF059669)),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  'من: ${request.pickupAddress}',
                  style: const TextStyle(fontSize: 13, color: Color(0xFF334155)),
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Row(
            children: [
              const Icon(Icons.location_on_rounded,
                  size: 16, color: Color(0xFFDC2626)),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  'إلى: ${request.dropoffAddress}',
                  style: const TextStyle(fontSize: 13, color: Color(0xFF334155)),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Text(
                'المسافة: ${request.estimatedDistanceKm.toStringAsFixed(1)} كم • المدة: ${request.estimatedDurationMinutes} د',
                style: const TextStyle(fontSize: 12, color: Color(0xFF64748B)),
              ),
              const Spacer(),
              FilledButton(
                onPressed: onAccept,
                style: FilledButton.styleFrom(
                  backgroundColor: const Color(0xFF059669),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 18,
                    vertical: 10,
                  ),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                child: isAccepting
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(
                          strokeWidth: 2.2,
                          color: Colors.white,
                        ),
                      )
                    : const Text(
                        'قبول الرحلة',
                        style: TextStyle(fontWeight: FontWeight.bold),
                      ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
