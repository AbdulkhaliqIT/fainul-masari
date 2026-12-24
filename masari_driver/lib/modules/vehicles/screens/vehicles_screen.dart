import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../models/vehicle_model.dart';
import '../vehicle_controller.dart';

class VehiclesScreen extends StatelessWidget {
  const VehiclesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = Get.put(VehicleController());

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text('مركباتي'),
        centerTitle: true,
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        actions: [
          IconButton(
            tooltip: 'تحديث القائمة',
            onPressed: () => controller.fetchMyVehicles(),
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _openAddVehicleSheet(context, controller),
        backgroundColor: const Color(0xFF0F766E),
        foregroundColor: Colors.white,
        icon: const Icon(Icons.add_rounded),
        label: const Text(
          'إضافة مركبة',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
      ),
      body: Obx(() {
        if (controller.isLoading.value && controller.vehicles.isEmpty) {
          return const Center(child: CircularProgressIndicator());
        }

        if (controller.vehicles.isEmpty) {
          return Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 84,
                    height: 84,
                    decoration: const BoxDecoration(
                      color: Color(0xFFF0FDFA),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(
                      Icons.directions_car_outlined,
                      size: 42,
                      color: Color(0xFF0F766E),
                    ),
                  ),
                  const SizedBox(height: 16),
                  const Text(
                    'لا توجد مركبات مسجلة بعد',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.bold,
                      color: Color(0xFF0F172A),
                    ),
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'أضف مركبتك الآن ليتم مراجعتها وتفعيلها من الإدارة، وبعدها يمكنك التحول إلى حالة متصل واستقبال الرحلات.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 14,
                      color: Color(0xFF64748B),
                      height: 1.5,
                    ),
                  ),
                  const SizedBox(height: 20),
                  FilledButton.icon(
                    onPressed: () => _openAddVehicleSheet(context, controller),
                    icon: const Icon(Icons.add_rounded),
                    label: const Text('إضافة مركبة جديدة'),
                  ),
                ],
              ),
            ),
          );
        }

        return RefreshIndicator(
          onRefresh: controller.fetchMyVehicles,
          child: ListView.separated(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 92),
            itemCount: controller.vehicles.length,
            separatorBuilder: (_, _) => const SizedBox(height: 12),
            itemBuilder: (context, index) {
              final vehicle = controller.vehicles[index];
              final isDefault =
                  controller.defaultVehicleId.value == vehicle.vehicleId;
              return _VehicleCard(
                vehicle: vehicle,
                isDefault: isDefault,
                onSetDefault: () => controller.setDefaultVehicle(vehicle),
                onEdit: () => _openAddVehicleSheet(context, controller, vehicle: vehicle),
              );
            },
          ),
        );
      }),
    );
  }

  void _openAddVehicleSheet(
    BuildContext context,
    VehicleController controller, {
    VehicleModel? vehicle,
  }) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => _AddVehicleBottomSheet(controller: controller, vehicle: vehicle),
    );
  }
}

class _VehicleCard extends StatelessWidget {
  final VehicleModel vehicle;
  final bool isDefault;
  final VoidCallback onSetDefault;
  final VoidCallback onEdit;

  const _VehicleCard({
    required this.vehicle,
    required this.isDefault,
    required this.onSetDefault,
    required this.onEdit,
  });

  @override
  Widget build(BuildContext context) {
    final isActive = vehicle.isActive;
    final badgeBg = isActive ? const Color(0xFFD1FAE5) : const Color(0xFFFEF3C7);
    final badgeFg = isActive ? const Color(0xFF047857) : const Color(0xFFB45309);
    final statusLabel = switch (vehicle.status) {
      'active' => 'مفعّلة',
      'under_maintenance' => 'تحت الصيانة',
      'suspended' => 'موقوفة',
      _ => 'غير مفعّلة',
    };

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(
          color: isActive ? const Color(0xFFA7F3D0) : const Color(0xFFE2E8F0),
        ),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.03),
            blurRadius: 10,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 46,
                height: 46,
                decoration: BoxDecoration(
                  color: const Color(0xFFF0FDFA),
                  borderRadius: BorderRadius.circular(14),
                ),
                child: const Icon(
                  Icons.directions_car_filled_rounded,
                  color: Color(0xFF0F766E),
                  size: 26,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${vehicle.make} ${vehicle.model} (${vehicle.manufactureYear})',
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF0F172A),
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      'رقم اللوحة: ${vehicle.plateNumber}',
                      style: const TextStyle(
                        fontSize: 13,
                        color: Color(0xFF475569),
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                decoration: BoxDecoration(
                  color: badgeBg,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  statusLabel,
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.bold,
                    color: badgeFg,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          const Divider(height: 1),
          const SizedBox(height: 10),
          Wrap(
            spacing: 16,
            runSpacing: 8,
            children: [
              _DetailChip(
                icon: Icons.category_outlined,
                label: 'الفئة: ${vehicle.categoryName.isNotEmpty ? vehicle.categoryName : vehicle.categoryCode}',
              ),
              _DetailChip(
                icon: Icons.color_lens_outlined,
                label: 'اللون: ${vehicle.color}',
              ),
              _DetailChip(
                icon: Icons.airline_seat_recline_normal_rounded,
                label: 'السعة: ${vehicle.capacity} ركاب',
              ),
            ],
          ),
          const SizedBox(height: 12),
          OutlinedButton.icon(
            onPressed: onEdit,
            icon: const Icon(Icons.edit_outlined),
            label: const Text('تعديل بيانات المركبة'),
          ),
          if (vehicle.isActive) ...[
            const SizedBox(height: 12),
            Align(
              alignment: Alignment.centerLeft,
              child: isDefault
                  ? Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 6,
                      ),
                      decoration: BoxDecoration(
                        color: const Color(0xFF0F766E),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: const Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.check_circle_rounded,
                              size: 16, color: Colors.white),
                          SizedBox(width: 6),
                          Text(
                            'المركبة الافتراضية للعمل',
                            style: TextStyle(
                              color: Colors.white,
                              fontSize: 12,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ],
                      ),
                    )
                  : OutlinedButton.icon(
                      onPressed: onSetDefault,
                      icon: const Icon(Icons.star_outline_rounded, size: 17),
                      label: const Text('تعيين كمركبة افتراضية للعمل'),
                    ),
            ),
          ],
        ],
      ),
    );
  }
}

