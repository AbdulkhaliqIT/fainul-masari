import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:file_selector/file_selector.dart' as files;
import 'package:get/get.dart';
import 'package:image_picker/image_picker.dart';

import '../../../core/utils/document_upload.dart';
import '../../../models/driver_extra_models.dart';
import '../profile_controller.dart';
import 'document_pdf_preview.dart';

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
        if (_controller.profileError.value.isNotEmpty && _controller.documents.isEmpty) {
          return Center(child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(_controller.profileError.value),
              TextButton(onPressed: _controller.fetchDocumentsAndVehicles, child: const Text('إعادة المحاولة')),
            ],
          ));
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

        final documents = _controller.documents.toList()
          ..sort((a, b) => b.documentId.compareTo(a.documentId));
        return RefreshIndicator(
          onRefresh: _controller.fetchDocumentsAndVehicles,
          child: ListView.separated(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 90),
            itemCount: documents.length,
            separatorBuilder: (_, _) => const SizedBox(height: 12),
            itemBuilder: (_, index) {
              final doc = documents[index];
              return _DocumentCard(
                doc: doc,
                typeLabel: _docTypeLabels[doc.documentType] ?? doc.documentType,
                onResubmit: doc.isCurrent && doc.verificationStatus == 'rejected'
                    ? () => _openUploadSheet(context, previous: doc)
                    : null,
              );
            },
          ),
        );
      }),
    );
  }

  void _openUploadSheet(BuildContext context, {DriverDocumentModel? previous}) {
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
        previous: previous,
      ),
    );
  }
}

class _DocumentCard extends StatelessWidget {
  final DriverDocumentModel doc;
  final String typeLabel;
  final VoidCallback? onResubmit;

  const _DocumentCard({required this.doc, required this.typeLabel, this.onResubmit});

  @override
  Widget build(BuildContext context) {
    final (bg, fg, statusText) = switch (doc.verificationStatus) {
      'approved' => (
          const Color(0xFFD1FAE5),
          const Color(0xFF047857),
          'معتمدة'
        ),
      'rejected' => (
          const Color(0xFFFEE2E2),
          const Color(0xFFDC2626),
          'مرفوضة'
        ),
      _ => (
          const Color(0xFFFEF3C7),
          const Color(0xFFB45309),
          'قيد المراجعة'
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
          Text('وثيقة #${doc.documentId} · ${doc.isCurrent ? 'النسخة الحالية' : 'نسخة سابقة'}',
              style: const TextStyle(fontSize: 12, color: Color(0xFF475569))),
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
          if (onResubmit != null)
            OutlinedButton.icon(
              onPressed: onResubmit,
              icon: const Icon(Icons.replay_rounded),
              label: const Text('إعادة تقديم الوثيقة'),
            ),
        ],
      ),
    );
  }
}

class _UploadDocumentSheet extends StatefulWidget {
  final ProfileController controller;
  final Map<String, String> typeLabels;
  final DriverDocumentModel? previous;

  const _UploadDocumentSheet({
    required this.controller,
    required this.typeLabels,
    this.previous,
  });

  @override
  State<_UploadDocumentSheet> createState() => _UploadDocumentSheetState();
}

class _UploadDocumentSheetState extends State<_UploadDocumentSheet> {
  final _formKey = GlobalKey<FormState>();
  final _docNumberController = TextEditingController();
  final _expiryController = TextEditingController();
  DocumentUpload? _document;
  bool _picking = false;
  String? _fileError;

  String _selectedType = 'driving_license';
  int? _selectedVehicleId;

  bool get _needsVehicle =>
      _selectedType == 'car_registration' || _selectedType == 'insurance';

