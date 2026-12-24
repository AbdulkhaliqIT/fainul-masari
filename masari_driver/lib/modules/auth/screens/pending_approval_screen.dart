import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../models/driver_extra_models.dart';
import '../../../models/vehicle_model.dart';
import '../../profile/profile_controller.dart';
import '../../profile/screens/driver_documents_screen.dart';
import '../../profile/screens/driver_profile_screen.dart';
import '../../vehicles/screens/vehicles_screen.dart';
import '../auth_controller.dart';

class PendingApprovalScreen extends StatefulWidget {
  const PendingApprovalScreen({super.key});

  @override
  State<PendingApprovalScreen> createState() => _PendingApprovalScreenState();
}

class _PendingApprovalScreenState extends State<PendingApprovalScreen> {
  final _auth = Get.find<AuthController>();
  late final ProfileController _profile;

  @override
  void initState() {
    super.initState();
    _profile = Get.put(ProfileController());
    _profile.fetchDocumentsAndVehicles();
  }

  Future<void> _open(Widget screen) async {
    await Get.to(() => screen);
    if (mounted) await _profile.fetchDocumentsAndVehicles();
  }

  Future<void> _refresh() async {
    await _auth.refreshDriverStatus();
    if (mounted) await _profile.fetchDocumentsAndVehicles();
  }

  DriverDocumentModel? _latest(String type, int? vehicleId) {
    final matching = _profile.documents.where((d) =>
        d.documentType == type && d.vehicleId == vehicleId);
    DriverDocumentModel? latest;
    for (final document in matching) {
      if (latest == null || document.documentId > latest.documentId) latest = document;
    }
    return latest;
  }

  bool _submitted(DriverDocumentModel? document) {
    if (document == null || document.verificationStatus == 'rejected') return false;
    final expiry = DateTime.tryParse(document.expiryDate ?? '');
    return expiry == null || !expiry.isBefore(DateTime.now());
  }

  String _documentState(DriverDocumentModel? document) {
    if (document == null) return 'ناقص';
    if (document.verificationStatus == 'rejected') return 'مرفوض';
    if (!_submitted(document)) return 'منتهي الصلاحية';
    return document.verificationStatus == 'approved' ? 'معتمد' : 'مقدم للمراجعة';
  }