class _DetailChip extends StatelessWidget {
  final IconData icon;
  final String label;

  const _DetailChip({required this.icon, required this.label});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 16, color: const Color(0xFF64748B)),
        const SizedBox(width: 4),
        Text(
          label,
          style: const TextStyle(fontSize: 12.5, color: Color(0xFF475569)),
        ),
      ],
    );
  }
}

class _AddVehicleBottomSheet extends StatefulWidget {
  final VehicleController controller;
  final VehicleModel? vehicle;

  const _AddVehicleBottomSheet({required this.controller, this.vehicle});

  @override
  State<_AddVehicleBottomSheet> createState() => _AddVehicleBottomSheetState();
}

class _AddVehicleBottomSheetState extends State<_AddVehicleBottomSheet> {
  final _formKey = GlobalKey<FormState>();
  final _plateController = TextEditingController();
  final _makeController = TextEditingController();
  final _modelController = TextEditingController();
  final _yearController = TextEditingController(
    text: DateTime.now().year.toString(),
  );
  final _colorController = TextEditingController();
  final _capacityController = TextEditingController(text: '4');

  int? _selectedCategoryId;

  @override
  void initState() {
    super.initState();
    final cats = widget.controller.categories;
    _selectedCategoryId = cats.firstOrNull?.categoryId;
    final vehicle = widget.vehicle;
    if (vehicle != null) {
      _selectedCategoryId = vehicle.categoryId;
      _plateController.text = vehicle.plateNumber;
      _makeController.text = vehicle.make;
      _modelController.text = vehicle.model;
      _yearController.text = vehicle.manufactureYear.toString();
      _colorController.text = vehicle.color;
      _capacityController.text = vehicle.capacity.toString();
    }
  }

  @override
  void dispose() {
    _plateController.dispose();
    _makeController.dispose();
    _modelController.dispose();
    _yearController.dispose();
    _colorController.dispose();
    _capacityController.dispose();
    super.dispose();
  }

  VehicleCategoryModel? get _effectiveCategory {
    final options = widget.controller.categories;
    if (_selectedCategoryId == null) return options.firstOrNull;
    return options.where((c) => c.categoryId == _selectedCategoryId).firstOrNull;
  }

