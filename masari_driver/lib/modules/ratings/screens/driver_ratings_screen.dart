import 'package:flutter/material.dart';

import '../../../core/constants/api_endpoints.dart';
import '../../../core/network/dio_client.dart';
import '../../../models/driver_extra_models.dart';

/// شاشة عرض تقييمات العملاء وتعليقاتهم على السائق
class DriverRatingsScreen extends StatefulWidget {
  const DriverRatingsScreen({super.key});

  @override
  State<DriverRatingsScreen> createState() => _DriverRatingsScreenState();
}

class _DriverRatingsScreenState extends State<DriverRatingsScreen> {
  final DioClient _dioClient = DioClient();
  DriverRatingsSummaryModel? _summary;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _fetchRatings();
  }

  Future<void> _fetchRatings() async {
    setState(() => _loading = true);
    try {
      final res = await _dioClient.get(ApiEndpoints.driverRatings);
      final body = res.data as Map<String, dynamic>;
      setState(() {
        _summary = DriverRatingsSummaryModel.fromJson(
          body['data'] as Map<String, dynamic>,
        );
      });
    } catch (_) {
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text('تقييمات العملاء'),
        centerTitle: true,
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        actions: [
          IconButton(
            onPressed: _fetchRatings,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      body: _loading && _summary == null
          ? const Center(child: CircularProgressIndicator())
          : _summary == null
              ? Center(
                  child: FilledButton(
                    onPressed: _fetchRatings,
                    child: const Text('إعادة المحاولة'),
                  ),
                )
              : RefreshIndicator(
                  onRefresh: _fetchRatings,
                  child: ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      // بطاقة ملخص التقييم
                      Container(
                        padding: const EdgeInsets.all(18),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(20),
                          border: Border.all(color: const Color(0xFFE2E8F0)),
                        ),
                        child: Row(
                          children: [
                            Column(
                              children: [
                                Text(
                                  _summary!.ratingAvg.toStringAsFixed(1),
                                  style: const TextStyle(
                                    fontSize: 38,
                                    fontWeight: FontWeight.bold,
                                    color: Color(0xFF0F172A),
                                  ),
                                ),
                                Row(
                                  children: List.generate(
                                    5,
                                    (i) => Icon(
                                      i < _summary!.ratingAvg.round()
                                          ? Icons.star_rounded
                                          : Icons.star_border_rounded,
                                      size: 18,
                                      color: const Color(0xFFF59E0B),
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  '${_summary!.totalRatings} تقييم',
                                  style: const TextStyle(
                                    fontSize: 12.5,
                                    color: Color(0xFF64748B),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(width: 20),
                            Expanded(
                              child: Column(
                                children: [5, 4, 3, 2, 1].map((star) {
                                  final count = _summary!.distribution[star] ?? 0;
                                  final ratio = _summary!.totalRatings > 0
                                      ? count / _summary!.totalRatings
                                      : 0.0;
                                  return Padding(
                                    padding: const EdgeInsets.symmetric(vertical: 2),
                                    child: Row(
                                      children: [
                                        Text('$star',
                                            style: const TextStyle(
                                                fontSize: 12,
                                                fontWeight: FontWeight.bold)),
                                        const SizedBox(width: 6),
                                        Expanded(
                                          child: LinearProgressIndicator(
                                            value: ratio,
                                            minHeight: 7,
                                            borderRadius:
                                                BorderRadius.circular(99),
                                            backgroundColor:
                                                const Color(0xFFE2E8F0),
                                            color: const Color(0xFFF59E0B),
                                          ),
                                        ),
                                        const SizedBox(width: 6),
                                        SizedBox(
                                          width: 22,
                                          child: Text(
                                            '$count',
                                            textAlign: TextAlign.end,
                                            style: const TextStyle(
                                                fontSize: 11.5,
                                                color: Color(0xFF64748B)),
                                          ),
                                        ),
                                      ],
                                    ),
                                  );
                                }).toList(),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 18),
                      const Text(
                        'تعليقات الركاب',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.bold,
                          color: Color(0xFF0F172A),
                        ),
                      ),
                      const SizedBox(height: 10),
                      if (_summary!.items.isEmpty)
                        Container(
                          padding: const EdgeInsets.all(24),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(color: const Color(0xFFE2E8F0)),
                          ),
                          child: const Text(
                            'لا توجد تقييمات مسجلة بعد. ستظهر هنا آراء الركاب بعد إتمام رحلاتك.',
                            textAlign: TextAlign.center,
                            style: TextStyle(color: Color(0xFF64748B)),
                          ),
                        )
                      else
                        ..._summary!.items.map(
                          (item) => Container(
                            margin: const EdgeInsets.only(bottom: 10),
                            padding: const EdgeInsets.all(14),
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
                                    Text(
                                      item.raterName,
                                      style: const TextStyle(
                                          fontWeight: FontWeight.bold,
                                          fontSize: 14.5),
                                    ),
                                    const Spacer(),
                                    Row(
                                      children: List.generate(
                                        5,
                                        (i) => Icon(
                                          i < item.ratingValue
                                              ? Icons.star_rounded
                                              : Icons.star_border_rounded,
                                          size: 16,
                                          color: const Color(0xFFF59E0B),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                if (item.comment != null &&
                                    item.comment!.isNotEmpty) ...[
                                  const SizedBox(height: 6),
                                  Text(
                                    item.comment!,
                                    style: const TextStyle(
                                        fontSize: 13.5,
                                        color: Color(0xFF334155)),
                                  ),
                                ],
                                const SizedBox(height: 6),
                                Text(
                                  'رحلة #${item.rideId} ${item.createdAt != null ? '• ${item.createdAt}' : ''}',
                                  style: const TextStyle(
                                      fontSize: 11.5,
                                      color: Color(0xFF94A3B8)),
                                ),
                              ],
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
    );
  }
}
