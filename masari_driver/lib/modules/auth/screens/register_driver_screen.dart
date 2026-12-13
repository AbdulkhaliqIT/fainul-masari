import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../auth_controller.dart';

class RegisterDriverScreen extends StatefulWidget {
  const RegisterDriverScreen({super.key});

  @override
  State<RegisterDriverScreen> createState() => _RegisterDriverScreenState();
}

class _RegisterDriverScreenState extends State<RegisterDriverScreen> {
  static final RegExp _phoneRegex = RegExp(r'^\+?[0-9]{7,15}$');
  static final RegExp _emailRegex = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');
  static final RegExp _isoDateRegex = RegExp(r'^\d{4}-\d{2}-\d{2}$');

  final _formKey = GlobalKey<FormState>();
  final _fullNameController = TextEditingController();
  final _phoneController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _licenseNumberController = TextEditingController();
  final _licenseExpiryController = TextEditingController();
  final _authController = Get.find<AuthController>();

  bool _obscurePassword = true;
  DateTime? _selectedExpiryDate;

  @override
  void dispose() {
    _fullNameController.dispose();
    _phoneController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    _licenseNumberController.dispose();
    _licenseExpiryController.dispose();
    super.dispose();
  }

  Future<void> _pickLicenseExpiryDate() async {
    final now = DateTime.now();
    final tomorrow = DateTime(now.year, now.month, now.day + 1);
    final initial = _selectedExpiryDate ?? DateTime(now.year + 2, now.month, now.day);

    final picked = await showDatePicker(
      context: context,
      initialDate: initial.isAfter(tomorrow) ? initial : tomorrow,
      firstDate: tomorrow,
      lastDate: DateTime(now.year + 25, 12, 31),
      helpText: 'اختر تاريخ انتهاء رخصة القيادة',
      cancelText: 'إلغاء',
      confirmText: 'تأكيد',
    );

    if (picked != null) {
      setState(() {
        _selectedExpiryDate = picked;
        _licenseExpiryController.text = _formatIsoDate(picked);
      });
    }
  }

