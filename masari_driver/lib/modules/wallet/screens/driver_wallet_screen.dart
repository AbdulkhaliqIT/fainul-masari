import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../models/driver_extra_models.dart';
import '../wallet_controller.dart';

/// شاشة المحفظة المالية والأرباح وسجل المعاملات
class DriverWalletScreen extends StatelessWidget {
  const DriverWalletScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = Get.put(WalletController());

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text('المحفظة والأرباح'),
        centerTitle: true,
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        actions: [
          IconButton(
            onPressed: controller.fetchWallet,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _openTransferChangeDialog(context, controller),
        backgroundColor: const Color(0xFF0F766E),
        foregroundColor: Colors.white,
        icon: const Icon(Icons.account_balance_wallet_outlined),
        label: const Text('إيداع فكة لراكب',
            style: TextStyle(fontWeight: FontWeight.bold)),
      ),
      body: Obx(() {
        if (controller.isLoading.value && controller.wallet.value == null) {
          return const Center(child: CircularProgressIndicator());
        }

        final w = controller.wallet.value;
        if (w == null) {
          return Center(
            child: FilledButton(
              onPressed: controller.fetchWallet,
              child: const Text('إعادة تحميل المحفظة'),
            ),
          );
        }

        return RefreshIndicator(
          onRefresh: controller.fetchWallet,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 92),
            children: [
              // بطاقة الرصيد الرئيسي
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    colors: [Color(0xFF0F766E), Color(0xFF134E4A)],
                    begin: Alignment.topRight,
                    end: Alignment.bottomLeft,
                  ),
                  borderRadius: BorderRadius.circular(22),
                  boxShadow: [
                    BoxShadow(
                      color: const Color(0xFF0F766E).withValues(alpha: 0.22),
                      blurRadius: 16,
                      offset: const Offset(0, 8),
                    ),
                  ],
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Text(
                          'الرصيد الصافي الحالي',
                          style: TextStyle(color: Color(0xFFCCFBF1), fontSize: 13.5),
                        ),
                        const Spacer(),
                        Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.16),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            'عمولة المنصة: ${w.platformCommissionPercent}%',
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 12,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(
                      '${w.currentBalance.toStringAsFixed(0)} ريال يمني',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 30,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const SizedBox(height: 12),
                    Text(
                      'إجمالي التحصيل: ${w.grossTotal.toStringAsFixed(0)} ر.ي  •  العمولات المخصومة: ${w.commissionTotal.toStringAsFixed(0)} ر.ي',
                      style: const TextStyle(
                        color: Color(0xFF99F6E4),
                        fontSize: 12,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),

              // بطاقات الأرباح (اليومية / الأسبوعية / الكلية)
              Row(
                children: [
                  Expanded(
                    child: _EarningTile(
                      label: 'أرباح اليوم',
                      amount: w.todayEarnings,
                      color: const Color(0xFF059669),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _EarningTile(
                      label: 'أرباح الأسبوع',
                      amount: w.weekEarnings,
                      color: const Color(0xFF1D4ED8),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _EarningTile(
                      label: 'إجمالي الأرباح',
                      amount: w.totalEarnings,
                      color: const Color(0xFF0F766E),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 18),

              const Text(
                'سجل المعاملات المالية',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.bold,
                  color: Color(0xFF0F172A),
                ),
              ),
              const SizedBox(height: 10),

              if (w.transactions.isEmpty)
                Container(
                  padding: const EdgeInsets.all(24),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: const Color(0xFFE2E8F0)),
                  ),
                  child: const Text(
                    'لا توجد معاملات مالية مسجلة بعد. ستظهر هنا تفاصيل كل رحلة مكتملة وعمولة المنصة تلقائياً.',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: Color(0xFF64748B)),
                  ),
                )
              else
                ...w.transactions.map((tx) => _TransactionCard(tx: tx)),
            ],
          ),
        );
      }),
    );
  }

  void _openTransferChangeDialog(
    BuildContext context,
    WalletController controller,
  ) {
    final rideIdController = TextEditingController();
    final amountController = TextEditingController();
    final notesController = TextEditingController();

    Get.dialog(
      AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
        title: const Text(
          'إيداع فكة في محفظة الراكب',
          style: TextStyle(fontWeight: FontWeight.bold, fontSize: 17),
        ),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text(
                'عند دفع الراكب مبلغاً نقدياً أكبر من الأجرة، يمكنك إيداع الباقي مباشرة في محفظته:',
                style: TextStyle(fontSize: 12.5, color: Color(0xFF64748B)),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: amountController,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(
                  labelText: 'المبلغ بالريال اليمني',
                  hintText: 'مثال: 200',
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: rideIdController,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(
                  labelText: 'رقم الرحلة (اختياري)',
                  hintText: 'مثال: 5',
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: notesController,
                decoration: const InputDecoration(
                  labelText: 'ملاحظة (اختياري)',
                ),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Get.back(),
            child: const Text('إلغاء'),
          ),
          FilledButton(
            onPressed: () async {
              final amt = double.tryParse(amountController.text.trim());
              if (amt == null || amt <= 0) return;
              final rId = int.tryParse(rideIdController.text.trim());
              Get.back();
              await controller.transferChangeToPassenger(
                rideId: rId,
                amount: amt,
                notes: notesController.text,
              );
            },
            child: const Text('تأكيد الإيداع'),
          ),
        ],
      ),
    );
  }
}

class _EarningTile extends StatelessWidget {
  final String label;
  final double amount;
  final Color color;

  const _EarningTile({
    required this.label,
    required this.amount,
    required this.color,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0xFFE2E8F0)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label,
              style: const TextStyle(fontSize: 11.5, color: Color(0xFF64748B))),
          const SizedBox(height: 6),
          Text(
            '${amount.toStringAsFixed(0)} ر.ي',
            style: TextStyle(
              fontSize: 14.5,
              fontWeight: FontWeight.bold,
              color: color,
            ),
          ),
        ],
      ),
    );
  }
}

class _TransactionCard extends StatelessWidget {
  final WalletTransactionModel tx;

  const _TransactionCard({required this.tx});

  @override
  Widget build(BuildContext context) {
    final isCredit = tx.isCredit;
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0xFFE2E8F0)),
      ),
      child: Row(
        children: [
          CircleAvatar(
            backgroundColor:
                isCredit ? const Color(0xFFD1FAE5) : const Color(0xFFFEE2E2),
            child: Icon(
              isCredit
                  ? Icons.arrow_downward_rounded
                  : Icons.arrow_upward_rounded,
              color: isCredit ? const Color(0xFF059669) : const Color(0xFFDC2626),
              size: 20,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  tx.typeLabel,
                  style: const TextStyle(
                    fontWeight: FontWeight.bold,
                    fontSize: 14,
                    color: Color(0xFF0F172A),
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  tx.description,
                  style:
                      const TextStyle(fontSize: 12, color: Color(0xFF64748B)),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Text(
            '${tx.amount >= 0 ? '+' : ''}${tx.amount.toStringAsFixed(0)} ر.ي',
            style: TextStyle(
              fontWeight: FontWeight.bold,
              fontSize: 14,
              color: isCredit ? const Color(0xFF059669) : const Color(0xFFDC2626),
            ),
          ),
        ],
      ),
    );
  }
}
