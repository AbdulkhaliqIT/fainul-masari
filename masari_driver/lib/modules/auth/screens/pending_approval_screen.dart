import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../auth_controller.dart';

class PendingApprovalScreen extends StatelessWidget {
  const PendingApprovalScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final authController = Get.find<AuthController>();

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text('حالة اعتماد الحساب'),
        centerTitle: true,
        backgroundColor: Colors.transparent,
        elevation: 0,
        automaticallyImplyLeading: false,
      ),
      body: SafeArea(
        child: Obx(() {
          final user = authController.currentUser.value;
          final profile = user?.driverProfile;
          final status = user?.approvalStatus ?? 'pending';
          final visual = _statusVisual(status);

          return Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 440),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Container(
                      padding: const EdgeInsets.all(24),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(24),
                        border: Border.all(color: const Color(0xFFE2E8F0)),
                        boxShadow: [
                          BoxShadow(
                            color: Colors.black.withValues(alpha: 0.04),
                            blurRadius: 16,
                            offset: const Offset(0, 6),
                          ),
                        ],
                      ),
                      child: Column(
                        children: [
                          Container(
                            width: 88,
                            height: 88,
                            decoration: BoxDecoration(
                              color: visual.bgColor,
                              shape: BoxShape.circle,
                            ),
                            child: Icon(
                              visual.icon,
                              size: 46,
                              color: visual.accentColor,
                            ),
                          ),
                          const SizedBox(height: 18),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 14,
                              vertical: 6,
                            ),
                            decoration: BoxDecoration(
                              color: visual.bgColor,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Text(
                              visual.badgeText,
                              style: TextStyle(
                                color: visual.accentColor,
                                fontWeight: FontWeight.bold,
                                fontSize: 13,
                              ),
                            ),
                          ),
                          const SizedBox(height: 14),
                          Text(
                            visual.title,
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              fontSize: 21,
                              fontWeight: FontWeight.bold,
                              color: Color(0xFF0F172A),
                            ),
                          ),
                          const SizedBox(height: 8),
                          Text(
                            visual.subtitle,
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              fontSize: 14,
                              height: 1.5,
                              color: Color(0xFF64748B),
                            ),
                          ),
                          const SizedBox(height: 22),
                          const Divider(),
                          const SizedBox(height: 14),
                          _InfoRow(
                            icon: Icons.person_outline_rounded,
                            label: 'اسم السائق',
                            value: user?.fullName ?? '-',
                          ),
                          const SizedBox(height: 10),
                          _InfoRow(
                            icon: Icons.credit_card_outlined,
                            label: 'رقم رخصة القيادة',
                            value: profile?.licenseNumber.isNotEmpty == true
                                ? profile!.licenseNumber
                                : '-',
                          ),
                          const SizedBox(height: 10),
                          _InfoRow(
                            icon: Icons.calendar_today_outlined,
                            label: 'تاريخ انتهاء الرخصة',
                            value: profile?.licenseExpiry.isNotEmpty == true
                                ? profile!.licenseExpiry
                                : '-',
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 22),

                    // زر تحديث الحالة (GET /api/v1/auth/me)
                    FilledButton.icon(
                      onPressed: authController.isRefreshingStatus.value
                          ? null
                          : () => authController.refreshDriverStatus(),
                      style: FilledButton.styleFrom(
                        minimumSize: const Size.fromHeight(52),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                      icon: authController.isRefreshingStatus.value
                          ? const SizedBox(
                              width: 20,
                              height: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2.2,
                                color: Colors.white,
                              ),
                            )
                          : const Icon(Icons.refresh_rounded),
                      label: const Text(
                        'تحديث الحالة',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),

                    // زر تسجيل الخروج
                    OutlinedButton.icon(
                      onPressed: authController.isLoading.value
                          ? null
                          : () => authController.logout(),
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
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          );
        }),
      ),
    );
  }

  _ApprovalVisual _statusVisual(String status) {
    switch (status) {
      case 'rejected':
        return const _ApprovalVisual(
          badgeText: 'مرفوض (Rejected)',
          title: 'تم رفض طلب الاعتماد',
          subtitle:
              'نأسف، لم يتم اعتماد حساب السائق الخاص بك. يرجى التواصل مع إدارة مساري لمعرفة السبب واستكمال المتطلبات.',
          icon: Icons.cancel_outlined,
          accentColor: Color(0xFFDC2626),
          bgColor: Color(0xFFFEE2E2),
        );
      case 'suspended':
        return const _ApprovalVisual(
          badgeText: 'معلّق (Suspended)',
          title: 'تم تعليق حساب السائق مؤقتاً',
          subtitle:
              'حسابك معلّق حالياً من قِبل الإدارة ولا يمكنك استقبال الرحلات. يرجى التواصل مع الدعم الفني لمراجعة حالة حسابك.',
          icon: Icons.pause_circle_outline_rounded,
          accentColor: Color(0xFFB45309),
          bgColor: Color(0xFFFEF3C7),
        );
      case 'pending':
      default:
        return const _ApprovalVisual(
          badgeText: 'قيد المراجعة (Pending)',
          title: 'حسابك بانتظار اعتماد الإدارة',
          subtitle:
              'تم استلام بياناتك بنجاح ويقوم فريق مساري حالياً بمراجعة رخصة القيادة واعتماد الحساب. يمكنك الضغط على "تحديث الحالة" للتحقق في أي وقت.',
          icon: Icons.hourglass_top_rounded,
          accentColor: Color(0xFFD97706),
          bgColor: Color(0xFFFEF3C7),
        );
    }
  }
}

class _ApprovalVisual {
  final String badgeText;
  final String title;
  final String subtitle;
  final IconData icon;
  final Color accentColor;
  final Color bgColor;

  const _ApprovalVisual({
    required this.badgeText,
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.accentColor,
    required this.bgColor,
  });
}

class _InfoRow extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;

  const _InfoRow({
    required this.icon,
    required this.label,
    required this.value,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, size: 20, color: const Color(0xFF64748B)),
        const SizedBox(width: 10),
        Text(
          label,
          style: const TextStyle(
            fontSize: 13,
            color: Color(0xFF64748B),
          ),
        ),
        const Spacer(),
        Flexible(
          child: Text(
            value,
            textAlign: TextAlign.left,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.bold,
              color: Color(0xFF0F172A),
            ),
          ),
        ),
      ],
    );
  }
}
