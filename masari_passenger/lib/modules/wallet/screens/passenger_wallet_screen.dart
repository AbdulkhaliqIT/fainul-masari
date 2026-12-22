import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../core/constants/api_endpoints.dart';
import '../../../core/network/dio_client.dart';
import '../../../models/passenger_ride_models.dart';

/// شاشة المحفظة الإلكترونية ونقاط الولاء للعميل
class PassengerWalletScreen extends StatefulWidget {
  const PassengerWalletScreen({super.key});

  @override
  State<PassengerWalletScreen> createState() => _PassengerWalletScreenState();
}

class _PassengerWalletScreenState extends State<PassengerWalletScreen> {
  final DioClient _dio = DioClient();
  PassengerWalletModel? _wallet;
  bool _loading = true;
  int? _redeemingRewardId;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _redeemReward(LoyaltyRewardModel reward) async {
    if (_redeemingRewardId != null) return;
    setState(() => _redeemingRewardId = reward.rewardId);
    try {
      await _dio.post(ApiEndpoints.redeemReward(reward.rewardId));
      Get.snackbar(
        'تم الاستبدال',
        'تم استبدال مكافأة «${reward.title}» بنجاح',
        snackPosition: SnackPosition.TOP,
        backgroundColor: const Color(0xFF0F766E),
        colorText: Colors.white,
        margin: const EdgeInsets.all(14),
      );
      await _load();
    } catch (e) {
      Get.snackbar(
        'تنبيه',
        DioClient.extractErrorMessage(e),
        snackPosition: SnackPosition.TOP,
        backgroundColor: const Color(0xFFDC2626),
        colorText: Colors.white,
        margin: const EdgeInsets.all(14),
      );
    } finally {
      if (mounted) setState(() => _redeemingRewardId = null);
    }
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await _dio.get(ApiEndpoints.passengerWallet);
      final body = res.data as Map<String, dynamic>;
      setState(() {
        _wallet =
            PassengerWalletModel.fromJson(body['data'] as Map<String, dynamic>);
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
        title: const Text('المحفظة الإلكترونية'),
        centerTitle: true,
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
      ),
      body: _loading && _wallet == null
          ? const Center(child: CircularProgressIndicator())
          : _wallet == null
              ? Center(
                  child: FilledButton(
                      onPressed: _load, child: const Text('إعادة المحاولة')))
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      Container(
                        padding: const EdgeInsets.all(20),
                        decoration: BoxDecoration(
                          gradient: const LinearGradient(
                            colors: [Color(0xFF0F766E), Color(0xFF134E4A)],
                          ),
                          borderRadius: BorderRadius.circular(22),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text('رصيد المحفظة والمكافآت',
                                style: TextStyle(color: Color(0xFFCCFBF1))),
                            const SizedBox(height: 6),
                            Text(
                              '${_wallet!.walletBalance.toStringAsFixed(0)} ريال يمني',
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 30,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                            const SizedBox(height: 10),
                            Text(
                              'نقاط الولاء: ${_wallet!.loyaltyPointsBalance} نقطة  •  الرحلات المكتملة: ${_wallet!.totalCompletedRides}',
                              style: const TextStyle(
                                  color: Color(0xFF99F6E4), fontSize: 12.5),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 18),
                      if (_wallet!.availableRewards.isNotEmpty) ...[
                        const Row(
                          children: [
                            Icon(Icons.stars_rounded,
                                color: Color(0xFFD97706), size: 20),
                            SizedBox(width: 6),
                            Text(
                              'مكافآت نقاط الولاء المتاحة',
                              style: TextStyle(
                                  fontSize: 16, fontWeight: FontWeight.bold),
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        const Text(
                          'استبدل نقاطك بخصومات ومشاوير مجانية فور وصولك للحد المطلوب',
                          style: TextStyle(
                            fontSize: 12,
                            color: Color(0xFF64748B),
                          ),
                        ),
                        const SizedBox(height: 10),
                        ..._wallet!.availableRewards.map((reward) {
                          final canRedeem = _wallet!.loyaltyPointsBalance >=
                              reward.pointsRequired;
                          final isBusy = _redeemingRewardId == reward.rewardId;
                          return Container(
                            margin: const EdgeInsets.only(bottom: 10),
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(14),
                              border:
                                  Border.all(color: const Color(0xFFE2E8F0)),
                            ),
                            child: Row(
                              children: [
                                const CircleAvatar(
                                  backgroundColor: Color(0xFFCCFBF1),
                                  child: Icon(Icons.card_giftcard_rounded,
                                      color: Color(0xFF0F766E)),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(reward.title,
                                          style: const TextStyle(
                                              fontWeight: FontWeight.bold)),
                                      Text(
                                        '${reward.pointsRequired} نقطة • خصم ${reward.discountAmount.toStringAsFixed(0)} ر.ي',
                                        style: const TextStyle(
                                            fontSize: 12,
                                            color: Color(0xFF64748B)),
                                      ),
                                    ],
                                  ),
                                ),
                                FilledButton(
                                  onPressed: (!canRedeem || isBusy)
                                      ? null
                                      : () => _redeemReward(reward),
                                  child: isBusy
                                      ? const SizedBox(
                                          width: 16,
                                          height: 16,
                                          child: CircularProgressIndicator(
                                              strokeWidth: 2,
                                              color: Colors.white),
                                        )
                                      : const Text('استبدال'),
                                ),
                              ],
                            ),
                          );
                        }),
                        const SizedBox(height: 12),
                      ],
                      const Text(
                        'سجل المعاملات والولاء',
                        style: TextStyle(
                            fontSize: 16, fontWeight: FontWeight.bold),
                      ),
                      const SizedBox(height: 10),
                      if (_wallet!.transactions.isEmpty)
                        const Padding(
                          padding: EdgeInsets.all(24),
                          child: Text(
                            'لا توجد معاملات بعد',
                            textAlign: TextAlign.center,
                            style: TextStyle(color: Color(0xFF64748B)),
                          ),
                        )
                      else
                        ..._wallet!.transactions.map(
                          (tx) => Container(
                            margin: const EdgeInsets.only(bottom: 10),
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(14),
                              border:
                                  Border.all(color: const Color(0xFFE2E8F0)),
                            ),
                            child: Row(
                              children: [
                                CircleAvatar(
                                  backgroundColor: tx.isCredit
                                      ? const Color(0xFFD1FAE5)
                                      : const Color(0xFFFEE2E2),
                                  child: Icon(
                                    tx.isCredit
                                        ? Icons.arrow_downward_rounded
                                        : Icons.arrow_upward_rounded,
                                    color: tx.isCredit
                                        ? const Color(0xFF059669)
                                        : const Color(0xFFDC2626),
                                  ),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(tx.typeLabel,
                                          style: const TextStyle(
                                              fontWeight: FontWeight.bold)),
                                      Text(tx.description,
                                          style: const TextStyle(
                                              fontSize: 12,
                                              color: Color(0xFF64748B))),
                                    ],
                                  ),
                                ),
                                Text(
                                  '${tx.amount >= 0 ? '+' : ''}${tx.amount.toStringAsFixed(0)} ر.ي',
                                  style: TextStyle(
                                    fontWeight: FontWeight.bold,
                                    color: tx.isCredit
                                        ? const Color(0xFF059669)
                                        : const Color(0xFFDC2626),
                                  ),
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