  // All vehicle documents in the checklist must belong to the same vehicle.
  VehicleModel? _reviewVehicle() {
    VehicleModel? selected;
    int best = -1;
    for (final vehicle in _profile.vehicles) {
      final score = (_submitted(_latest('car_registration', vehicle.vehicleId)) ? 1 : 0) +
          (_submitted(_latest('insurance', vehicle.vehicleId)) ? 1 : 0);
      if (selected == null || score > best ||
          (score == best && vehicle.isActive && !selected.isActive)) {
        selected = vehicle;
        best = score;
      }
    }
    return selected;
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: const Color(0xFFF8FAFC),
    appBar: AppBar(
      title: const Text('استكمال ملف السائق'),
      centerTitle: true,
      automaticallyImplyLeading: false,
    ),
    body: SafeArea(child: Obx(() {
      final user = _auth.currentUser.value;
      final state = user?.approvalStatus ?? 'pending';
      final label = switch (state) {
        'approved' => 'معتمد',
        'rejected' => 'مرفوض',
        'suspended' => 'معلّق',
        _ => 'قيد المراجعة',
      };
      final personal = user?.driverProfile;
      final personalReady = user != null && user.fullName.isNotEmpty && user.phone.isNotEmpty &&
          user.email.isNotEmpty && personal != null && personal.licenseNumber.isNotEmpty &&
          (DateTime.tryParse(personal.licenseExpiry)?.isAfter(DateTime.now()) ?? false);
      final vehicle = _reviewVehicle();
      final license = _latest('driving_license', null);
      final identity = _latest('identity_card', null);
      final registration = vehicle == null ? null : _latest('car_registration', vehicle.vehicleId);
      final insurance = vehicle == null ? null : _latest('insurance', vehicle.vehicleId);
      final items = <(String, bool, String)>[
        ('البيانات الشخصية والرخصة', personalReady, personalReady ? 'مكتملة' : 'تحتاج استكمالًا'),
        ('بيانات المركبة', vehicle != null, vehicle?.plateNumber ?? 'ناقص'),
        ('رخصة القيادة', _submitted(license), _documentState(license)),
        ('البطاقة الشخصية', _submitted(identity), _documentState(identity)),
        ('استمارة المركبة', _submitted(registration), _documentState(registration)),
        ('وثيقة التأمين', _submitted(insurance), _documentState(insurance)),
      ];
      final completed = items.where((item) => item.$2).length;
      final rejected = _profile.documents.where((doc) =>
          doc.isCurrent && doc.verificationStatus == 'rejected');
      final vehicleState = switch (vehicle?.status) {
        'active' => 'مفعّلة',
        'suspended' => 'موقوفة',
        'under_maintenance' => 'قيد الصيانة',
        _ => 'غير مفعّلة',
      };
      return Center(child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
        child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 520),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Card(child: Padding(padding: const EdgeInsets.all(18),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  const Icon(Icons.badge_outlined, size: 38, color: Color(0xFF0F766E)),
                  const SizedBox(width: 12),
                  Expanded(child: Text(user?.fullName ?? 'السائق', style: Theme.of(context).textTheme.titleLarge)),
                  Chip(label: Text(label)),
                ]),
                const SizedBox(height: 8),
                Text('حالة الحساب: ${user?.status == 'active' ? 'نشط' : user?.status ?? label} · اعتماد السائق: $label'),
                const SizedBox(height: 8),
                if (vehicle != null)
                  Text('المركبة ${vehicle.plateNumber} · $vehicleState',
                      style: const TextStyle(fontWeight: FontWeight.w600)),
                Text(state == 'rejected'
                    ? 'راجع سبب القرار واستكمل البيانات أو أعد تقديم الوثائق المرفوضة.'
                    : state == 'suspended'
                      ? 'حالة العمل معلّقة. يمكنك مراجعة ملفك وقرار الإدارة.'
                      : completed == items.length
                        ? 'اكتمل التقديم. انتظر قرار الإدارة بشأن الحساب والمركبة.'
                        : 'استكمل بياناتك ومركبتك ووثائقك للمراجعة. استقبال الرحلات يتطلب اعتماد حسابك وتفعيل مركبة.'),
                if (_profile.approvalReason.value case final reason?)
                  Padding(padding: const EdgeInsets.only(top: 8), child: Text('سبب قرار الإدارة: $reason')),
              ]),
            )),
            const SizedBox(height: 12),
            Card(child: Padding(padding: const EdgeInsets.all(16),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text('اكتمال ملف المراجعة', style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 8),
                if (_profile.isLoadingDocuments.value && !_profile.profileLoaded.value)
                  const LinearProgressIndicator(),
                if (_profile.profileError.value.isNotEmpty)
                  Text('تعذر تحديث الملف: ${_profile.profileError.value}', style: const TextStyle(color: Colors.red)),
                if (_profile.profileLoaded.value && _profile.profileError.value.isEmpty) ...[
                  Text('$completed من ${items.length} عناصر مقدمة'),
                  const SizedBox(height: 8), LinearProgressIndicator(value: completed / items.length),
                  const SizedBox(height: 8),
                  const Text('لكل بند نقطة. نحتسب أحدث نسخة سارية غير مرفوضة، واستمارة وتأمين المركبة نفسها. اكتمال التقديم لا يعني اعتماد الحساب.',
                    style: TextStyle(fontSize: 12, color: Color(0xFF64748B))),
                  for (final item in items) ListTile(
                    dense: true, contentPadding: EdgeInsets.zero,
                    leading: Icon(item.$2 ? Icons.check_circle_outline : Icons.info_outline,
                        color: item.$2 ? const Color(0xFF0F766E) : const Color(0xFFB45309)),
                    title: Text(item.$1),
                    trailing: ConstrainedBox(
                      constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * .32),
                      child: Text(item.$3, maxLines: 2, overflow: TextOverflow.ellipsis),
                    ),
                  ),
                ],
                if (rejected.isNotEmpty) ...[
                  const Divider(),
                  const Text('وثائق تحتاج إعادة تقديم', style: TextStyle(fontWeight: FontWeight.bold)),
                  for (final doc in rejected)
                    Text('وثيقة #${doc.documentId}${doc.plateNumber == null ? '' : ' • ${doc.plateNumber}'}: ${doc.rejectionReason ?? 'راجع قرار الإدارة'}',
                        style: const TextStyle(color: Color(0xFFDC2626))),
                  TextButton(onPressed: () => _open(const DriverDocumentsScreen()), child: const Text('إعادة تقديم الوثائق')),
                ],
              ]),
            )),
            const SizedBox(height: 14),
            OutlinedButton.icon(onPressed: () => _open(const DriverProfileScreen()),
                icon: const Icon(Icons.person_outline), label: const Text('استكمال البيانات الشخصية')),
            const SizedBox(height: 8),
            OutlinedButton.icon(onPressed: () => _open(const VehiclesScreen()),
                icon: const Icon(Icons.directions_car_outlined), label: const Text('إدارة المركبات')),
            const SizedBox(height: 8),
            FilledButton.icon(onPressed: () => _open(const DriverDocumentsScreen()),
                icon: const Icon(Icons.upload_file), label: const Text('رفع الوثائق')),
            const SizedBox(height: 8),
            OutlinedButton.icon(onPressed: _auth.isRefreshingStatus.value ? null : _refresh,
                icon: const Icon(Icons.refresh), label: const Text('تحديث الحالة')),
            TextButton.icon(onPressed: _auth.isLoading.value ? null : _auth.logout,
                icon: const Icon(Icons.logout), label: const Text('تسجيل الخروج')),
          ])),
      ));
    })),
  );
}
