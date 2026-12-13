import 'package:flutter/material.dart';

import '../../../core/constants/api_endpoints.dart';
import '../../../core/network/dio_client.dart';
import '../../../models/passenger_extra_models.dart';

/// شاشة سجل التقييمات التي أرسلها العميل للسائقين (جدول ratings)
class PassengerRatingsScreen extends StatefulWidget {
  const PassengerRatingsScreen({super.key});

  @override
  State<PassengerRatingsScreen> createState() => _PassengerRatingsScreenState();
}

class _PassengerRatingsScreenState extends State<PassengerRatingsScreen> {
  final DioClient _dio = DioClient();
  bool _isLoading = true;
  String? _error;
  List<PassengerRatingModel> _ratings = [];

  @override
  void initState() {
    super.initState();
    _loadRatings();
  }

  Future<void> _loadRatings() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final res = await _dio.get(ApiEndpoints.passengerRatings);
      final body = res.data as Map<String, dynamic>;
      final raw = body['data'] as List<dynamic>? ?? const [];
      if (!mounted) return;
      setState(() {
        _ratings = raw
            .whereType<Map<String, dynamic>>()
            .map(PassengerRatingModel.fromJson)
            .toList();
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = DioClient.extractErrorMessage(e));
    } finally {
      if (mounted) setState(() => _isLoading = false);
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
        title: const Text(
          'تقييماتي',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
      ),
      body: RefreshIndicator(
        onRefresh: _loadRatings,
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
                          onPressed: _loadRatings,
                          child: const Text('إعادة المحاولة'),
                        ),
                      ),
                    ],
                  )
                : _ratings.isEmpty
                    ? ListView(
                        padding: const EdgeInsets.all(24),
                        children: const [
                          SizedBox(height: 100),
                          Icon(
                            Icons.star_outline_rounded,
                            size: 64,
                            color: Color(0xFF94A3B8),
                          ),
                          SizedBox(height: 12),
                          Text(
                            'لم تقم بإرسال أي تقييمات بعد',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.bold,
                              color: Color(0xFF334155),
                            ),
                          ),
                        ],
                      )
                    : ListView.separated(
                        padding: const EdgeInsets.all(16),
                        itemCount: _ratings.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 10),
                        itemBuilder: (context, index) {
                          final item = _ratings[index];
                          return Container(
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
                                        'الكابتن ${item.driverName ?? '#${item.ratedUserId}'}',
                                        style: const TextStyle(
                                          fontWeight: FontWeight.bold,
                                          fontSize: 14.5,
                                          color: Color(0xFF0F172A),
                                        ),
                                      ),
                                    ),
                                    Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: List.generate(
                                        5,
                                        (i) => Icon(
                                          i < item.ratingValue
                                              ? Icons.star_rounded
                                              : Icons.star_border_rounded,
                                          size: 18,
                                          color: const Color(0xFFF59E0B),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                if (item.pickupAddress != null ||
                                    item.dropoffAddress != null) ...[
                                  const SizedBox(height: 6),
                                  Text(
                                    'رحلة #${item.rideId}: ${item.pickupAddress ?? ''} ← ${item.dropoffAddress ?? ''}',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: Color(0xFF64748B),
                                    ),
                                  ),
                                ],
                                if (item.comment != null &&
                                    item.comment!.trim().isNotEmpty) ...[
                                  const SizedBox(height: 8),
                                  Text(
                                    item.comment!,
                                    style: const TextStyle(
                                      fontSize: 13,
                                      color: Color(0xFF334155),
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
