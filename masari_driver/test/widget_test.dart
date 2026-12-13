import 'package:flutter_test/flutter_test.dart';
import 'package:get/get.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:masari_driver/main.dart';
import 'package:masari_driver/modules/auth/auth_controller.dart';

void main() {
  testWidgets('MasariDriverApp routes to LoginScreen when no token is saved', (
    WidgetTester tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    Get.reset();
    Get.put<AuthController>(AuthController(), permanent: true);

    await tester.pumpWidget(const MasariDriverApp());
    await tester.pumpAndSettle();

    expect(find.text('تسجيل الدخول'), findsOneWidget);
  });
}
