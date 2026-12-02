import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../models/driver_extra_models.dart';
import '../profile_controller.dart';

/// شاشة إدارة ورفع وثائق السائق والمركبة (/api/v1/drivers/me/documents)
class DriverDocumentsScreen extends StatefulWidget {
  const DriverDocumentsScreen({super.key});

  @override
  State<DriverDocumentsScreen> createState() => _DriverDocumentsScreenState();
}

class _DriverDocumentsScreenState extends State<DriverDocumentsScreen> {
  late final ProfileController _controller;

  static const Map<String, String> _docTypeLabels = {
    'driving_license': 'رخصة القيادة',
    'identity_card': 'البطاقة الشخصية / الهوية',
    'car_registration': 'استمارة المركبة',
    'insurance': 'وثيقة التأمين',
  };

  @override
  void initState() {
    super.initState();
    _controller = Get.put(ProfileController());
    _controller.fetchDocumentsAndVehicles();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text('وثائق السائق والمركبة'),
        centerTitle: true,
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        actions: [
          IconButton(
            onPressed: _controller.fetchDocumentsAndVehicles,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _openUploadSheet(context),
        backgroundColor: const Color(0xFF0F766E),
        foregroundColor: Colors.white,
        icon: const Icon(Icons.upload_file_rounded),
        label: const Text('رفع وثيقة',
            style: TextStyle(fontWeight: FontWeight.bold)),
      ),
      body: Obx(() {
        if (_controller.isLoadingDocuments.value &&
            _controller.documents.isEmpty) {
          return const Center(child: CircularProgressIndicator());
        }

        if (_controller.documents.isEmpty) {
          return Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.description_outlined,
                      size: 56, color: Color(0xFF94A3B8)),
                  const SizedBox(height: 12),
                  const Text(
                    'لا توجد وثائق مرفوعة بعد',
                    style: TextStyle(fontSize: 17, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'ارفع رخصة القيادة والهوية واستمارة المركبة والتأمين لتسريع اعتماد حسابك.',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: Color(0xFF64748B)),
                  ),
                  const SizedBox(height: 18),
                  FilledButton.icon(
                    onPressed: () => _openUploadSheet(context),
                    icon: const Icon(Icons.upload_file_rounded),
                    label: const Text('رفع وثيقة الآن'),
                  ),
                ],
              ),
            ),
          );
        }

        return RefreshIndicator(
          onRefresh: _controller.fetchDocumentsAndVehicles,
          child: ListView.separated(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 90),
            itemCount: _controller.documents.length,
            separatorBuilder: (_, _) => const SizedBox(height: 12),
            itemBuilder: (_, index) {
              final doc = _controller.documents[index];
              return _DocumentCard(
                doc: doc,
                typeLabel: _docTypeLabels[doc.documentType] ?? doc.documentType,
              );
            },
          ),
        );
      }),
    );
  }

  void _openUploadSheet(BuildContext context) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => _UploadDocumentSheet(
        controller: _controller,
        typeLabels: _docTypeLabels,
      ),
    );
  }
}

class _DocumentCard extends StatelessWidget {
  final DriverDocumentModel doc;
  final String typeLabel;

  const _DocumentCard({required this.doc, required this.typeLabel});

  @override
  Widget build(BuildContext context) {
    final (bg, fg, statusText) = switch (doc.verificationStatus) {
      'approved' => (
          const Color(0xFFD1FAE5),
          const Color(0xFF047857),
          'معتمدة (approved)'
        ),
      'rejected' => (
          const Color(0xFFFEE2E2),
          const Color(0xFFDC2626),
          'مرفوضة (rejected)'
        ),
      _ => (
          const Color(0xFFFEF3C7),
          const Color(0xFFB45309),
          'قيد المراجعة (pending)'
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
              const Icon(Icons.verified_user_outlined,
                  color: Color(0xFF0F766E)),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  typeLabel,
                  style: const TextStyle(
                    fontSize: 15.5,
                    fontWeight: FontWeight.bold,
                    color: Color(0xFF0F172A),
                  ),
                ),
              ),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: bg,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  statusText,
                  style: TextStyle(
                      fontSize: 11.5, fontWeight: FontWeight.bold, color: fg),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          if (doc.documentNumber != null && doc.documentNumber!.isNotEmpty)
            Text('رقم الوثيقة: ${doc.documentNumber}',
                style: const TextStyle(fontSize: 13, color: Color(0xFF475569))),
          if (doc.plateNumber != null && doc.plateNumber!.isNotEmpty)
            Text('المركبة المرتبطة: ${doc.plateNumber}',
                style: const TextStyle(fontSize: 13, color: Color(0xFF475569))),
          if (doc.expiryDate != null && doc.expiryDate!.isNotEmpty)
            Text('تاريخ الانتهاء: ${doc.expiryDate}',
                style: const TextStyle(fontSize: 13, color: Color(0xFF475569))),
          if (doc.rejectionReason != null && doc.rejectionReason!.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              'سبب الرفض: ${doc.rejectionReason}',
              style: const TextStyle(
                  fontSize: 12.5,
                  color: Color(0xFFDC2626),
                  fontWeight: FontWeight.w600),
            ),
          ],
        ],
      ),
    );
  }
}

