import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../core/constants/api_endpoints.dart';
import '../../../core/network/dio_client.dart';
import '../../../models/driver_extra_models.dart';

/// شاشة الدعم الفني وإرسال البلاغات والشكاوى المرتبطة بالرحلات
class SupportComplaintsScreen extends StatefulWidget {
  const SupportComplaintsScreen({super.key});

  @override
  State<SupportComplaintsScreen> createState() =>
      _SupportComplaintsScreenState();
}

class _SupportComplaintsScreenState extends State<SupportComplaintsScreen> {
  final DioClient _dioClient = DioClient();
  List<ComplaintModel> _complaints = [];
  bool _loading = true;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    _fetchComplaints();
  }

  Future<void> _fetchComplaints() async {
    setState(() => _loading = true);
    try {
      final res = await _dioClient.get(ApiEndpoints.complaints);
      final body = res.data as Map<String, dynamic>;
      final raw = body['data'] as List<dynamic>? ?? const [];
      setState(() {
        _complaints = raw
            .whereType<Map<String, dynamic>>()
            .map(ComplaintModel.fromJson)
            .toList();
      });
    } catch (_) {
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<bool> _submitComplaint({
    int? rideId,
    required String subject,
    required String description,
  }) async {
    setState(() => _submitting = true);
    try {
      final payload = <String, dynamic>{
        'subject': subject.trim(),
        'description': description.trim(),
      };
      if (rideId != null) payload['ride_id'] = rideId;

      final res = await _dioClient.post(ApiEndpoints.complaints, data: payload);
      final body = res.data as Map<String, dynamic>;
      final created = ComplaintModel.fromJson(
        body['data'] as Map<String, dynamic>,
      );
      setState(() => _complaints.insert(0, created));

      Get.snackbar(
        'تم الإرسال',
        'تم إرسال البلاغ لفريق الدعم الفني بنجاح',
        snackPosition: SnackPosition.TOP,
        backgroundColor: const Color(0xFF0F766E),
        colorText: Colors.white,
        margin: const EdgeInsets.all(16),
      );
      return true;
    } catch (error) {
      Get.snackbar(
        'تنبيه',
        DioClient.extractErrorMessage(error),
        snackPosition: SnackPosition.TOP,
        backgroundColor: const Color(0xFFDC2626),
        colorText: Colors.white,
        margin: const EdgeInsets.all(16),
      );
      return false;
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  void _openNewComplaintSheet() {
    final formKey = GlobalKey<FormState>();
    final rideIdCtrl = TextEditingController();
    final subjectCtrl = TextEditingController();
    final descCtrl = TextEditingController();

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) {
        final inset = MediaQuery.of(ctx).viewInsets.bottom;
        return Padding(
          padding: EdgeInsets.fromLTRB(20, 16, 20, inset + 20),
          child: SingleChildScrollView(
            child: Form(
              key: formKey,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text(
                    'إرسال بلاغ أو شكوى جديدة',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 14),
                  TextFormField(
                    controller: rideIdCtrl,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                      labelText: 'رقم الرحلة المرتبطة (اختياري)',
                      hintText: 'مثال: 5',
                      prefixIcon: Icon(Icons.route_outlined),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: subjectCtrl,
                    decoration: const InputDecoration(
                      labelText: 'موضوع الشكوى / البلاغ',
                      hintText: 'مثال: مشكلة في الدفع أو سلوك راكب',
                      prefixIcon: Icon(Icons.subject_rounded),
                    ),
                    validator: (v) => (v == null || v.trim().length < 3)
                        ? 'يرجى كتابة موضوع واضح (3 أحرف فأكثر)'
                        : null,
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: descCtrl,
                    maxLines: 3,
                    decoration: const InputDecoration(
                      labelText: 'التفاصيل',
                      hintText: 'اشرح المشكلة بالتفصيل ليتمكن فريق الدعم من مساعدتك',
                    ),
                    validator: (v) => (v == null || v.trim().length < 5)
                        ? 'يرجى كتابة تفاصيل البلاغ'
                        : null,
                  ),
                  const SizedBox(height: 18),
                  FilledButton(
                    onPressed: _submitting
                        ? null
                        : () async {
                            if (!(formKey.currentState?.validate() ?? false)) {
                              return;
                            }
                            final rId = int.tryParse(rideIdCtrl.text.trim());
                            final ok = await _submitComplaint(
                              rideId: rId,
                              subject: subjectCtrl.text,
                              description: descCtrl.text,
                            );
                            if (ok && ctx.mounted) Navigator.of(ctx).pop();
                          },
                    style: FilledButton.styleFrom(
                      minimumSize: const Size.fromHeight(48),
                    ),
                    child: const Text('إرسال للدعم الفني'),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text('الدعم الفني والشكاوى'),
        centerTitle: true,
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        actions: [
          IconButton(
            onPressed: _fetchComplaints,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _openNewComplaintSheet,
        backgroundColor: const Color(0xFF0F766E),
        foregroundColor: Colors.white,
        icon: const Icon(Icons.support_agent_rounded),
        label: const Text('بلاغ جديد',
            style: TextStyle(fontWeight: FontWeight.bold)),
      ),
      body: _loading && _complaints.isEmpty
          ? const Center(child: CircularProgressIndicator())
          : _complaints.isEmpty
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(Icons.support_agent_outlined,
                            size: 56, color: Color(0xFF94A3B8)),
                        const SizedBox(height: 10),
                        const Text(
                          'لا توجد بلاغات أو شكاوى سابقة',
                          style: TextStyle(
                              fontWeight: FontWeight.bold, fontSize: 16),
                        ),
                        const SizedBox(height: 6),
                        const Text(
                          'فريق دعم مساري جاهز لمساعدتك في أي وقت. اضغط على «بلاغ جديد» لإرسال استفسارك.',
                          textAlign: TextAlign.center,
                          style: TextStyle(color: Color(0xFF64748B)),
                        ),
                        const SizedBox(height: 16),
                        FilledButton.icon(
                          onPressed: _openNewComplaintSheet,
                          icon: const Icon(Icons.add_rounded),
                          label: const Text('إرسال بلاغ جديد'),
                        ),
                      ],
                    ),
                  ),
                )
              : RefreshIndicator(
                  onRefresh: _fetchComplaints,
                  child: ListView.separated(
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 92),
                    itemCount: _complaints.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 12),
                    itemBuilder: (_, i) {
                      final c = _complaints[i];
                      final (bg, fg, label) = switch (c.status) {
                        'resolved' => (
                            const Color(0xFFD1FAE5),
                            const Color(0xFF047857),
                            'تم الحل'
                          ),
                        'rejected' => (
                            const Color(0xFFFEE2E2),
                            const Color(0xFFDC2626),
                            'مرفوض'
                          ),
                        'under_review' => (
                            const Color(0xFFDBEAFE),
                            const Color(0xFF1D4ED8),
                            'قيد المراجعة'
                          ),
                        _ => (
                            const Color(0xFFFEF3C7),
                            const Color(0xFFB45309),
                            'مفتوح'
                          ),
                      };
                      return Container(
                        padding: const EdgeInsets.all(15),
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
                                Expanded(
                                  child: Text(
                                    c.subject,
                                    style: const TextStyle(
                                        fontWeight: FontWeight.bold,
                                        fontSize: 15),
                                  ),
                                ),
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 10, vertical: 4),
                                  decoration: BoxDecoration(
                                    color: bg,
                                    borderRadius: BorderRadius.circular(999),
                                  ),
                                  child: Text(
                                    label,
                                    style: TextStyle(
                                        fontSize: 11.5,
                                        fontWeight: FontWeight.bold,
                                        color: fg),
                                  ),
                                ),
                              ],
                            ),
                            if (c.rideId != null) ...[
                              const SizedBox(height: 4),
                              Text(
                                'مرتبطة بالرحلة #${c.rideId}',
                                style: const TextStyle(
                                    fontSize: 12,
                                    color: Color(0xFF0F766E),
                                    fontWeight: FontWeight.w600),
                              ),
                            ],
                            const SizedBox(height: 6),
                            Text(
                              c.description,
                              style: const TextStyle(
                                  fontSize: 13.5, color: Color(0xFF334155)),
                            ),
                            if (c.adminResponse != null &&
                                c.adminResponse!.isNotEmpty) ...[
                              const SizedBox(height: 10),
                              Container(
                                width: double.infinity,
                                padding: const EdgeInsets.all(10),
                                decoration: BoxDecoration(
                                  color: const Color(0xFFF0FDFA),
                                  borderRadius: BorderRadius.circular(10),
                                ),
                                child: Text(
                                  'رد الإدارة: ${c.adminResponse}',
                                  style: const TextStyle(
                                    fontSize: 12.5,
                                    color: Color(0xFF0F766E),
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                            ],
                          ],
                        ),
                      );
                    },
                  ),
                ),
    );
  }
}