  @override
  void initState() {
    super.initState();
    final previous = widget.previous;
    if (previous != null) {
      _selectedType = previous.documentType;
      _selectedVehicleId = previous.vehicleId;
      _docNumberController.text = previous.documentNumber ?? '';
      final expiry = DateTime.tryParse(previous.expiryDate ?? '');
      if (expiry != null && expiry.isAfter(DateTime.now())) {
        _expiryController.text = previous.expiryDate!;
      }
    }
  }

  @override
  void dispose() {
    _docNumberController.dispose();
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
    final selected = _document;
    if (selected == null) {
      setState(() => _fileError = 'يرجى اختيار ملف الوثيقة أولًا.');
      return;
    }
    final vehicleId = _selectedVehicleId ??
        (widget.controller.vehicles.isNotEmpty ? widget.controller.vehicles.first.vehicleId : null);
    if (_needsVehicle && vehicleId == null) {
      setState(() => _fileError = 'أضف مركبة واربط الوثيقة بها.');
      return;
    }
    final ok = await widget.controller.uploadDocument(
      documentType: _selectedType,
      fileBytes: selected.bytes,
      contentType: selected.contentType,
      vehicleId: _needsVehicle ? vehicleId : null,
      documentNumber: _docNumberController.text,
      expiryDate: _expiryController.text,
    );
    if (ok && mounted) Navigator.of(context).pop();
  }

  Future<void> _pick({ImageSource? source}) async {
    if (_picking || widget.controller.isUploadingDocument.value) return;
    setState(() { _picking = true; _fileError = null; });
    try {
      final file = source == null
          ? await files.openFile(acceptedTypeGroups: const [
              files.XTypeGroup(
                label: 'PNG / JPEG / PDF',
                extensions: ['png', 'jpg', 'jpeg', 'pdf'],
                mimeTypes: ['image/png', 'image/jpeg', 'application/pdf'],
                uniformTypeIdentifiers: ['public.png', 'public.jpeg', 'com.adobe.pdf'],
              ),
            ])
          : await ImagePicker().pickImage(source: source);
      if (file == null) return;
      if (await file.length() > maxDocumentBytes) {
        throw const FormatException('حجم الوثيقة يتجاوز 4 ميغابايت.');
      }
      final document = DocumentUpload(name: file.name, bytes: await file.readAsBytes());
      if (mounted) setState(() => _document = document);
    } catch (error) {
      if (mounted) {
        setState(() {
          _document = null;
          _fileError = error is FormatException
              ? error.message : 'تعذر اختيار الملف أو الوصول إلى الكاميرا. تحقق من الصلاحيات وحاول مجددًا.';
        });
      }
    } finally {
      if (mounted) setState(() => _picking = false);
    }
  }

