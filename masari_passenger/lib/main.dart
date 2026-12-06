import 'package:flutter/material.dart';
import 'package:get/get.dart';

import 'modules/auth/passenger_auth_controller.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const MasariPassengerApp());
}

/// التطبيق الرئيسي لعميل مساري (الراكب) — مدينة إب
class MasariPassengerApp extends StatelessWidget {
  const MasariPassengerApp({super.key});

  @override
  Widget build(BuildContext context) {
    if (!Get.isRegistered<PassengerAuthController>()) {
      Get.put(PassengerAuthController(), permanent: true);
    }

    return GetMaterialApp(
      title: 'مساري — العميل',
      debugShowCheckedModeBanner: false,
      locale: const Locale('ar'),
      fallbackLocale: const Locale('ar'),
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF0F766E),
          primary: const Color(0xFF0F766E),
        ),
        scaffoldBackgroundColor: const Color(0xFFF8FAFC),
        filledButtonTheme: FilledButtonThemeData(
          style: FilledButton.styleFrom(
            backgroundColor: const Color(0xFF0F766E),
            foregroundColor: Colors.white,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
            ),
          ),
        ),
      ),
      builder: (context, child) {
        return Directionality(
          textDirection: TextDirection.rtl,
          child: child ?? const SizedBox.shrink(),
        );
      },
      home: const _StartupGateScreen(),
    );
  }
}

class _StartupGateScreen extends StatefulWidget {
  const _StartupGateScreen();

  @override
  State<_StartupGateScreen> createState() => _StartupGateScreenState();
}

class _StartupGateScreenState extends State<_StartupGateScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      Get.find<PassengerAuthController>().checkInitialSession();
    });
  }

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      backgroundColor: Color(0xFF0F766E),
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              Icons.local_taxi_rounded,
              size: 64,
              color: Colors.white,
            ),
            SizedBox(height: 14),
            Text(
              'مساري — العميل',
              style: TextStyle(
                color: Colors.white,
                fontSize: 24,
                fontWeight: FontWeight.bold,
              ),
            ),
            SizedBox(height: 18),
            CircularProgressIndicator(color: Colors.white),
          ],
        ),
      ),
    );
  }
}
