import 'package:flutter_test/flutter_test.dart';
import 'package:get/get.dart';
import 'package:masari_passenger/main.dart';
import 'package:masari_passenger/modules/auth/screens/login_screen.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUp(() {
    Get.reset();
    SharedPreferences.setMockInitialValues({});
  });

  testWidgets('Routes to LoginScreen when no saved passenger token exists',
      (WidgetTester tester) async {
    await tester.pumpWidget(const MasariPassengerApp());
    await tester.pumpAndSettle();

    expect(find.byType(LoginScreen), findsOneWidget);
  });
}