  String _formatIsoDate(DateTime date) {
    final y = date.year.toString().padLeft(4, '0');
    final m = date.month.toString().padLeft(2, '0');
    final d = date.day.toString().padLeft(2, '0');
    return '$y-$m-$d';
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    FocusScope.of(context).unfocus();

    await _authController.registerDriver(
      fullName: _fullNameController.text,
      phone: _phoneController.text,
      email: _emailController.text,
      password: _passwordController.text,
      licenseNumber: _licenseNumberController.text,
      licenseExpiry: _licenseExpiryController.text,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text('تسجيل حساب سائق جديد'),
        centerTitle: true,
        backgroundColor: Colors.transparent,
        elevation: 0,
      ),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 460),
              child: Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.04),
                      blurRadius: 14,
                      offset: const Offset(0, 6),
                    ),
                  ],
                ),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'بيانات الحساب الشخصي',
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.bold,
                          color: Color(0xFF0F766E),
                        ),
                      ),
                      const SizedBox(height: 12),

                      // 1. الاسم الكامل
                      TextFormField(
                        controller: _fullNameController,
                        textInputAction: TextInputAction.next,
                        decoration: const InputDecoration(
                          labelText: 'الاسم الكامل',
                          hintText: 'مثال: أحمد محمد علي',
                          prefixIcon: Icon(Icons.badge_outlined),
                        ),
                        validator: (value) {
                          final trimmed = value?.trim() ?? '';
                          if (trimmed.length < 3 || trimmed.length > 150) {
                            return 'الاسم الكامل مطلوب ويجب أن يكون بين 3 و 150 حرفاً';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: 14),

                      // 2. رقم الهاتف
                      TextFormField(
                        controller: _phoneController,
                        keyboardType: TextInputType.phone,
                        textInputAction: TextInputAction.next,
                        decoration: const InputDecoration(
                          labelText: 'رقم الهاتف',
                          hintText: '+967771234567',
                          prefixIcon: Icon(Icons.phone_outlined),
                        ),
                        validator: (value) {
                          final trimmed = value?.trim() ?? '';
                          if (!_phoneRegex.hasMatch(trimmed)) {
                            return 'رقم الهاتف يجب أن يتكون من 7 إلى 15 رقماً (يمكن أن يبدأ بـ +)';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: 14),

                      // 3. البريد الإلكتروني
                      TextFormField(
                        controller: _emailController,
                        keyboardType: TextInputType.emailAddress,
                        textInputAction: TextInputAction.next,
                        decoration: const InputDecoration(
                          labelText: 'البريد الإلكتروني',
                          hintText: 'driver@masari.ye',
                          prefixIcon: Icon(Icons.email_outlined),
                        ),
                        validator: (value) {
                          final trimmed = value?.trim() ?? '';
                          if (trimmed.isEmpty ||
                              trimmed.length > 150 ||
                              !_emailRegex.hasMatch(trimmed)) {
                            return 'يرجى إدخال بريد إلكتروني صالح';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: 14),

                      // 4. كلمة المرور
                      TextFormField(
                        controller: _passwordController,
                        obscureText: _obscurePassword,
                        textInputAction: TextInputAction.next,
                        decoration: InputDecoration(
                          labelText: 'كلمة المرور',
                          hintText: '8 محارف على الأقل',
                          prefixIcon: const Icon(Icons.lock_outline_rounded),
                          suffixIcon: IconButton(
                            onPressed: () {
                              setState(() {
                                _obscurePassword = !_obscurePassword;
                              });
                            },
                            icon: Icon(
                              _obscurePassword
                                  ? Icons.visibility_outlined
                                  : Icons.visibility_off_outlined,
                            ),
                          ),
                        ),
                        validator: (value) {
                          if (value == null || value.length < 8 || value.length > 100) {
                            return 'كلمة المرور يجب أن تتكون من 8 إلى 100 محرف';
                          }
                          return null;
                        },
                      ),

                      const SizedBox(height: 22),
                      const Divider(),
                      const SizedBox(height: 12),

                      const Text(
                        'بيانات رخصة القيادة',
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.bold,
                          color: Color(0xFF0F766E),
                        ),
                      ),
                      const SizedBox(height: 12),

                      // 5. رقم رخصة القيادة
                      TextFormField(
                        controller: _licenseNumberController,
                        textInputAction: TextInputAction.next,
                        decoration: const InputDecoration(
                          labelText: 'رقم رخصة القيادة',
                          hintText: 'مثال: YE-IBB-98765',
                          prefixIcon: Icon(Icons.credit_card_outlined),
                        ),
                        validator: (value) {
                          final trimmed = value?.trim() ?? '';
                          if (trimmed.length < 3 || trimmed.length > 50) {
                            return 'رقم الرخصة مطلوب ويجب أن يكون بين 3 و 50 محرفاً';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: 14),

                      // 6. تاريخ انتهاء الرخصة (YYYY-MM-DD في المستقبل)
                      TextFormField(
                        controller: _licenseExpiryController,
                        readOnly: true,
                        onTap: _pickLicenseExpiryDate,
                        decoration: InputDecoration(
                          labelText: 'تاريخ انتهاء الرخصة (YYYY-MM-DD)',
                          hintText: 'اضغط لاختيار التاريخ',
                          prefixIcon: const Icon(Icons.calendar_month_outlined),
                          suffixIcon: IconButton(
                            onPressed: _pickLicenseExpiryDate,
                            icon: const Icon(Icons.date_range_rounded),
                          ),
                        ),
                        validator: (value) {
                          final trimmed = value?.trim() ?? '';
                          if (!_isoDateRegex.hasMatch(trimmed)) {
                            return 'يرجى اختيار تاريخ انتهاء الرخصة بصيغة YYYY-MM-DD';
                          }
                          final todayStr = _formatIsoDate(DateTime.now());
                          if (trimmed.compareTo(todayStr) <= 0) {
                            return 'يجب أن يكون تاريخ انتهاء الرخصة في المستقبل';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: 24),

                      Obx(
                        () => FilledButton(
                          onPressed:
                              _authController.isLoading.value ? null : _submit,
                          style: FilledButton.styleFrom(
                            minimumSize: const Size.fromHeight(52),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(14),
                            ),
                          ),
                          child: _authController.isLoading.value
                              ? const SizedBox(
                                  width: 22,
                                  height: 22,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2.4,
                                    color: Colors.white,
                                  ),
                                )
                              : const Text(
                                  'إنشاء حساب السائق',
                                  style: TextStyle(
                                    fontSize: 16,
                                    fontWeight: FontWeight.bold,
                                  ),
                                ),
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextButton(
                        onPressed: () => Get.back(),
                        child: const Text('لديك حساب بالفعل؟ العودة لتسجيل الدخول'),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
