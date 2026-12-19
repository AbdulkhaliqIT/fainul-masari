import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../core/constants/api_endpoints.dart';
import '../../../core/constants/db_enums.dart';
import '../../../core/network/dio_client.dart';
import '../../../models/passenger_ride_models.dart';
import '../../auth/passenger_auth_controller.dart';

/// شاشة إدارة وبلاغات المفقودات للعميل (FR-P13)
class LostItemsScreen extends StatefulWidget {
  final int? initialRideId;
  final bool openReportOnStart;

  const LostItemsScreen({
    super.key,
    this.initialRideId,
    this.openReportOnStart = false,
  });

  @override
  State<LostItemsScreen> createState() => _LostItemsScreenState();
}

class _LostItemsScreenState extends State<LostItemsScreen> {
  final DioClient _dio = DioClient();
  bool _isLoading = true;
  String? _error;
  List<LostItemModel> _items = [];
  List<PassengerActiveRideModel> _recentRides = [];

  @override
  void initState() {
    super.initState();
    _loadData().then((_) {
      if (mounted && widget.openReportOnStart) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) _openReportSheet(preselectedRideId: widget.initialRideId);
        });
      }
    });
  }

  Future<void> _loadData() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final results = await Future.wait([
        _dio.get(ApiEndpoints.lostItems),
        _dio.get(ApiEndpoints.rideHistory),
      ]);

      final lostBody = results[0].data as Map<String, dynamic>;
      final rawLost = lostBody['data'] as List<dynamic>? ?? const [];

      final ridesBody = results[1].data as Map<String, dynamic>;
      final rawRides = ridesBody['data'] as List<dynamic>? ?? const [];

      if (!mounted) return;
      setState(() {
        _items = rawLost
            .whereType<Map<String, dynamic>>()
            .map(LostItemModel.fromJson)
            .toList();
        _recentRides = rawRides
            .whereType<Map<String, dynamic>>()
            .map(PassengerActiveRideModel.fromJson)
            .toList();
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = DioClient.extractErrorMessage(e));
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _openReportSheet({int? preselectedRideId}) async {
    final authCtrl = Get.isRegistered<PassengerAuthController>()
        ? Get.find<PassengerAuthController>()
        : null;
    final defaultPhone = authCtrl?.currentUser.value?.phone ?? '';

    int? selectedRideId = preselectedRideId ??
        (_recentRides.isNotEmpty ? _recentRides.first.rideId : null);
    final manualRideCtrl = TextEditingController(
      text: selectedRideId?.toString() ?? '',
    );
    final descCtrl = TextEditingController();
    final phoneCtrl = TextEditingController(text: defaultPhone);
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
                top: 14,
                bottom: MediaQuery.of(ctx).viewInsets.bottom + 20,
              ),
              child: SingleChildScrollView(
                child: Form(
                  key: formKey,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Center(
                        child: Container(
                          width: 42,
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
                            backgroundColor: Color(0xFFFEF3C7),
                            child: Icon(
                              Icons.work_outline_rounded,
                              color: Color(0xFFD97706),
                            ),
                          ),
                          SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'الإبلاغ عن غرض مفقود',
                                  style: TextStyle(
                                    fontSize: 17,
                                    fontWeight: FontWeight.bold,
                                    color: Color(0xFF0F172A),
                                  ),
                                ),
                                Text(
                                  'سيتم ربط البلاغ برحلتك والتواصل مع السائق فوراً',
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
                      const SizedBox(height: 16),
                      if (_recentRides.isNotEmpty) ...[
                        DropdownButtonFormField<int>(
                          initialValue: _recentRides.any(
                                  (r) => r.rideId == selectedRideId)
                              ? selectedRideId
                              : _recentRides.first.rideId,
                          isExpanded: true,
                          decoration: InputDecoration(
                            labelText: 'اختر الرحلة التي فقدت فيها الغرض',
                            prefixIcon:
                                const Icon(Icons.directions_car_outlined),
                            border: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(14),
                            ),
                          ),
                          items: _recentRides.take(15).map((r) {
                            return DropdownMenuItem<int>(
                              value: r.rideId,
                              child: Text(
                                'رحلة #${r.rideId} • ${r.driverName} (${r.dropoffAddress})',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(fontSize: 13),
                              ),
                            );
                          }).toList(),
                          onChanged: (val) {
                            setModalState(() {
                              selectedRideId = val;
                              manualRideCtrl.text = val?.toString() ?? '';
                            });
                          },
                        ),
                      ] else ...[
                        TextFormField(
                          controller: manualRideCtrl,
                          keyboardType: TextInputType.number,
                          decoration: InputDecoration(
                            labelText: 'رقم الرحلة',
                            prefixIcon: const Icon(Icons.tag_rounded),
                            border: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(14),
                            ),
                          ),
                          validator: (v) {
                            final id = int.tryParse((v ?? '').trim());
                            if (id == null || id <= 0) {
                              return 'يرجى إدخال رقم رحلة صحيح';
                            }
                            return null;
                          },
                        ),
                      ],
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: descCtrl,
                        maxLines: 3,
                        decoration: InputDecoration(
                          labelText: 'وصف الغرض المفقود',
                          hintText:
                              'مثال: حقيبة سوداء صغيرة تحتوي على مفاتيح أو هاتف سامسونج...',
                          prefixIcon: const Icon(Icons.description_outlined),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                          ),
                        ),
                        validator: (v) => (v == null || v.trim().length < 4)
                            ? 'يرجى كتابة وصف واضح للغرض المفقود'
                            : null,
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: phoneCtrl,
                        keyboardType: TextInputType.phone,
                        decoration: InputDecoration(
                          labelText: 'رقم الهاتف للتواصل معك',
                          prefixIcon: const Icon(Icons.phone_outlined),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                          ),
                        ),
                        validator: (v) => (v == null || v.trim().length < 7)
                            ? 'يرجى إدخال رقم هاتف صحيح للتواصل'
                            : null,
                      ),
                      const SizedBox(height: 18),
                      SizedBox(
                        height: 50,
                        child: FilledButton.icon(
                          onPressed: submitting
                              ? null
                              : () async {
                                  if (!(formKey.currentState?.validate() ??
                                      false)) {
                                    return;
                                  }
                                  final rideId = selectedRideId ??
                                      int.tryParse(manualRideCtrl.text.trim());
                                  if (rideId == null || rideId <= 0) {
                                    Get.snackbar(
                                      'تنبيه',
                                      'يرجى اختيار الرحلة المرتبطة بالمفقود',
                                      snackPosition: SnackPosition.TOP,
                                      backgroundColor: const Color(0xFFD97706),
                                      colorText: Colors.white,
                                      margin: const EdgeInsets.all(14),
                                    );
                                    return;
                                  }
                                  setModalState(() => submitting = true);
                                  try {
                                    await _dio.post(
                                      ApiEndpoints.lostItems,
                                      data: {
                                        'ride_id': rideId,
                                        'item_description':
                                            descCtrl.text.trim(),
                                        'contact_phone': phoneCtrl.text.trim(),
                                      },
                                    );
                                    if (ctx.mounted) {
                                      Navigator.of(ctx).pop(true);
                                    }
                                  } catch (e) {
                                    setModalState(() => submitting = false);
                                    Get.snackbar(
                                      'تعذر إرسال البلاغ',
                                      DioClient.extractErrorMessage(e),
                                      snackPosition: SnackPosition.TOP,
                                      backgroundColor: const Color(0xFFDC2626),
                                      colorText: Colors.white,
                                      margin: const EdgeInsets.all(14),
                                    );
                                  }
                                },
                          icon: submitting
                              ? const SizedBox(
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: Colors.white,
                                  ),
                                )
                              : const Icon(Icons.send_rounded),
                          label: const Text(
                            'إرسال بلاغ المفقود',
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              fontSize: 15,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            );
          },
        );
      },
    );

    Future<void>.delayed(const Duration(milliseconds: 400), () {
      manualRideCtrl.dispose();
      descCtrl.dispose();
      phoneCtrl.dispose();
    });

    if (created == true) {
      Get.snackbar(
        'تم تسجيل البلاغ',
        'تم ربط بلاغ المفقود برحلتك وسيتابع فريق مساري استرجاعه',
        snackPosition: SnackPosition.TOP,
        backgroundColor: const Color(0xFF0F766E),
        colorText: Colors.white,
        margin: const EdgeInsets.all(14),
      );
      _loadData();
    }
  }

  String _statusLabel(String status) {
    switch (status) {
      case LostItemStatusEnum.driverContacted:
        return 'تم التواصل مع السائق';
      case LostItemStatusEnum.found:
        return 'تم العثور عليه';
      case LostItemStatusEnum.returned:
        return 'تم التسليم';
      case LostItemStatusEnum.notFound:
        return 'لم يُعثر عليه';
      case LostItemStatusEnum.closed:
        return 'مغلق';
      default:
        return 'تم الإبلاغ';
    }
  }

  Color _statusColor(String status) {
    switch (status) {
      case LostItemStatusEnum.driverContacted:
        return const Color(0xFFD97706);
      case LostItemStatusEnum.found:
        return const Color(0xFF0284C7);
      case LostItemStatusEnum.returned:
        return const Color(0xFF059669);
      case LostItemStatusEnum.notFound:
        return const Color(0xFFDC2626);
      case LostItemStatusEnum.closed:
        return const Color(0xFF64748B);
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
          'إدارة المفقودات',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _openReportSheet(),
        backgroundColor: const Color(0xFF0F766E),
        foregroundColor: Colors.white,
        icon: const Icon(Icons.add_circle_outline_rounded),
        label: const Text(
          'بلاغ مفقود جديد',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
      ),
      body: RefreshIndicator(
        onRefresh: _loadData,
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
                          onPressed: _loadData,
                          child: const Text('إعادة المحاولة'),
                        ),
                      ),
                    ],
                  )
                : _items.isEmpty
                    ? ListView(
                        padding: const EdgeInsets.all(24),
                        children: [
                          const SizedBox(height: 70),
                          Container(
                            padding: const EdgeInsets.all(24),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(20),
                              border:
                                  Border.all(color: const Color(0xFFE2E8F0)),
                            ),
                            child: Column(
                              children: [
                                const CircleAvatar(
                                  radius: 34,
                                  backgroundColor: Color(0xFFFEF3C7),
                                  child: Icon(
                                    Icons.work_outline_rounded,
                                    size: 36,
                                    color: Color(0xFFD97706),
                                  ),
                                ),
                                const SizedBox(height: 14),
                                const Text(
                                  'لا توجد بلاغات مفقودات مسجلة',
                                  style: TextStyle(
                                    fontSize: 16,
                                    fontWeight: FontWeight.bold,
                                    color: Color(0xFF0F172A),
                                  ),
                                ),
                                const SizedBox(height: 6),
                                const Text(
                                  'إذا نسيت أي غرض داخل المركبة يمكنك الإبلاغ عنه بسهولة وسيتم ربطه برقم رحلتك والسائق مباشرة.',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    fontSize: 13,
                                    color: Color(0xFF64748B),
                                    height: 1.5,
                                  ),
                                ),
                                const SizedBox(height: 16),
                                FilledButton.icon(
                                  onPressed: () => _openReportSheet(),
                                  icon: const Icon(Icons.add_rounded),
                                  label: const Text('تقديم بلاغ مفقود الآن'),
                                ),
                              ],
                            ),
                          ),
                        ],
                      )
                    : ListView.separated(
                        padding: const EdgeInsets.fromLTRB(16, 16, 16, 90),
                        itemCount: _items.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 10),
                        itemBuilder: (_, idx) {
                          final item = _items[idx];
                          final color = _statusColor(item.status);
                          final notes = (item.adminNotes ?? '').trim();
                          return Container(
                            padding: const EdgeInsets.all(15),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(16),
                              border:
                                  Border.all(color: const Color(0xFFE2E8F0)),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 10,
                                        vertical: 4,
                                      ),
                                      decoration: BoxDecoration(
                                        color: const Color(0xFFF1F5F9),
                                        borderRadius: BorderRadius.circular(8),
                                      ),
                                      child: Text(
                                        'رحلة #${item.rideId}',
                                        style: const TextStyle(
                                          fontWeight: FontWeight.bold,
                                          fontSize: 12,
                                          color: Color(0xFF334155),
                                        ),
                                      ),
                                    ),
                                    const Spacer(),
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 10,
                                        vertical: 4,
                                      ),
                                      decoration: BoxDecoration(
                                        color: color.withValues(alpha: 0.12),
                                        borderRadius:
                                            BorderRadius.circular(999),
                                      ),
                                      child: Text(
                                        _statusLabel(item.status),
                                        style: TextStyle(
                                          color: color,
                                          fontSize: 11.5,
                                          fontWeight: FontWeight.bold,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 10),
                                Text(
                                  item.itemDescription,
                                  style: const TextStyle(
                                    fontSize: 14,
                                    fontWeight: FontWeight.w600,
                                    color: Color(0xFF0F172A),
                                    height: 1.4,
                                  ),
                                ),
                                const SizedBox(height: 8),
                                Row(
                                  children: [
                                    const Icon(
                                      Icons.phone_outlined,
                                      size: 15,
                                      color: Color(0xFF64748B),
                                    ),
                                    const SizedBox(width: 5),
                                    Text(
                                      'رقم التواصل: ${item.contactPhone}',
                                      style: const TextStyle(
                                        fontSize: 12.5,
                                        color: Color(0xFF64748B),
                                      ),
                                    ),
                                  ],
                                ),
                                if (notes.isNotEmpty) ...[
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
                                          'تحديث إدارة مساري:',
                                          style: TextStyle(
                                            fontSize: 12,
                                            fontWeight: FontWeight.bold,
                                            color: Color(0xFF0F766E),
                                          ),
                                        ),
                                        const SizedBox(height: 4),
                                        Text(
                                          notes,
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
                        },
                      ),
      ),
    );
  }
}
