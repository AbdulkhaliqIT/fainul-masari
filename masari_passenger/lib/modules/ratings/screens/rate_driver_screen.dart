import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../models/passenger_ride_models.dart';
import '../../home/screens/passenger_home_screen.dart';
import '../../rides/passenger_ride_controller.dart';

/// شاشة تقييم السائق بعد اكتمال الرحلة والوصول للوجهة (جدول ratings)
class RateDriverScreen extends StatefulWidget {
  final PassengerActiveRideModel completedRide;

  const RateDriverScreen({super.key, required this.completedRide});

  @override
  State<RateDriverScreen> createState() => _RateDriverScreenState();
}

class _RateDriverScreenState extends State<RateDriverScreen> {
  final _commentCtrl = TextEditingController();
  int _selectedStars = 5;
  bool _submitting = false;

  @override
  void dispose() {
    _commentCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() => _submitting = true);
    final rideCtrl = Get.find<PassengerRideController>();
    final ok = await rideCtrl.submitRating(
      rideId: widget.completedRide.rideId,
      ratingValue: _selectedStars,
      comment: _commentCtrl.text,
    );
    if (mounted) setState(() => _submitting = false);
    if (ok) {
      Get.offAll(() => const PassengerHomeScreen());
    }
  }

  @override
  Widget build(BuildContext context) {
    final fare =
        widget.completedRide.finalFare ?? widget.completedRide.estimatedFare;

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text('تقييم الرحلة والسائق'),
        centerTitle: true,
        automaticallyImplyLeading: false,
      ),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Container(
                padding: const EdgeInsets.all(22),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(22),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Icon(Icons.check_circle_rounded,
                        size: 62, color: Color(0xFF059669)),
                    const SizedBox(height: 12),
                    const Text(
                      'الحمد لله على السلامة!',
                      textAlign: TextAlign.center,
                      style:
                          TextStyle(fontSize: 21, fontWeight: FontWeight.bold),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'الأجرة النهائية: ${fare.toStringAsFixed(0)} ريال يمني',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF0F766E),
                      ),
                    ),
                    const SizedBox(height: 18),
                    Text(
                      'كيف كانت تجربتك مع الكابتن ${widget.completedRide.driverName}؟',
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: Color(0xFF475569)),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: List.generate(5, (i) {
                        final star = i + 1;
                        return IconButton(
                          onPressed: () =>
                              setState(() => _selectedStars = star),
                          icon: Icon(
                            star <= _selectedStars
                                ? Icons.star_rounded
                                : Icons.star_border_rounded,
                            size: 38,
                            color: const Color(0xFFF59E0B),
                          ),
                        );
                      }),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _commentCtrl,
                      maxLines: 3,
                      decoration: const InputDecoration(
                        labelText: 'أضف تعليقاً (اختياري)',
                        hintText: 'سائق محترم والسيارة نظيفة...',
                      ),
                    ),
                    const SizedBox(height: 20),
                    FilledButton(
                      onPressed: _submitting ? null : _submit,
                      style: FilledButton.styleFrom(
                        minimumSize: const Size.fromHeight(50),
                      ),
                      child: _submitting
                          ? const SizedBox(
                              width: 20,
                              height: 20,
                              child: CircularProgressIndicator(
                                  strokeWidth: 2, color: Colors.white),
                            )
                          : const Text('إرسال التقييم',
                              style: TextStyle(fontWeight: FontWeight.bold)),
                    ),
                    const SizedBox(height: 8),
                    TextButton(
                      onPressed: () =>
                          Get.offAll(() => const PassengerHomeScreen()),
                      child: const Text('تخطي والعودة للرئيسية'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