  void _preview(DocumentUpload selected) {
    showDialog<void>(context: context, builder: (context) => AlertDialog(
      title: Text(selected.name),
      content: SizedBox(
        width: 500, height: 400,
        child: selected.isPdf
            ? DocumentPdfPreview(bytes: selected.bytes)
            : InteractiveViewer(child: Image.memory(selected.bytes, errorBuilder: (_, _, _) =>
                const Center(child: Text('تعذر معاينة الصورة.')))),
      ),
      actions: [TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('إغلاق المعاينة'))],
    ));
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
              Text(
                widget.previous == null ? 'رفع وثيقة جديدة' : 'تصحيح الوثيقة #${widget.previous!.documentId}',
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              if (widget.previous?.rejectionReason case final reason?)
                Padding(
                  padding: const EdgeInsets.only(top: 10),
                  child: Text('سبب الرفض: $reason', style: const TextStyle(color: Color(0xFFB91C1C))),
                ),
              const SizedBox(height: 14),
              DropdownButtonFormField<String>(
                isExpanded: true,
                initialValue: _selectedType,
                decoration: const InputDecoration(labelText: 'نوع الوثيقة'),
                items: widget.typeLabels.entries
                    .map((e) => DropdownMenuItem(value: e.key, child: Text(e.value)))
                    .toList(),
                onChanged: widget.previous != null ? null : (v) {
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
                    isExpanded: true,
                    initialValue: _selectedVehicleId ?? vehs.first.vehicleId,
                    decoration: const InputDecoration(labelText: 'المركبة المرتبطة'),
                    items: vehs
                        .map((v) => DropdownMenuItem(
                              value: v.vehicleId,
                              child: Text('${v.make} ${v.model} (${v.plateNumber})',
                                  overflow: TextOverflow.ellipsis),
                            ))
                        .toList(),
                    onChanged: widget.previous != null ? null : (v) => setState(() => _selectedVehicleId = v),
                  );
                }),
              ],
              const SizedBox(height: 12),
              TextFormField(
                controller: _docNumberController,
                maxLength: 100,
                decoration: const InputDecoration(
                  labelText: 'رقم الوثيقة (اختياري)',
                  hintText: 'مثال: DOC-2026-01',
                ),
              ),
              const SizedBox(height: 12),
              Obx(() {
                final busy = widget.controller.isUploadingDocument.value || _picking;
                return Wrap(
                  spacing: 8, runSpacing: 8,
                  children: [
                    OutlinedButton.icon(onPressed: busy ? null : () => _pick(source: ImageSource.gallery),
                      icon: const Icon(Icons.photo_library_outlined), label: const Text('اختيار صورة')),
                    OutlinedButton.icon(onPressed: busy ? null : () => _pick(),
                      icon: const Icon(Icons.attach_file), label: const Text('اختيار ملف PDF أو صورة')),
                    if (kIsWeb || defaultTargetPlatform == TargetPlatform.android ||
                        defaultTargetPlatform == TargetPlatform.iOS)
                      OutlinedButton.icon(onPressed: busy ? null : () => _pick(source: ImageSource.camera),
                        icon: const Icon(Icons.camera_alt_outlined), label: const Text('التقاط صورة')),
                  ],
                );
              }),
              const SizedBox(height: 8),
              const Text('الملفات المدعومة PNG وJPEG وPDF • الحد الأقصى 4 ميغابايت',
                style: TextStyle(fontSize: 12, color: Color(0xFF64748B))),
              if (_picking) const LinearProgressIndicator(),
              if (_document case final selected?) ...[
                const SizedBox(height: 10),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: selected.isPdf
                      ? const Icon(Icons.picture_as_pdf, color: Color(0xFFDC2626))
                      : Image.memory(selected.bytes, width: 52, height: 52, fit: BoxFit.cover,
                          errorBuilder: (_, _, _) => const Icon(Icons.broken_image_outlined)),
                  title: Text(selected.name, maxLines: 2, overflow: TextOverflow.ellipsis),
                  subtitle: Text(selected.size),
                  trailing: TextButton(onPressed: () => _preview(selected), child: const Text('معاينة')),
                ),
              ],
              if (_fileError != null) Text(_fileError!, style: const TextStyle(color: Color(0xFFDC2626))),
              Obx(() => widget.controller.isUploadingDocument.value
                ? LinearProgressIndicator(value: widget.controller.uploadProgress.value == 0
                    ? null : widget.controller.uploadProgress.value.clamp(0.0, 1.0).toDouble())
                : const SizedBox.shrink()
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _expiryController,
                readOnly: true,
                onTap: _pickDate,
                decoration: InputDecoration(
                  labelText: 'تاريخ الانتهاء (اختياري YYYY-MM-DD)',
                  suffixIcon: _expiryController.text.isEmpty
                      ? const Icon(Icons.calendar_today_outlined)
                      : IconButton(tooltip: 'مسح التاريخ', icon: const Icon(Icons.clear),
                          onPressed: () => setState(_expiryController.clear)),
                ),
              ),
              const SizedBox(height: 18),
              Obx(
                () => FilledButton(
                  onPressed: widget.controller.isUploadingDocument.value
                      ? null
                      : _picking ? null : _submit,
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
