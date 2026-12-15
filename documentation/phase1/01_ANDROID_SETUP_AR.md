# 01 — تشغيل Android وربط التطبيقات

تاريخ بدء التنفيذ 13 ديسمبر 2026 بتوقيت Asia/Aden. الهدف تشغيل الـAPI وSocket.IO ولوحة الإدارة وتطبيقَي Flutter على أصل تطوير معلوم، وبناء APK تجريبي لكل تطبيق.

| العملية | الحالة السابقة | المشكلة | الإصلاح | الحالة الحالية | دليل الاختبار | الملف المسؤول |
|---|---|---|---|---|---|---|
| تشغيل خادم التطوير | PORT قابل للضبط وHOST ثابت | التعارض يغير PORT تلقائيًا بينما تظل التطبيقات على العنوان الأول | احترام HOST وPORT وإرجاع خطأ تشغيل واضح | ✅ استماع 127.0.0.1:3120 | health و30 جدولًا وCORS preflight 204 | backend/server.js، src/config/env.js، .env.example |
| توصيل Flutter | MASARI_API_ORIGIN موجود في التطبيقين | اختلاف عنوان المحاكي والشبكة المحلية وخادم Web عند التشغيل المنفصل | جرى التحقق من أصل REST وSocket.IO وتعليمات الاستخدام حسب الجهاز | 🟡 محور الاتصال مثبت من الخادم، ونتيجة تشغيل APK أدناه | سجلات التشغيل | Flutter ApiEndpoints في التطبيقين |
| Android SDK وADB | تعذر التحقق سابقًا | لم يكن محاكيًا متصلًا في الاختبار السابق | شُغّل AVD الموجود للمعمارية x86_64 دون حفظ حالته | ✅ المحاكي emulator-5560 وصل إلى sys.boot_completed=1 | flutter doctor، devices، emulators، adb devices | إعدادات البيئة المحلية |
| الهاتف الحقيقي | غير متاح في الجولة السابقة | قائمة ADB قبل تشغيل المحاكي كانت فارغة | توثيق طريقة اختبار USB والشبكة المحلية | ⚪ لم يتصل هاتف فعلي | adb-devices.log | AndroidManifest.xml في التطبيقين |

تغيّرت startServer في backend/server.js حتى يفشل التشغيل على المنفذ المحجوز ويعطي رمز الخطأ الحقيقي. أُضيف HOST إلى إعدادات Node. تبقى قيمة مسار REST من MASARI_API_ORIGIN مع ‎/api/v1‎، ويستعمل Socket.IO الأصل نفسه. تشترك REST وSocket.IO في CORS_ORIGIN للويب. إذنا الإنترنت والموقع الدقيق والتقريبي موجودان في التطبيقين. احتفظت APK التجريبية بدعم HTTP المحلي. حقول الاتصال ليست أسرارًا، وتأتي أسرار JWT وقاعدة البيانات من بيئة الخادم. أنشئت قواعد اختبار مستقلة من schema.sql والترحيلات الحالية.

## إعادة الاختبار

1. شغّل القاعدة المعزولة من تعليمات README، واضبط HOST على 127.0.0.1 وPORT على 3120. شغّل npm --prefix backend start وافتح ‎/health‎ ثم ‎/admin/‎. للويب المنفصل حدد أصوله الفعلية في CORS_ORIGIN.
2. من مجلد كل تطبيق نفّذ `flutter pub get` ثم `flutter analyze` ثم `flutter test`. للمحاكي نفّذ `flutter build apk --debug --dart-define=MASARI_API_ORIGIN=http://10.0.2.2:3120` وثبّت الملف عبر `adb install -r build/app/outputs/flutter-apk/app-debug.apk`. عنوان 10.0.2.2 يصل إلى loopback المضيف. [توثيق Android Emulator](https://developer.android.com/studio/run/emulator-networking-address)
3. لهاتف USB فعّل خيارات المطور وتصحيح USB ووافق على تفويض المضيف. افحص `adb devices -l` ثم استخدم `adb -s SERIAL reverse tcp:3120 tcp:3120` وابنِ التطبيق بأصل `http://127.0.0.1:3120`. للهاتف على الشبكة نفسها اضبط HOST على 0.0.0.0 وابنِ بأصل عنوان IPv4 الخاص بجهاز الخادم والمنفذ الفعلي. افتح ‎/health‎ من الهاتف، ثم سجّل دخول حساب اختبار واسمح بالموقع أثناء الاستخدام. استدعِ التوفر من السائق، وتحقق من قراءة الشاشة وSocket.IO على الخادم والخريطة.
4. للبناء المستقل على الويب استخدم `flutter build web --dart-define=MASARI_API_ORIGIN=http://127.0.0.1:3120`. عند تقديم Web من أصل الـAPI نفسه يمكن ترك المتغير فارغًا. Web يحتاج أصلًا آمنًا للموقع، مثل loopback أثناء التطوير.

## نتائج البناء والمتابعة

خادم خط الأساس 42/42 في PostgreSQL معزولة. فحص Flutter سجل SDK 36.1.0 وJDK 21 المُرفق مع Android Studio. أشار doctor إلى تراخيص SDK غير مقبولة. توثيق مراجعتها وتشغيل doctor مجددًا متاح ضمن [إعداد Android لـFlutter](https://docs.flutter.dev/platform-integration/android/setup).