  Future<void> _submit() async {
    if (widget.controller.categories.isEmpty) return;
    if (!(_formKey.currentState?.validate() ?? false)) return;
    FocusScope.of(context).unfocus();

    final category = _effectiveCategory;
    if (category == null) return;
    final ok = await widget.controller.addVehicle(
      vehicleId: widget.vehicle?.vehicleId,
      categoryId: category.categoryId,
      plateNumber: _plateController.text,
      make: _makeController.text,
      model: _modelController.text,
      manufactureYear: int.parse(_yearController.text.trim()),
      color: _colorController.text,
      capacity: int.parse(_capacityController.text.trim()),
    );

    if (ok && mounted) {
      Navigator.of(context).pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    final maxYear = DateTime.now().year + 1;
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
              Center(
                child: Container(
                  width: 44,
                  height: 4,
                  decoration: BoxDecoration(
                    color: const Color(0xFFCBD5E1),
                    borderRadius: BorderRadius.circular(99),
                  ),
                ),
              ),
              const SizedBox(height: 14),
              Text(
                widget.vehicle == null ? 'إضافة مركبة جديدة' : 'تعديل بيانات المركبة',
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 19,
                  fontWeight: FontWeight.bold,
                  color: Color(0xFF0F172A),
                ),
              ),
              const SizedBox(height: 16),

              // فئة المركبة (category_id)
              Obx(() {
                final cats = widget.controller.categories;
                if (cats.isEmpty) {
                  final error = widget.controller.categoryError.value;
                  return error.isEmpty ? const LinearProgressIndicator() : Column(children: [
                    Text(error),
                    TextButton(onPressed: widget.controller.fetchCategories, child: const Text('إعادة تحميل الفئات')),
                  ]);
                }
                return DropdownButtonFormField<int>(
                  initialValue: _effectiveCategory?.categoryId,
                  isExpanded: true,
                  validator: (value) => _effectiveCategory == null ? 'اختر فئة متاحة' : null,
                  decoration: const InputDecoration(
                    labelText: 'فئة المركبة',
                    prefixIcon: Icon(Icons.category_outlined),
                  ),
                  items: cats
                      .map(
                        (cat) => DropdownMenuItem<int>(
                          value: cat.categoryId,
                          child: Text(
                            '${cat.categoryName} (${cat.maxCapacity} ركاب)',
                          ),
                        ),
                      )
                      .toList(),
                  onChanged: (value) {
                    if (value != null) {
                      setState(() {
                        _selectedCategoryId = value;
                      });
                    }
                  },
                );
              }),
              const SizedBox(height: 12),

              // رقم اللوحة (plate_number)
              TextFormField(
                controller: _plateController,
                textInputAction: TextInputAction.next,
                decoration: const InputDecoration(
                  labelText: 'رقم اللوحة',
                  hintText: 'مثال: IBB-4521',
                  prefixIcon: Icon(Icons.pin_outlined),
                ),
                validator: (val) {
                  final t = val?.trim() ?? '';
                  if (t.length < 3 || t.length > 30) {
                    return 'رقم اللوحة يجب أن يكون بين 3 و 30 محرفاً';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 12),

              // الماركة والموديل
              Row(
                children: [
                  Expanded(
                    child: TextFormField(
                      controller: _makeController,
                      textInputAction: TextInputAction.next,
                      decoration: const InputDecoration(
                        labelText: 'الماركة',
                        hintText: 'Toyota',
                      ),
                      validator: (val) {
                        final t = val?.trim() ?? '';
                        if (t.length < 2 || t.length > 50) {
                          return 'بين 2 و 50 محرفاً';
                        }
                        return null;
                      },
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextFormField(
                      controller: _modelController,
                      textInputAction: TextInputAction.next,
                      decoration: const InputDecoration(
                        labelText: 'الموديل',
                        hintText: 'Corolla',
                      ),
                      validator: (val) {
                        final t = val?.trim() ?? '';
                        if (t.isEmpty || t.length > 50) {
                          return 'الموديل مطلوب';
                        }
                        return null;
                      },
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),

              // سنة الصنع واللون والسعة
              Row(
                children: [
                  Expanded(
                    child: TextFormField(
                      controller: _yearController,
                      keyboardType: TextInputType.number,
                      textInputAction: TextInputAction.next,
                      decoration: const InputDecoration(
                        labelText: 'سنة الصنع',
                        hintText: '2022',
                      ),
                      validator: (val) {
                        final y = int.tryParse(val?.trim() ?? '');
                        if (y == null || y < 1990 || y > maxYear) {
                          return '1990 - $maxYear';
                        }
                        return null;
                      },
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextFormField(
                      controller: _colorController,
                      textInputAction: TextInputAction.next,
                      decoration: const InputDecoration(
                        labelText: 'اللون',
                        hintText: 'أبيض',
                      ),
                      validator: (val) {
                        final t = val?.trim() ?? '';
                        if (t.length < 2 || t.length > 30) {
                          return 'اللون مطلوب';
                        }
                        return null;
                      },
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextFormField(
                      controller: _capacityController,
                      keyboardType: TextInputType.number,
                      textInputAction: TextInputAction.done,
                      decoration: const InputDecoration(
                        labelText: 'السعة',
                        hintText: '4',
                      ),
                      validator: (val) {
                        final cap = int.tryParse(val?.trim() ?? '');
                        final limit = _effectiveCategory?.maxCapacity ?? 20;
                        if (cap == null || cap < 1 || cap > limit) {
                          return '1 - $limit';
                        }
                        return null;
                      },
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 20),

              Obx(
                () => FilledButton(
                  onPressed: widget.controller.isSubmitting.value ? null : _submit,
                  style: FilledButton.styleFrom(
                    minimumSize: const Size.fromHeight(50),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  child: widget.controller.isSubmitting.value
                      ? const SizedBox(
                          width: 22,
                          height: 22,
                          child: CircularProgressIndicator(
                            strokeWidth: 2.3,
                            color: Colors.white,
                          ),
                        )
                      : Text(
                          widget.vehicle == null ? 'حفظ وإرسال المركبة' : 'حفظ التعديلات',
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
