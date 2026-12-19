import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:get/get.dart';

import '../../../core/constants/api_endpoints.dart';
import '../../../core/constants/db_enums.dart';
import '../../../core/network/dio_client.dart';
import '../../../models/passenger_extra_models.dart';
import 'lost_items_screen.dart';

/// شاشة الشكاوى والدعم الفني وأرقام الطوارئ للعميل (FR-P12)
class SupportComplaintsScreen extends StatefulWidget {
  final int? initialRideId;
  final bool openNewOnStart;

  const SupportComplaintsScreen({
    super.key,
    this.initialRideId,
    this.openNewOnStart = false,
  });

  @override
  State<SupportComplaintsScreen> createState() =>
      _SupportComplaintsScreenState();
}

class _SupportComplaintsScreenState extends State<SupportComplaintsScreen> {
  final DioClient _dio = DioClient();
  bool _isLoading = true;
  String? _error;
  List<ComplaintModel> _complaints = [];
  List<EmergencyContactModel> _emergencyContacts = [];

  @override
  void initState() {
    super.initState();
    _loadComplaints().then((_) {
      if (mounted && widget.openNewOnStart) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) {
            _openNewComplaintSheet(initialRideId: widget.initialRideId);
          }
        });
      }
    });
  }

  Future<void> _loadComplaints() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final results = await Future.wait([
        _dio.get(ApiEndpoints.complaints),
        _dio.get(ApiEndpoints.emergencyContacts),
      ]);
      final body = results[0].data as Map<String, dynamic>;
      final rawData = body['data'];
      final List<dynamic> list;
      if (rawData is List) {
        list = rawData;
      } else if (rawData is Map<String, dynamic> && rawData['items'] is List) {
        list = rawData['items'] as List<dynamic>;
      } else {
        list = const [];
      }

      final emBody = results[1].data as Map<String, dynamic>;
      final emList = emBody['data'] as List<dynamic>? ?? const [];

      if (!mounted) return;
      setState(() {
        _complaints = list
            .whereType<Map<String, dynamic>>()
            .map(ComplaintModel.fromJson)
            .toList();
        _emergencyContacts = emList
            .whereType<Map<String, dynamic>>()
            .map(EmergencyContactModel.fromJson)
            .toList();
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = DioClient.extractErrorMessage(e));
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _openNewComplaintSheet({int? initialRideId}) async {
    final subjectCtrl = TextEditingController();
    final descCtrl = TextEditingController();
    final rideIdCtrl = TextEditingController(
      text: initialRideId != null ? '$initialRideId' : '',
    );
    final formKey = GlobalKey<FormState>();
    bool submitting = false;

    final created = await showModalBottomSheet<bool>(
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
                top: 16,
                bottom: MediaQuery.of(ctx).viewInsets.bottom + 20,
              ),
              child: Form(
                key: formKey,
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
                      'تقديم شكوى أو بلاغ دعم',
                      style: TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF0F172A),
                      ),
                    ),
                    const SizedBox(height: 14),
                    TextFormField(
                      controller: subjectCtrl,
                      decoration: InputDecoration(
                        labelText: 'عنوان الشكوى',
                        hintText: 'مثال: تأخر السائق أو اختلاف الأجرة',
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                      validator: (v) => (v == null || v.trim().length < 3)
                          ? 'يرجى إدخال عنوان واضح للشكوى'
                          : null,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: rideIdCtrl,
                      keyboardType: TextInputType.number,
                      decoration: InputDecoration(
                        labelText: 'رقم الرحلة (اختياري)',
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: descCtrl,
                      maxLines: 3,
                      decoration: InputDecoration(
                        labelText: 'تفاصيل الشكوى',
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                      validator: (v) => (v == null || v.trim().length < 8)
                          ? 'يرجى كتابة تفاصيل الشكوى'
                          : null,
                    ),
                    const SizedBox(height: 16),
                    SizedBox(
                      height: 48,
                      child: FilledButton(
                        onPressed: submitting
                            ? null
                            : () async {
                                if (!(formKey.currentState?.validate() ??
                                    false)) {
                                  return;
                                }
                                setModalState(() => submitting = true);
                                try {
                                  final parsedRideId =
                                      int.tryParse(rideIdCtrl.text.trim());
                                  await _dio.post(
                                    ApiEndpoints.complaints,
                                    data: {
                                      'subject': subjectCtrl.text.trim(),
                                      'description': descCtrl.text.trim(),
                                      'ride_id': ?parsedRideId,
                                    },
                                  );
                                  if (ctx.mounted) Navigator.of(ctx).pop(true);
                                } catch (e) {
                                  setModalState(() => submitting = false);
                                  Get.snackbar(
                                    'تنبيه',
                                    DioClient.extractErrorMessage(e),
                                    snackPosition: SnackPosition.TOP,
                                    backgroundColor: const Color(0xFFDC2626),
                                    colorText: Colors.white,
                                    margin: const EdgeInsets.all(14),
                                  );
                                }
                              },
                        child: submitting
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : const Text(
                                'إرسال الشكوى',
                                style: TextStyle(fontWeight: FontWeight.bold),
                              ),
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );

    Future<void>.delayed(const Duration(milliseconds: 400), () {
      subjectCtrl.dispose();
      descCtrl.dispose();
      rideIdCtrl.dispose();
    });

    if (created == true) {
      Get.snackbar(
        'تم الإرسال',
        'تم استلام شكواك وسيتم متابعتها من فريق الدعم',
        snackPosition: SnackPosition.TOP,
        backgroundColor: const Color(0xFF0F766E),
        colorText: Colors.white,
        margin: const EdgeInsets.all(14),
      );
      _loadComplaints();
    }
  }

  String _statusLabel(String status) {
    switch (status) {
      case ComplaintStatusEnum.resolved:
        return 'تمت المعالجة';
      case ComplaintStatusEnum.rejected:
        return 'مرفوضة';
      case ComplaintStatusEnum.underReview:
        return 'قيد المراجعة';
      default:
        return 'مفتوحة';
    }
  }

  Color _statusColor(String status) {
    switch (status) {
      case ComplaintStatusEnum.resolved:
        return const Color(0xFF0F766E);
      case ComplaintStatusEnum.rejected:
        return const Color(0xFFDC2626);
      case ComplaintStatusEnum.underReview:
        return const Color(0xFFD97706);
      default:
        return const Color(0xFF2563EB);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        backgroundColor: Colors.white,
        foregroundColor: const Color(0xFF0F172A),
        elevation: 0.5,
        centerTitle: true,
        title: const Text(
          'الشكاوى والدعم الفني',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _openNewComplaintSheet(),
        backgroundColor: const Color(0xFF0F766E),
        foregroundColor: Colors.white,
        icon: const Icon(Icons.add_comment_rounded),
        label: const Text(
          'شكوى جديدة',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
      ),
      body: RefreshIndicator(
        onRefresh: _loadComplaints,
        child: _isLoading
            ? const Center(
                child: CircularProgressIndicator(color: Color(0xFF0F766E)),
              )
            : _error != null
                ? ListView(
                    padding: const EdgeInsets.all(24),
                    children: [
                      const SizedBox(height: 80),
                      Text(
                        _error!,
                        textAlign: TextAlign.center,
                        style: const TextStyle(color: Color(0xFFDC2626)),
                      ),
                      const SizedBox(height: 14),
                      Center(
                        child: FilledButton(
                          onPressed: _loadComplaints,
                          child: const Text('إعادة المحاولة'),
                        ),
                      ),
                    ],
                  )
                : ListView(
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 90),
                    children: [
                      // بطاقة الوصول السريع لإدارة المفقودات
                      Material(
                        color: const Color(0xFFFFFBEB),
                        borderRadius: BorderRadius.circular(16),
                        child: InkWell(
                          onTap: () => Get.to(() => const LostItemsScreen()),
                          borderRadius: BorderRadius.circular(16),
                          child: Container(
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              borderRadius: BorderRadius.circular(16),
                              border:
                                  Border.all(color: const Color(0xFFFDE68A)),
                            ),
                            child: const Row(
                              children: [
                                CircleAvatar(
                                  backgroundColor: Color(0xFFFEF3C7),
                                  child: Icon(
                                    Icons.work_outline_rounded,
                                    color: Color(0xFFD97706),
                                  ),
                                ),
                                SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        'هل نسيت غرضاً داخل المركبة؟',
                                        style: TextStyle(
                                          fontWeight: FontWeight.bold,
                                          color: Color(0xFF92400E),
                                        ),
                                      ),
                                      Text(
                                        'افتح قسم إدارة المفقودات لتقديم بلاغ ومتابعة استرجاعه',
                                        style: TextStyle(
                                          fontSize: 12,
                                          color: Color(0xFFB45309),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                Icon(
                                  Icons.arrow_forward_ios_rounded,
                                  size: 16,
                                  color: Color(0xFFB45309),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),

                      // أرقام الطوارئ في محافظة إب (تظهر دائماً حتى لو لم توجد شكاوى)
                      if (_emergencyContacts.isNotEmpty) ...[
                        Container(
                          padding: const EdgeInsets.all(14),
                          margin: const EdgeInsets.only(bottom: 14),
                          decoration: BoxDecoration(
                            color: const Color(0xFFFEF2F2),
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(color: const Color(0xFFFECACA)),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Row(
                                children: [
                                  Icon(
                                    Icons.emergency_rounded,
                                    size: 18,
                                    color: Color(0xFFDC2626),
                                  ),
                                  SizedBox(width: 6),
                                  Text(
                                    'أرقام الطوارئ — محافظة إب (اضغط للنسخ)',
                                    style: TextStyle(
                                      fontWeight: FontWeight.bold,
                                      color: Color(0xFF991B1B),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              Wrap(
                                spacing: 8,
                                runSpacing: 6,
                                children: _emergencyContacts
                                    .map(
                                      (c) => ActionChip(
                                        backgroundColor: Colors.white,
                                        side: const BorderSide(
                                          color: Color(0xFFFCA5A5),
                                        ),
                                        avatar: const Icon(
                                          Icons.phone_rounded,
                                          size: 15,
                                          color: Color(0xFFDC2626),
                                        ),
                                        label: Text(
                                          '${c.serviceName}: ${c.phoneNumber}',
                                          style: const TextStyle(
                                            fontSize: 12,
                                            fontWeight: FontWeight.w600,
                                          ),
                                        ),
                                        onPressed: () {
                                          Clipboard.setData(
                                            ClipboardData(text: c.phoneNumber),
                                          );
                                          Get.snackbar(
                                            'تم نسخ الرقم',
                                            '${c.serviceName}: ${c.phoneNumber}',
                                            snackPosition: SnackPosition.TOP,
                                            backgroundColor:
                                                const Color(0xFF0F766E),
                                            colorText: Colors.white,
                                            margin: const EdgeInsets.all(14),
                                          );
                                        },
                                      ),
                                    )
                                    .toList(),
                              ),
                            ],
                          ),
                        ),
                      ],

                      if (_complaints.isEmpty)
                        Container(
                          padding: const EdgeInsets.all(24),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(18),
                            border: Border.all(color: const Color(0xFFE2E8F0)),
                          ),
                          child: const Column(
                            children: [
                              Icon(
                                Icons.support_agent_rounded,
                                size: 54,
                                color: Color(0xFF94A3B8),
                              ),
                              SizedBox(height: 10),
                              Text(
                                'لا توجد شكاوى مسجلة حتى الآن',
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontSize: 15.5,
                                  fontWeight: FontWeight.bold,
                                  color: Color(0xFF334155),
                                ),
                              ),
                              SizedBox(height: 6),
                              Text(
                                'اضغط على «شكوى جديدة» بالأسفل للتواصل مع فريق دعم مساري',
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontSize: 13,
                                  color: Color(0xFF64748B),
                                ),
                              ),
                            ],
                          ),
                        )
                      else
                        ..._complaints.map((item) {
                          final color = _statusColor(item.status);
                          final adminResponse =
                              (item.adminResponse ?? '').trim();

                          return Container(
                            margin: const EdgeInsets.only(bottom: 10),
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(14),
                              border:
                                  Border.all(color: const Color(0xFFE2E8F0)),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        item.subject,
                                        style: const TextStyle(
                                          fontWeight: FontWeight.bold,
                                          fontSize: 14,
                                          color: Color(0xFF0F172A),
                                        ),
                                      ),
                                    ),
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 10,
                                        vertical: 4,
                                      ),
                                      decoration: BoxDecoration(
                                        color: color.withValues(alpha: 0.12),
                                        borderRadius: BorderRadius.circular(20),
                                      ),
                                      child: Text(
                                        _statusLabel(item.status),
                                        style: TextStyle(
                                          color: color,
                                          fontSize: 11,
                                          fontWeight: FontWeight.bold,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                if (item.rideId != null) ...[
                                  const SizedBox(height: 4),
                                  Text(
                                    'مرتبطة بالرحلة #${item.rideId}',
                                    style: const TextStyle(
                                      fontSize: 11.5,
                                      color: Color(0xFF0F766E),
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                ],
                                const SizedBox(height: 6),
                                Text(
                                  item.description,
                                  style: const TextStyle(
                                    fontSize: 13,
                                    color: Color(0xFF475569),
                                    height: 1.4,
                                  ),
                                ),
                                if (adminResponse.isNotEmpty) ...[
                                  const SizedBox(height: 10),
                                  Container(
                                    width: double.infinity,
                                    padding: const EdgeInsets.all(10),
                                    decoration: BoxDecoration(
                                      color: const Color(0xFFF0FDFA),
                                      borderRadius: BorderRadius.circular(10),
                                      border: Border.all(
                                        color: const Color(0xFF99F6E4),
                                      ),
                                    ),
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        const Text(
                                          'رد فريق الدعم:',
                                          style: TextStyle(
                                            fontSize: 12,
                                            fontWeight: FontWeight.bold,
                                            color: Color(0xFF0F766E),
                                          ),
                                        ),
                                        const SizedBox(height: 4),
                                        Text(
                                          adminResponse,
                                          style: const TextStyle(
                                            fontSize: 12.5,
                                            color: Color(0xFF134E4A),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          );
                        }),
                    ],
                  ),
      ),
    );
  }
}