class _UploadDocumentSheet extends StatefulWidget {
  final ProfileController controller;
  final Map<String, String> typeLabels;

  const _UploadDocumentSheet({
    required this.controller,
    required this.typeLabels,
  });

  @override
  State<_UploadDocumentSheet> createState() => _UploadDocumentSheetState();
}

class _UploadDocumentSheetState extends State<_UploadDocumentSheet> {
  final _formKey = GlobalKey<FormState>();
  final _docNumberController = TextEditingController();
  final _fileUrlController = TextEditingController(
    text: 'https://storage.masari.ye/docs/sample-doc.jpg',
  );
  final _expiryController = TextEditingController();

  String _selectedType = 'driving_license';
  int? _selectedVehicleId;

  bool get _needsVehicle =>
      _selectedType == 'car_registration' || _selectedType == 'insurance';

  @override
  void dispose() {
    _docNumberController.dispose();
    _fileUrlController.dispose();
    _expiryController.dispose();
    super.dispose();
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final tomorrow = DateTime(now.year, now.month, now.day + 1);
    final picked = await showDatePicker(
      context: context,
      initialDate: DateTime(now.year + 2, now.month, now.day),
      firstDate: tomorrow,
      lastDate: DateTime(now.year + 25, 12, 31),
    );
    if (picked != null) {
      final y = picked.year.toString().padLeft(4, '0');
      final m = picked.month.toString().padLeft(2, '0');
      final d = picked.day.toString().padLeft(2, '0');
      setState(() => _expiryController.text = '$y-$m-$d');
    }
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    final ok = await widget.controller.uploadDocument(
      documentType: _selectedType,
      fileUrl: _fileUrlController.text,
      vehicleId: _needsVehicle ? _selectedVehicleId : null,
      documentNumber: _docNumberController.text,
      expiryDate: _expiryController.text,
    );
    if (ok && mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, bottomInset + 20),
      child: SingleChildScrollView(
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'رفع وثيقة جديدة',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 14),
              DropdownButtonFormField<String>(
                initialValue: _selectedType,
                decoration: const InputDecoration(labelText: 'نوع الوثيقة'),
                items: widget.typeLabels.entries
                    .map((e) => DropdownMenuItem(value: e.key, child: Text(e.value)))
                    .toList(),
                onChanged: (v) {
                  if (v != null) {
                    setState(() {
                      _selectedType = v;
                      if (_needsVehicle &&
                          _selectedVehicleId == null &&
                          widget.controller.vehicles.isNotEmpty) {
                        _selectedVehicleId =
                            widget.controller.vehicles.first.vehicleId;
                      }
                    });
                  }
                },
              ),
              if (_needsVehicle) ...[
                const SizedBox(height: 12),
                Obx(() {
                  final vehs = widget.controller.vehicles;
                  if (vehs.isEmpty) {
                    return const Text(
                      'تنبيه: يرجى إضافة مركبة أولاً من شاشة «مركباتي» لربط هذه الوثيقة بها.',
                      style: TextStyle(color: Color(0xFFDC2626), fontSize: 12.5),
                    );
                  }
                  return DropdownButtonFormField<int>(
                    initialValue: _selectedVehicleId ?? vehs.first.vehicleId,
                    decoration: const InputDecoration(labelText: 'المركبة المرتبطة'),
                    items: vehs
                        .map((v) => DropdownMenuItem(
                              value: v.vehicleId,
                              child: Text('${v.make} ${v.model} (${v.plateNumber})'),
                            ))
                        .toList(),
                    onChanged: (v) => setState(() => _selectedVehicleId = v),
                  );
                }),
              ],
              const SizedBox(height: 12),
              TextFormField(
                controller: _docNumberController,
                decoration: const InputDecoration(
                  labelText: 'رقم الوثيقة (اختياري)',
                  hintText: 'مثال: DOC-2026-01',
                ),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _fileUrlController,
                decoration: const InputDecoration(
                  labelText: 'رابط ملف الوثيقة (file_url)',
                ),
                validator: (v) =>
                    (v == null || v.trim().isEmpty) ? 'رابط الملف مطلوب' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _expiryController,
                readOnly: true,
                onTap: _pickDate,
                decoration: const InputDecoration(
                  labelText: 'تاريخ الانتهاء (اختياري YYYY-MM-DD)',
                  suffixIcon: Icon(Icons.calendar_today_outlined),
                ),
              ),
              const SizedBox(height: 18),
              Obx(
                () => FilledButton(
                  onPressed: widget.controller.isUploadingDocument.value
                      ? null
                      : _submit,
                  style: FilledButton.styleFrom(
                    minimumSize: const Size.fromHeight(48),
                  ),
                  child: widget.controller.isUploadingDocument.value
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(
                              strokeWidth: 2, color: Colors.white),
                        )
                      : const Text('إرسال للمراجعة'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
