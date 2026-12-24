# جرد لغات وأطر ومكتبات مساري

[الرجوع إلى الفهرس](README.md) · شجرة العمل في 24 ديسمبر 2026 · [منهج الأدلة A–G](MASARI_COMPLETE_TECHNOLOGY_AUDIT_AR.md)

## 1. القياس وحدوده

قيس السطر المادي بتقسيم UTF-8 عند نهاية السطر مع إسقاط الجزء الفارغ الأخير فقط. عمود غير فارغ يستبعد الفراغ وحده ويشمل التعليقات والنصوص، فلا يُقرأ كعدد تعليمات أو جهد بشري. استُبعدت حزم الطرف الثالث ونتائج البناء وذاكرات الأدوات ونسخ العمل والتقارير الجديدة. لا يمكن إسناد كل سطر إلى مؤلف بعينه. تقيس صفوف القوالب وجود الملفات خارج حصيلة التطبيق. ملفات SQL متعددة اللغات وملفات JSX تتضمن JavaScript، فلا تجمعها مرة أخرى.

| الفئة المحددة | ملفات | سطور مادية | غير فارغة | حدود المجموعة |
|---|---|---|---|---|
| Dart الراكب | 25 | 10517 | 10015 | masari_passenger/lib |
| Dart السائق | 37 | 10230 | 9562 | masari_driver/lib |
| Dart اختبارات | 7 | 451 | 396 | test في الهاتفين |
| JavaScript الخادم | 63 | 16491 | 14808 | backend/server.js وsrc |
| JS وسائط | 2 | 40 | 38 | إعادة تصدير وdemo_tracking |
| JS اختبار | 13 | 4648 | 4180 | backend/tests |
| JSX | 14 | 1416 | 1374 | admin_dashboard/src |
| JS لوحة | 2 | 300 | 272 | js/api وjs/auth |
| واجهة سابقة | 14 | 5345 | 4924 | ما بقي من js بما فيه pages |
| أتمتة | 3 | 51 | 51 | scripts/*.cjs |
| بناء | 1 | 16 | 16 | build.mjs |
| SQL | 6 | 1626 | 1461 | schema وqueries والترحيلات |
| SQL أخرى | 6 | 2466 | 2211 | نسخ SQL وأدوات مساندة |
| PS | 4 | 339 | 298 | scripts/*.ps1 |
| Kotlin | 1 | 63 | 61 | MainActivity المخصص فقط |
| Kotlin DSL | 6 | 188 | 162 | Gradle في التطبيقين، جزء منه قالب |
| HTML | 1 | 24 | 24 | مدخل اللوحة وحده |
| CSS | 1 | 504 | 458 | css/styles.css |
| XML | 2 | 102 | 98 | البيان الرئيسي لكل تطبيق |
| YAML | 4 | 254 | 222 | pubspec وanalysis_options |
| JSON | 4 | 105 | 105 | تعريفا npm وبيانا الويب |
| Markdown | 23 | 3725 | 2962 | الوثائق قبل التدقيق دون النسخ |
| Java مولدة | 2 | 118 | 112 | مسجلات Flutter فقط |
| Swift | 14 | 186 | 150 | قوالب المنصات ومسجلاتها |
| Objective-C | 2 | 105 | 84 | مسجلات iOS |
| C++ | 16 | 1302 | 1054 | مشغّلات سطح المكتب وملفات التسجيل .cc و.cpp |
| Shell | 2 | 26 | 26 | ملفا تصدير Flutter مولّدان |

يضاف إلى ذلك ملف Kotlin واحد قالبي للراكب من 5 أسطر. يضم دفتر Python ست خلايا من نوع code و160 مدخل سطر في source بما فيها نصوص تفسيرية، دون نواتج تنفيذ محفوظة. لا يدخل الدفتر في سطور النظام. لدى التشغيل المحلي أداة Python منفصلة في [phone.py:5](../../.masari-local-run/field31/phone.py#L5) للتحكم باختبار ADB، وملفات CJS اختبارية خارج العد. التصنيف مبني على المسار والاستدعاء.

## 2. المعنى العلمي والأمثلة

| الاسم والتصنيف | التعريف والملاءمة والاستخدام | مثال فعلي وموضعه | الإصدار وقرار البحث |
|---|---|---|---|
| دارت Dart · برمجة | لغة تطبيقات ذات أنواع، توحّد بناء الواجهات والحالة غير المتزامنة في العميلين. | runApp(const MasariPassengerApp()) · [main.dart:8](../../masari_passenger/lib/main.dart#L8) | 3.11.5 محليًا · أساسي A |
| جافاسكربت JavaScript · برمجة | لغة أحداث ودوال تُشغّل معالجات HTTP ومنطق المتصفح والبناء. | http.createServer(app) · [server.js:12](../../backend/server.js#L12) | لا نسخة ECMAScript ملزمة ظاهرة · أساسي A |
| JSX · امتداد نحوي | يدمج وصف عناصر React في JavaScript لتكوين الشاشات وإعادة استخدامها. | <UIProvider> · [main.jsx:93](../../admin_dashboard/src/main.jsx#L93) | جزء من React مع esbuild · أساسي A |
| إس كيو إل SQL · استعلام وتعريف بيانات | تعرّف العلاقات والقيود وتتيح الاسترجاع والتعديل بمعاملات مرتبطة. | SELECT * FROM ride_requests WHERE request_id = $1 FOR UPDATE · [ride.service.js:709](../../backend/src/services/ride.service.js#L709) | لهجة PostgreSQL 18.3 · أساسي A |
| بي إل/بي جي إس كيو إل PL/pgSQL · برمجة إجرائية | تضيف شروطًا وعمليات تحكم داخل المحرك، فتتشارك المسارات قواعد الانتقال. | NEW.updated_at := now() · [schema.sql:573](../../database/schema.sql#L573) | مضمّنة في SQL، ضمن إصدار الخادم · أساسي A |
| كوتلن Kotlin · برمجة | جسر Android لتحويل صفحة PDF إلى صورة داخل تطبيق السائق. | PdfRenderer(descriptor) · [MainActivity.kt:34](../../masari_driver/android/app/src/main/kotlin/com/example/masari_driver/MainActivity.kt#L34) | إضافة Kotlin 2.2.20 · تكميلي A |
| Kotlin DSL · لغة إعداد بناء | وصف بناء التطبيق وأهداف Android بواجهات Gradle. | targetSdk = 34 · [build.gradle.kts:28](../../masari_driver/android/app/build.gradle.kts#L28) | Gradle 8.14 · ملحق C للإعداد |
| باورشل PowerShell · برمجة نصية | تنظيم إعداد وفحص قاعدة التطوير من ويندوز. | استدعاء psql بالملف · [setup_postgres.ps1:67](../../scripts/setup_postgres.ps1#L67) | B أداة مساندة، لم تشغّل |
| بايثون Python · برمجة | أتمتة جهاز اختبار ودفتر مستقل لانحدار أسعار السيارات. | def cli · [phone.py:5](../../.masari-local-run/field31/phone.py#L5)، [الخلية 4 سطرا 10 و27](../../index.ipynb) | B خارج خدمة النقل، لا تُنسب النماذج لمساري |
| إتش تي إم إل HTML · ترميز | بنية الصفحة ونقطة تركيب React وتحديد اتجاه النص. | dir="rtl" · [index.html:2](../../admin_dashboard/index.html#L2) | A يذكر في الويب |
| سي إس إس CSS · تنسيق | تضبط اتجاه العناصر والخطوط والعرض مع فئات Tailwind. | direction: rtl · [styles.css:11](../../admin_dashboard/css/styles.css#L11) | A يذكر في الويب |
| جيسون JSON · بيانات | تبادل طلبات ونتائج وتمثيل تعريفات الحزم. | express.json · [app.js:39](../../backend/src/app.js#L39) | A يذكر مع API |
| إكس إم إل XML · ترميز وإعداد | تصريح القدرات المطلوبة داخل AndroidManifest. | ACCESS_FINE_LOCATION · [AndroidManifest.xml:4](../../masari_driver/android/app/src/main/AndroidManifest.xml#L4) | C ملحق المنصة |
| يامِل YAML · تمثيل بيانات إعداد | تعريف حزم Dart ونطاقات التوافق. | sdk: ^3.11.5 · [pubspec.yaml:22](../../masari_driver/pubspec.yaml#L22) | C ملحق البناء |
| ماركداون Markdown · توثيق | نص مهيكل للعناوين والجداول وشواهد التحقق. | عنوان التقرير · [MASARI_PHASE3_DRIVER_ONBOARDING_AR.md:1](../../documentation/MASARI_PHASE3_DRIVER_ONBOARDING_AR.md#L1) | B يذكر عند وصف التوثيق |

لم يُرصد مصدر C# أو مشروع .NET أو TypeScript أو TSX في نطاق تطبيقات الجذر. وجود Java مولدة وSwift وObjective-C وC++ وCMake وملفات Gradle Wrapper وBatch وShell لا يثبت تطوير تطبيق أصلي مستقل بهذه اللغات. مثال القالب [MainActivity.kt:5](../../masari_passenger/android/app/src/main/kotlin/com/masari/masari_passenger/MainActivity.kt#L5). لا يثبت ملف sh المولّد كتابة Bash من الفريق. تظهر XML إضافية للموارد وplist وملفات مشروع المنصات خارج عينات الإعداد المقاسة.

## 3. أدوات التشغيل والبناء

| المكوّن | النطاق أو النسخة | نوع الدليل وحدوده |
|---|---|---|
| Flutter وDart | كلا التطبيقين 1.0.0+1، Dart ^3.11.5، القفل >=3.11.5 وأقل من 4.0.0، Flutter >=3.41.0 | الحدان من sdks في القفل. محليًا flutter.version.json أعطى Flutter stable 3.41.8 وDart 3.11.5، وDevTools 2.54.2. لا يثبت استعمال DevTools. |
| Android | Gradle 8.14، AGP 8.11.1، Kotlin 2.2.20، loader 1.0.0، Java/JVM 17 | gradle-wrapper.properties:5 وsettings.gradle.kts:21–23 وapp/build.gradle.kts:10–30 في التطبيقين. JBR الخاص بـAndroid Studio محليًا 21.0.10. هدف Java مختلف عن نسخة بيئة التنفيذ. |
| Android SDK | targetSdk للسائق 34، الراكب flutter.targetSdkVersion، minSdk وcompileSdk يفوضان إلى Flutter | SDK 36.1.0 ومحاكي 36.2.12.0 في تقرير 22 ديسمبر سطر 158. وجود مجلدات المنصات محليًا لا يعيّن هدف البناء. |
| Node.js وnpm | v24.14.1 و11.11.0 محليًا، حزمتا الخادم واللوحة 1.0.0 | node -v وتعريف npm المحلي وpackage.json. لم يُفرض engines في التعريفين. |
| Git وPostgreSQL | Git 2.54.0.windows.1، psql وDBMS 18.3 | git --version وpsql --version وقراءة server_version من الخادم نفسه. |
| OpenAPI وSwagger UI | 3.0.3 ووصف API 1.0.0، Swagger UI 5.18.2 | openapi.spec.js:150 وdocs.routes.js:30 و88. مكتبة العرض من unpkg، لم يُختبر العرض الخارجي الآن. |

## 4. التبعيات المباشرة في المسار الحالي

الدليل A هنا يجمع مسار الاستدعاء مع اختبار الوظيفة أو بنائها سابقًا في Chrome وFlutter Web وPostgreSQL المعزولة أو محاكي Android بتاريخ 22 ديسمبر 2026، وفق [نتائج المرحلة الثالثة:141](../../documentation/MASARI_PHASE3_DRIVER_ONBOARDING_AR.md#L141) و[نتائج Android:169](../../documentation/MASARI_PHASE3_DRIVER_ONBOARDING_AR.md#L169). لا تعني العلامة إعادة تشغيل كل حزمة. D يعني غياب الاستخدام المباشر في منطق التطبيق ولو سجلتها أداة المنصة. C يثبت الإعداد فقط.

المطلوب في package.json أو pubspec.yaml قد يكون نطاقًا يبدأ بـ ^ أو تثبيتًا صريحًا. المقفل من packages في package-lock.json أو version في pubspec.lock. العمود المحلي من تعريف الحزمة في node_modules أو مسارات package_config.json وملفات مخبأ Pub. 0.0.0 للحزمتين المضمّنتين قيمة القفل الرمزية. الاسم البرمجي محفوظ كما هو.

| الحزمة | المطلوب | القفل | المحلي | المشروع | الوظيفة | الدليل | الدرجة والفئة |
|---|---|---|---|---|---|---|---|
| `bcryptjs` | ^3.0.3 | 3.0.3 | 3.0.3 | backend | تجزئة ومقارنة كلمات المرور | [password.js:10](../../backend/src/utils/password.js#L10) | A · تشغيل مباشر |
| `cors` | ^2.8.6 | 2.8.6 | 2.8.6 | backend | سياسة أصول HTTP | [app.js:33](../../backend/src/app.js#L33) | B · تشغيل مباشر |
| `dotenv` | ^18.0.10 | 18.0.10 | 18.0.10 | backend | تحميل متغيرات التشغيل | [env.js:5](../../backend/src/config/env.js#L5) | B · تشغيل مباشر |
| `express` | ^5.3.0 | 5.3.0 | 5.3.0 | backend | تطبيق HTTP والمسارات | [app.js:9](../../backend/src/app.js#L9) | A · تشغيل مباشر |
| `helmet` | ^8.3.0 | 8.3.0 | 8.3.0 | backend | ترويسات الحماية وسياسة المحتوى | [app.js:13](../../backend/src/app.js#L13) | B · تشغيل مباشر |
| `jsonwebtoken` | ^9.0.3 | 9.0.3 | 9.0.3 | backend | توقيع الرموز والتحقق منها | [jwt.js:60](../../backend/src/utils/jwt.js#L60) | A · تشغيل مباشر |
| `pg` | ^8.23.1 | 8.23.1 | 8.23.1 | backend | الاتصالات وSQL والمعاملات | [db.js:29](../../backend/src/config/db.js#L29) | A · تشغيل مباشر |
| `socket.io` | ^4.8.3 | 4.8.4 | 4.8.4 | backend | الأحداث والغرف على خادم HTTP | [index.js:45](../../backend/src/sockets/index.js#L45) | A · تشغيل مباشر |
| `nodemon` | ^3.1.14 | 3.1.14 | 3.1.14 | backend | إعادة التشغيل عبر npm run dev | [package.json:8](../../backend/package.json#L8) | C · تطوير مباشر |
| `socket.io-client` | ^4.8.4 | 4.8.4 | 4.8.4 | backend | عميل اختبارات التتبع | [socket.tracking.test.js:4](../../backend/tests/socket.tracking.test.js#L4) | A · اختبار مباشر |
| `react` | 18.3.1 | 18.3.1 | 18.3.1 | admin_dashboard | مكونات اللوحة وحالتها | [main.jsx:26](../../admin_dashboard/src/main.jsx#L26) | A · تشغيل مباشر |
| `react-dom` | 18.3.1 | 18.3.1 | 18.3.1 | admin_dashboard | تركيب شجرة المكونات | [main.jsx:93](../../admin_dashboard/src/main.jsx#L93) | A · تشغيل مباشر |
| `leaflet` | 1.9.4 | 1.9.4 | 1.9.4 | admin_dashboard | عرض الخريطة وعلاماتها فقط | [maps.jsx:16](../../admin_dashboard/src/maps.jsx#L16) | A · تشغيل مباشر |
| `chart.js` | 4.4.1 | 4.4.1 | 4.4.1 | admin_dashboard | رسوم المؤشرات | [dashboard.jsx:21](../../admin_dashboard/src/dashboard.jsx#L21) | A · تشغيل مباشر |
| `lucide` | 0.563.0 | 0.563.0 | 0.563.0 | admin_dashboard | لا استدعاء في مسار بناء اللوحة | [package.json:4](../../admin_dashboard/package.json#L4) | D · تشغيل مباشر |
| `esbuild` | 0.25.12 | 0.25.12 | 0.25.12 | admin_dashboard | تجميع JSX وتصغيره | [build.mjs:14](../../admin_dashboard/build.mjs#L14) | A · بناء مباشر |
| `tailwindcss` | 3.4.19 | 3.4.19 | 3.4.19 | admin_dashboard | توليد فئات CSS من JSX وHTML | [build.mjs:12](../../admin_dashboard/build.mjs#L12) | A · بناء مباشر |
| `postcss` | غير مصرّح مباشرة | 8.5.33 | 8.5.33 | admin_dashboard | معالجة Tailwind داخل البناء | [build.mjs:12](../../admin_dashboard/build.mjs#L12) | A · عابرة مستوردة للبناء |
| `puppeteer-core` | ^26.1.0 | لا قفل | 26.1.0 | .admin-review/qa | تحكم المتصفح للاختبار | [admin-browser.cjs:2](../../scripts/admin-browser.cjs#L2) | B · اختبار مباشر |
| `flutter` | sdk | 0.0.0 | SDK 3.41.8 | masari_passenger | إطار الواجهة Material | [main.dart:8](../../masari_passenger/lib/main.dart#L8) | A · تشغيل مباشر |
| `cupertino_icons` | ^1.0.8 | 1.0.9 | 1.0.9 | masari_passenger | لا إحالة صريحة إلى CupertinoIcons في lib | [pubspec.yaml:36](../../masari_passenger/pubspec.yaml#L36) | D · تشغيل مباشر |
| `get` | ^4.7.3 | 4.7.3 | 4.7.3 | masari_passenger | حقن وتنقل وحالة GetX | [main.dart:18](../../masari_passenger/lib/main.dart#L18) | A · تشغيل مباشر |
| `dio` | ^5.11.1 | 5.11.1 | 5.11.1 | masari_passenger | طلبات HTTP واعتراضها | [dio_client.dart:9](../../masari_passenger/lib/core/network/dio_client.dart#L9) | A · تشغيل مباشر |
| `shared_preferences` | ^2.5.6 | 2.5.6 | 2.5.6 | masari_passenger | استعادة الرموز محليًا | [dio_client.dart:25](../../masari_passenger/lib/core/network/dio_client.dart#L25) | A · تشغيل مباشر |
| `socket_io_client` | ^3.1.6 | 3.1.6 | 3.1.6 | masari_passenger | الاتصال بالأحداث والغرف | [socket_service.dart:49](../../masari_passenger/lib/core/network/socket_service.dart#L49) | A · تشغيل مباشر |
| `flutter_map` | ^8.4.0 | 8.4.0 | 8.4.0 | masari_passenger | رسم سطح الخريطة والعلامات | [ibb_interactive_map.dart:575](../../masari_passenger/lib/modules/home/widgets/ibb_interactive_map.dart#L575) | A · تشغيل مباشر |
| `latlong2` | ^0.10.1 | 0.10.1 | 0.10.1 | masari_passenger | بناء نقاط LatLng | [ibb_interactive_map.dart:149](../../masari_passenger/lib/modules/home/widgets/ibb_interactive_map.dart#L149) | A · تشغيل مباشر |
| `geolocator` | ^14.1.2 | 14.1.2 | 14.1.2 | masari_passenger | قراءة موقع النظام وإذنه | [passenger_ride_controller.dart:430](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L430) | B · تشغيل مباشر |
| `flutter_test` | sdk | 0.0.0 | SDK 3.41.8 | masari_passenger | اختبار الواجهة | [widget_test.dart:13](../../masari_passenger/test/widget_test.dart#L13) | A · اختبار مباشر |
| `flutter_lints` | ^6.0.0 | 6.0.0 | 6.0.0 | masari_passenger | قواعد التحليل الساكن | [analysis_options.yaml:10](../../masari_passenger/analysis_options.yaml#L10) | C · تطوير مباشر |
| `flutter` | sdk | 0.0.0 | SDK 3.41.8 | masari_driver | إطار الواجهة Material | [main.dart:9](../../masari_driver/lib/main.dart#L9) | A · تشغيل مباشر |
| `cupertino_icons` | ^1.0.8 | 1.0.9 | 1.0.9 | masari_driver | لا إحالة صريحة إلى CupertinoIcons في lib | [pubspec.yaml:36](../../masari_driver/pubspec.yaml#L36) | D · تشغيل مباشر |
| `get` | ^4.7.3 | 4.7.3 | 4.7.3 | masari_driver | حقن وتنقل وحالة GetX | [main.dart:8](../../masari_driver/lib/main.dart#L8) | A · تشغيل مباشر |
| `dio` | ^5.11.1 | 5.11.1 | 5.11.1 | masari_driver | طلبات HTTP واعتراضها | [dio_client.dart:9](../../masari_driver/lib/core/network/dio_client.dart#L9) | A · تشغيل مباشر |
| `geolocator` | ^14.1.2 | 14.1.2 | 14.1.2 | masari_driver | قراءة موقع النظام وإذنه | [driver_home_controller.dart:278](../../masari_driver/lib/modules/home/driver_home_controller.dart#L278) | B · تشغيل مباشر |
| `google_maps_flutter` | ^2.18.1 | 2.18.1 | 2.18.1 | masari_driver | لا استدعاء GoogleMap في lib | [pubspec.yaml:40](../../masari_driver/pubspec.yaml#L40) | D · تشغيل مباشر |
| `socket_io_client` | ^3.1.6 | 3.1.6 | 3.1.6 | masari_driver | الاتصال بالأحداث والغرف | [socket_service.dart:69](../../masari_driver/lib/core/network/socket_service.dart#L69) | A · تشغيل مباشر |
| `firebase_messaging` | ^17.0.1 | 17.0.1 | 17.0.1 | masari_driver | لم يثبت إعداد وتسليم FCM | [pubspec.yaml:42](../../masari_driver/pubspec.yaml#L42) | D · تشغيل مباشر |
| `shared_preferences` | ^2.5.6 | 2.5.6 | 2.5.6 | masari_driver | استعادة الرموز محليًا | [dio_client.dart:25](../../masari_driver/lib/core/network/dio_client.dart#L25) | A · تشغيل مباشر |
| `flutter_map` | ^8.4.0 | 8.4.0 | 8.4.0 | masari_driver | رسم سطح الخريطة والعلامات | [ibb_interactive_map.dart:555](../../masari_driver/lib/modules/home/widgets/ibb_interactive_map.dart#L555) | A · تشغيل مباشر |
| `latlong2` | ^0.10.1 | 0.10.1 | 0.10.1 | masari_driver | بناء نقاط LatLng | [ibb_interactive_map.dart:223](../../masari_driver/lib/modules/home/widgets/ibb_interactive_map.dart#L223) | A · تشغيل مباشر |
| `path_provider` | ^2.1.6 | 2.1.6 | 2.1.6 | masari_driver | دليل مؤقت لمزوّد بلاطات منفصل غير موصول بالخريطة | [tile_disk_cache_io.dart:11](../../masari_driver/lib/core/network/tile_disk_cache_io.dart#L11) | B · تشغيل مباشر |
| `file_selector` | ^1.1.0 | 1.1.0 | 1.1.0 | masari_driver | اختيار ملف الوثيقة | [driver_documents_screen.dart:347](../../masari_driver/lib/modules/profile/screens/driver_documents_screen.dart#L347) | A · تشغيل مباشر |
| `image_picker` | 1.2.4 | 1.2.4 | 1.2.4 | masari_driver | الصورة من المعرض أو الكاميرا | [driver_documents_screen.dart:355](../../masari_driver/lib/modules/profile/screens/driver_documents_screen.dart#L355) | A · تشغيل مباشر |
| `web` | ^1.1.1 | 1.1.1 | 1.1.1 | masari_driver | معاينة PDF في المتصفح | [document_pdf_preview_web.dart:21](../../masari_driver/lib/modules/profile/screens/document_pdf_preview_web.dart#L21) | B · تشغيل مباشر |
| `flutter_test` | sdk | 0.0.0 | SDK 3.41.8 | masari_driver | اختبار الواجهة | [widget_test.dart:9](../../masari_driver/test/widget_test.dart#L9) | A · اختبار مباشر |
| `flutter_lints` | ^6.0.0 | 6.0.0 | 6.0.0 | masari_driver | قواعد التحليل الساكن | [analysis_options.yaml:10](../../masari_driver/analysis_options.yaml#L10) | C · تطوير مباشر |

**ملاحظتان للبناء.** يستورد build.mjs حزمة postcss مباشرة وهي متاحة عبر شجرة اعتماد أخرى، لذا قد يفشل البناء إذا تغيّر ترتيب التثبيت. عميل Socket.IO للمتصفح يأتي من الخادم عبر [index.html:15](../../admin_dashboard/index.html#L15) ولا يعني وجوده اعتماد npm مباشرًا في اللوحة. [admin-browser.cjs:2](../../scripts/admin-browser.cjs#L2) يسمح بمسار بيئي لحزمة Puppeteer، لذلك لا تُنسب له تلقائيًا نسخة حزمة اختبار أخرى.

## 5. المقارنة بين الهاتفين

| التقنية | الراكب | السائق | المقفل | الاختلاف | الأثر |
|---|---|---|---|---|---|
| `flutter` | معلن A | معلن A | SDK | نفس القفل | لا فرق إصدار ظاهر |
| `cupertino_icons` | معلن D | معلن D | 1.0.9 | نفس القفل | لا فرق إصدار ظاهر |
| `get` | معلن A | معلن A | 4.7.3 | نفس القفل | لا فرق إصدار ظاهر |
| `dio` | معلن A | معلن A | 5.11.1 | نفس القفل | لا فرق إصدار ظاهر |
| `geolocator` | معلن B | معلن B | 14.1.2 | قراءة مقابل تدفق | اختلاف وتيرة الرصد |
| `google_maps_flutter` | — | معلن D | 2.18.1 | للسائق فقط | لا استدعاء GoogleMap في lib |
| `socket_io_client` | معلن A | معلن A | 3.1.6 | أحداث مختلفة | يلزم ثبات أسماء الأحداث وحقولها |
| `firebase_messaging` | — | معلن D | 17.0.1 | للسائق فقط | لم يثبت إعداد وتسليم FCM |
| `shared_preferences` | معلن A | معلن A | 2.5.6 | نفس القفل | لا فرق إصدار ظاهر |
| `flutter_map` | معلن A | معلن A | 8.4.0 | اختيار مقابل تتبع | لا فرق إصدار ظاهر |
| `latlong2` | معلن A | معلن A | 0.10.1 | نفس القفل | لا فرق إصدار ظاهر |
| `path_provider` | — | معلن B | 2.1.6 | للسائق فقط | دليل مؤقت لمزوّد بلاطات منفصل غير موصول بالخريطة |
| `file_selector` | — | معلن A | 1.1.0 | للسائق فقط | اختيار ملف الوثيقة |
| `image_picker` | — | معلن A | 1.2.4 | للسائق فقط | الصورة من المعرض أو الكاميرا |
| `web` | — | معلن B | 1.1.1 | للسائق فقط | معاينة PDF في المتصفح |
| `flutter_test` | معلن A | معلن A | SDK | نفس القفل | لا فرق إصدار ظاهر |
| `flutter_lints` | معلن C | معلن C | 6.0.0 | نفس القفل | لا فرق إصدار ظاهر |

يتفق الإصدار المقفل لجميع الحزم المباشرة المشتركة. اختلاف بروتوكول العميل عن رقم إصدار الخادم أمر متوقع بين نظامي الحزم. تقاس سلامة التكامل بتبادل الأحداث الفعلي واستعادة الحالة واختبارات العقد، ولا تكفي مقارنة الأرقام. اعتماد السائق وحده على مسار Kotlin للمعاينة يستدعي اختبارًا خاصًا بكل منصة.

## 6. مشاريع ونسخ مساندة منفصلة

| المسار | المباشر، المطلوب ← القفل | التصنيف بالنسبة للجذر |
|---|---|---|
| `fainul-masari/backend` | `bcryptjs ^3.0.3 → 3.0.3`، `cors ^2.8.6 → 2.8.6`، `dotenv ^18.0.10 → 18.0.10`، `express ^5.3.0 → 5.3.0`، `helmet ^8.3.0 → 8.3.0`، `jsonwebtoken ^9.0.3 → 9.0.3`، `pg ^8.23.1 → 8.23.1`، `socket.io ^4.8.3 → 4.8.4`، `nodemon ^3.1.14 → 3.1.14`، `socket.io-client ^4.8.4 → 4.8.4` | F · نسخة الخادم |
| `.masari-local-run/phase2/admin-before` | `react 18.3.1 → 18.3.1`، `react-dom 18.3.1 → 18.3.1`، `leaflet 1.9.4 → 1.9.4`، `chart.js 4.4.1 → 4.4.1`، `lucide 0.563.0 → 0.563.0`، `esbuild 0.25.12 → 0.25.12`، `tailwindcss 3.4.19 → 3.4.19` | F · نسخة لوحة ما قبل الدمج |
| `.masari-local-run/driver/backend` | `bcryptjs ^3.0.3 → 3.0.3`، `cors ^2.8.6 → 2.8.6`، `dotenv ^18.0.10 → 18.0.10`، `express ^5.3.0 → 5.3.0`، `helmet ^8.3.0 → 8.3.0`، `jsonwebtoken ^9.0.3 → 9.0.3`، `pg ^8.23.1 → 8.23.1`، `socket.io ^4.8.3 → 4.8.4`، `nodemon ^3.1.14 → 3.1.14`، `socket.io-client ^4.8.4 → 4.8.4` | F · نسخة الخادم |
| `.masari-local-run/driver/fainul-masari/backend` | `bcryptjs ^3.0.3 → 3.0.3`، `cors ^2.8.6 → 2.8.6`، `dotenv ^18.0.10 → 18.0.10`، `express ^5.3.0 → 5.3.0`، `helmet ^8.3.0 → 8.3.0`، `jsonwebtoken ^9.0.3 → 9.0.3`، `pg ^8.23.1 → 8.23.1`، `socket.io ^4.8.3 → 4.8.4`، `nodemon ^3.1.14 → 3.1.14`، `socket.io-client ^4.8.4 → 4.8.4` | F · نسخة الخادم |
| `.masari-local-run/driver/masari_driver` | `flutter sdk → 0.0.0`، `cupertino_icons ^1.0.8 → 1.0.9`، `get ^4.7.3 → 4.7.3`، `dio ^5.11.1 → 5.11.1`، `geolocator ^14.1.2 → 14.1.2`، `google_maps_flutter ^2.18.1 → 2.18.1`، `socket_io_client ^3.1.6 → 3.1.6`، `firebase_messaging ^17.0.1 → 17.0.1`، `shared_preferences ^2.5.6 → 2.5.6`، `flutter_map ^8.4.0 → 8.4.0`، `latlong2 ^0.10.1 → 0.10.1`، `path_provider ^2.1.6 → 2.1.6`، `flutter_test sdk → 0.0.0`، `flutter_lints ^6.0.0 → 6.0.0` | F · نسخة عمل إضافية |

تكرار الحزم في النسخ الجانبية لا يضاعف عدد تقنيات المنتج. فُحصت تعريفاتها وأقفالها دون اعتبار اكتمال تثبيتها أو نشرها. يستورد [دفتر التحليل](../../index.ipynb) في الخليتين 2 و4 matplotlib وnumpy وpandas وseaborn وscikit-learn، ويعرّف انحدارًا خطيًا وخط أنابيب بحدود متعددة وRidge لأسعار السيارات. لا يظهر عقد استدعاء له من التطبيقات أو الخادم ولا قفل Python يثبت إصداراتها. أداة phone.py تستخدم مكتبات Python القياسية.

## ملحق مستقل للتبعيات العابرة

حُذفت المفاتيح المباشرة من أقفال المشاريع الأربعة. كل زوج اسم ونسخة يمثّل إدخال قفل، ويُحفظ مسار node_modules الداخلي عند التكرار. تشمل الأقفال حزم منصات اختيارية، ولا تعني تثبيت كل منصة أو استخدامها. postcss مذكورة فوق لوجود استيراد صريح رغم موقعها في القفل.

### backend · 136 إدخالًا\n\n- `@socket.io/component-emitter@3.1.2`، `@types/cors@2.8.19`، `@types/node@26.6.6`، `@types/ws@8.18.2`، `accepts@2.0.0`، `anymatch@3.1.3`\n- `balanced-match@4.0.4`، `binary-extensions@2.3.0`، `body-parser@2.4.0`، `brace-expansion@5.0.12`، `braces@3.0.3`، `buffer-equal-constant-time@1.0.1`\n- `bytes@3.1.2`، `call-bind-apply-helpers@1.0.2`، `call-bound@1.0.4`، `chokidar@3.6.0`، `content-disposition@2.0.1`، `content-type@2.1.0`\n- `cookie@0.7.2`، `cookie-signature@1.2.2`، `debug@4.4.3`، `depd@2.0.0`، `dunder-proto@1.0.1`، `ecdsa-sig-formatter@1.0.11`\n- `ee-first@1.1.1`، `encodeurl@2.0.1`، `engine.io@6.6.11`، `engine.io-client@6.6.8`، `engine.io-parser@5.2.3`، `engine.io/node_modules/accepts@1.3.8`\n- `engine.io/node_modules/mime-db@1.52.0`، `engine.io/node_modules/mime-types@2.1.35`، `engine.io/node_modules/negotiator@0.6.3`، `es-define-property@1.0.1`، `es-errors@1.3.0`، `es-object-atoms@1.1.2`\n- `escape-html@1.0.3`، `etag@1.8.1`، `fill-range@7.1.1`، `finalhandler@2.1.1`، `forwarded@0.2.0`، `fresh@2.0.0`\n- `fsevents@2.3.3`، `function-bind@1.1.2`، `get-intrinsic@1.3.0`، `get-proto@1.0.1`، `glob-parent@5.1.2`، `gopd@1.2.0`\n- `has-flag@3.0.0`، `has-symbols@1.1.0`، `hasown@2.0.4`، `http-errors@2.0.1`، `iconv-lite@0.7.3`، `ignore-by-default@1.0.1`\n- `inherits@2.0.4`، `ipaddr.js@1.9.1`، `is-binary-path@2.1.0`، `is-extglob@2.1.1`، `is-glob@4.0.3`، `is-number@7.0.0`\n- `is-promise@4.0.0`، `jwa@2.0.1`، `jws@4.0.1`، `lodash.includes@4.3.0`، `lodash.isboolean@3.0.3`، `lodash.isinteger@4.0.4`\n- `lodash.isnumber@3.0.3`، `lodash.isplainobject@4.0.6`، `lodash.isstring@4.0.1`، `lodash.once@4.1.1`، `math-intrinsics@1.1.0`، `media-typer@1.1.1`\n- `merge-descriptors@2.0.0`، `mime-db@1.54.0`، `mime-types@3.0.2`، `minimatch@10.2.6`، `ms@2.1.3`، `negotiator@1.1.0`\n- `normalize-path@3.0.0`، `object-assign@4.1.1`، `object-inspect@1.13.4`، `on-finished@2.4.2`، `once@1.4.0`، `parseurl@1.3.3`\n- `path-to-regexp@8.4.2`، `pg-cloudflare@1.4.1`، `pg-connection-string@2.14.1`، `pg-int8@1.0.1`، `pg-pool@3.14.0`، `pg-protocol@1.16.1`\n- `pg-types@2.2.0`، `pgpass@1.0.5`، `picomatch@2.3.2`، `postgres-array@2.0.0`، `postgres-bytea@1.0.1`، `postgres-date@1.0.7`\n- `postgres-interval@1.2.0`، `proxy-addr@2.0.8`، `pstree.remy@1.1.8`، `qs@6.17.1`، `range-parser@1.3.0`، `raw-body@3.0.2`\n- `readdirp@3.6.0`، `router@2.2.0`، `safe-buffer@5.2.1`، `safer-buffer@2.1.2`، `semver@7.8.6`، `send@1.2.1`\n- `serve-static@2.2.1`، `setprototypeof@1.2.0`، `side-channel@1.1.1`، `side-channel-list@1.0.1`، `side-channel-map@1.0.1`، `side-channel-weakmap@1.0.2`\n- `simple-update-notifier@2.0.0`، `socket.io-adapter@2.5.8`، `socket.io-parser@4.2.7`، `socket.io/node_modules/accepts@1.3.8`، `socket.io/node_modules/mime-db@1.52.0`، `socket.io/node_modules/mime-types@2.1.35`\n- `socket.io/node_modules/negotiator@0.6.3`، `split2@4.2.0`، `statuses@2.0.2`، `supports-color@5.5.0`، `to-regex-range@5.0.1`، `toidentifier@1.0.1`\n- `touch@3.1.1`، `type-is@2.1.0`، `undefsafe@2.0.5`، `undici-types@8.9.0`، `unpipe@1.0.0`، `vary@1.1.2`\n- `wrappy@1.0.2`، `ws@8.21.3`، `xmlhttprequest-ssl@2.1.2`، `xtend@4.0.2`\n\n### admin_dashboard · 101 إدخالًا\n\n- `@alloc/quick-lru@5.3.0`، `@esbuild/aix-ppc64@0.25.12`، `@esbuild/android-arm@0.25.12`، `@esbuild/android-arm64@0.25.12`، `@esbuild/android-x64@0.25.12`، `@esbuild/darwin-arm64@0.25.12`\n- `@esbuild/darwin-x64@0.25.12`، `@esbuild/freebsd-arm64@0.25.12`، `@esbuild/freebsd-x64@0.25.12`، `@esbuild/linux-arm@0.25.12`، `@esbuild/linux-arm64@0.25.12`، `@esbuild/linux-ia32@0.25.12`\n- `@esbuild/linux-loong64@0.25.12`، `@esbuild/linux-mips64el@0.25.12`، `@esbuild/linux-ppc64@0.25.12`، `@esbuild/linux-riscv64@0.25.12`، `@esbuild/linux-s390x@0.25.12`، `@esbuild/linux-x64@0.25.12`\n- `@esbuild/netbsd-arm64@0.25.12`، `@esbuild/netbsd-x64@0.25.12`، `@esbuild/openbsd-arm64@0.25.12`، `@esbuild/openbsd-x64@0.25.12`، `@esbuild/openharmony-arm64@0.25.12`، `@esbuild/sunos-x64@0.25.12`\n- `@esbuild/win32-arm64@0.25.12`، `@esbuild/win32-ia32@0.25.12`، `@esbuild/win32-x64@0.25.12`، `@jridgewell/gen-mapping@0.3.13`، `@jridgewell/resolve-uri@3.1.3`، `@jridgewell/sourcemap-codec@1.6.0`\n- `@jridgewell/trace-mapping@0.3.31`، `@kurkle/color@0.3.4`، `@nodelib/fs.scandir@2.1.5`، `@nodelib/fs.stat@2.0.5`، `@nodelib/fs.walk@1.2.8`، `any-promise@1.3.0`\n- `anymatch@3.1.3`، `arg@5.0.2`، `binary-extensions@2.3.0`، `braces@3.0.3`، `camelcase-css@2.0.1`، `chokidar@3.6.0`\n- `chokidar/node_modules/glob-parent@5.1.2`، `commander@4.1.1`، `didyoumean@1.2.2`، `dlv@1.1.3`، `es-errors@1.3.0`، `fast-glob@3.3.3`\n- `fast-glob/node_modules/glob-parent@5.1.2`، `fastq@1.20.3`، `fill-range@7.1.1`، `fsevents@2.3.3`، `function-bind@1.1.2`، `glob-parent@6.0.2`\n- `hasown@2.0.4`، `is-binary-path@2.1.0`، `is-core-module@2.18.0`، `is-extglob@2.1.1`، `is-glob@4.0.3`، `is-number@7.0.0`\n- `jiti@1.21.7`، `js-tokens@4.0.0`، `lilconfig@3.1.5`، `lines-and-columns@1.2.4`، `loose-envify@1.4.0`، `merge2@1.4.1`\n- `micromatch@4.0.8`، `mz@2.7.0`، `nanoid@3.3.20`، `normalize-path@3.0.0`، `object-assign@4.1.1`، `object-hash@3.0.0`\n- `path-parse@1.0.7`، `picocolors@1.1.1`، `picomatch@2.3.2`، `pirates@4.0.7`، `postcss@8.5.33`، `postcss-import@15.1.0`\n- `postcss-js@4.1.0`، `postcss-load-config@6.0.1`، `postcss-nested@6.2.0`، `postcss-selector-parser@6.1.6`، `postcss-value-parser@4.2.0`، `queue-microtask@1.2.3`\n- `read-cache@1.0.2`، `readdirp@3.6.0`، `resolve@1.22.14`، `reusify@1.1.0`، `run-parallel@1.2.0`، `scheduler@0.23.2`\n- `source-map-js@1.2.4`، `sucrase@3.35.1`، `supports-preserve-symlinks-flag@1.0.0`، `thenify@3.3.1`، `thenify-all@1.6.0`، `tinyglobby@0.2.17`\n- `tinyglobby/node_modules/fdir@6.5.0`، `tinyglobby/node_modules/picomatch@4.0.7`، `to-regex-range@5.0.1`، `ts-interface-checker@0.1.13`، `util-deprecate@1.0.2`\n\n### masari_passenger · 89 إدخالًا\n\n- `archive@4.7.1`، `args@2.7.0`، `async@2.13.1`، `boolean_selector@2.1.2`، `characters@1.4.1`، `clock@1.1.2`\n- `code_assets@1.2.1`، `collection@1.19.1`، `crypto@3.0.8`، `dart_earcut@1.2.0`، `dart_polylabel2@1.0.0`، `dbus@0.7.15`\n- `dio_web_adapter@2.2.2`، `fake_async@1.3.3`، `ffi@2.2.0`، `ffi_leak_tracker@0.1.2`، `file@7.0.1`، `fixnum@1.1.1`\n- `flutter_web_plugins@0.0.0`، `geoclue@0.1.1`، `geolocator_android@5.2.1`، `geolocator_apple@2.4.3`، `geolocator_linux@0.2.6`، `geolocator_platform_interface@4.4.1`\n- `geolocator_web@4.1.4`، `geolocator_windows@0.2.5`، `gsettings@0.2.8`، `hooks@2.0.2`، `http@1.6.0`، `http_parser@4.1.2`\n- `intl@0.20.3`، `jni@1.2.1`، `jni_flutter@1.1.0`، `jni_util@1.0.0`، `leak_tracker@11.0.2`، `leak_tracker_flutter_testing@3.0.10`\n- `leak_tracker_testing@3.0.2`، `lints@6.1.0`، `logging@1.3.0`، `matcher@0.12.19`، `material_color_utilities@0.13.0`، `meta@1.17.0`\n- `mgrs_dart@3.0.0`، `mime@2.1.0`، `objective_c@9.5.0`، `package_config@3.0.0`، `package_info_plus@10.2.2`، `package_info_plus_platform_interface@4.1.0`\n- `path@1.9.1`، `path_provider@2.1.6`، `path_provider_android@2.3.1`، `path_provider_foundation@2.6.0`، `path_provider_linux@2.2.2`، `path_provider_platform_interface@2.1.3`\n- `path_provider_windows@2.3.0`، `petitparser@7.0.2`، `platform@3.1.6`، `plugin_platform_interface@2.1.8`، `posix@6.5.4`، `proj4dart@3.0.1`\n- `pub_semver@2.2.1`، `record_use@0.6.0`، `shared_preferences_android@2.4.23`، `shared_preferences_foundation@2.5.7`، `shared_preferences_linux@2.4.1`، `shared_preferences_platform_interface@2.4.2`\n- `shared_preferences_web@2.4.3`، `shared_preferences_windows@2.4.1`، `simple_sparse_list@0.1.4`، `sky_engine@0.0.0`، `socket_io_common@3.1.1`، `source_span@1.10.2`\n- `stack_trace@1.12.1`، `stream_channel@2.1.4`، `string_scanner@1.4.1`، `term_glyph@1.2.2`، `test_api@0.7.10`، `typed_data@1.4.0`\n- `unicode@1.1.9`، `uuid@4.6.0`، `vector_math@2.2.0`، `vm_service@15.4.0`، `web@1.1.1`، `web_socket@1.0.1`\n- `win32@6.4.0`، `wkt_parser@2.0.0`، `xdg_directories@1.1.0`، `xml@7.0.1`، `yaml@3.1.4`\n\n### masari_driver · 118 إدخالًا\n\n- `_flutterfire_internals@1.3.79`، `archive@4.7.1`، `args@2.7.0`، `async@2.13.1`، `boolean_selector@2.1.2`، `characters@1.4.1`\n- `clock@1.1.2`، `code_assets@1.2.1`، `collection@1.19.1`، `cross_file@0.3.5+5`، `crypto@3.0.8`، `csslib@1.0.2`\n- `dart_earcut@1.2.0`، `dart_polylabel2@1.0.0`، `dbus@0.7.15`، `dio_web_adapter@2.2.2`، `fake_async@1.3.3`، `ffi@2.2.0`\n- `ffi_leak_tracker@0.1.2`، `file@7.0.1`، `file_selector_android@0.5.2+6`، `file_selector_ios@0.5.3+6`، `file_selector_linux@0.9.4+1`، `file_selector_macos@0.9.5+1`\n- `file_selector_platform_interface@2.7.0`، `file_selector_web@0.9.5`، `file_selector_windows@0.9.3+6`، `firebase_core@5.1.0`، `firebase_core_platform_interface@8.1.1`، `firebase_core_web@4.1.0`\n- `firebase_messaging_platform_interface@4.11.1`، `firebase_messaging_web@4.3.1`، `fixnum@1.1.1`، `flutter_plugin_android_lifecycle@2.0.35`، `flutter_web_plugins@0.0.0`، `geoclue@0.1.1`\n- `geolocator_android@5.2.1`، `geolocator_apple@2.4.3`، `geolocator_linux@0.2.6`، `geolocator_platform_interface@4.4.1`، `geolocator_web@4.1.4`، `geolocator_windows@0.2.5`\n- `google_maps@8.3.0`، `google_maps_flutter_android@2.19.10`، `google_maps_flutter_ios@2.18.7`، `google_maps_flutter_platform_interface@2.17.0`، `google_maps_flutter_web@0.6.5`، `gsettings@0.2.8`\n- `hooks@2.0.2`، `html@0.15.7`، `http@1.6.0`، `http_parser@4.1.2`، `image_picker_android@0.8.13+17`، `image_picker_for_web@3.1.1`\n- `image_picker_ios@0.8.13+10`، `image_picker_linux@0.2.2`، `image_picker_macos@0.2.2+1`، `image_picker_platform_interface@2.11.2`، `image_picker_windows@0.2.2`، `intl@0.20.3`\n- `jni@1.2.1`، `jni_flutter@1.1.0`، `jni_util@1.0.0`، `leak_tracker@11.0.2`، `leak_tracker_flutter_testing@3.0.10`، `leak_tracker_testing@3.0.2`\n- `lints@6.1.0`، `logging@1.3.0`، `matcher@0.12.19`، `material_color_utilities@0.13.0`، `meta@1.17.0`، `mgrs_dart@3.0.0`\n- `mime@2.1.0`، `objective_c@9.5.0`، `package_config@3.0.0`، `package_info_plus@10.2.2`، `package_info_plus_platform_interface@4.1.0`، `path@1.9.1`\n- `path_provider_android@2.3.1`، `path_provider_foundation@2.6.0`، `path_provider_linux@2.2.2`، `path_provider_platform_interface@2.1.3`، `path_provider_windows@2.3.0`، `petitparser@7.0.2`\n- `platform@3.1.6`، `plugin_platform_interface@2.1.8`، `posix@6.5.4`، `proj4dart@3.0.1`، `pub_semver@2.2.1`، `record_use@0.6.0`\n- `sanitize_html@2.2.0`، `shared_preferences_android@2.4.23`، `shared_preferences_foundation@2.5.7`، `shared_preferences_linux@2.4.1`، `shared_preferences_platform_interface@2.4.2`، `shared_preferences_web@2.4.3`\n- `shared_preferences_windows@2.4.1`، `simple_sparse_list@0.1.4`، `sky_engine@0.0.0`، `socket_io_common@3.1.1`، `source_span@1.10.2`، `stack_trace@1.12.1`\n- `stream_channel@2.1.4`، `stream_transform@2.1.2`، `string_scanner@1.4.1`، `term_glyph@1.2.2`، `test_api@0.7.10`، `typed_data@1.4.0`\n- `unicode@1.1.9`، `uuid@4.6.0`، `vector_math@2.2.0`، `vm_service@15.4.0`، `web_socket@1.0.1`، `win32@6.4.0`\n- `wkt_parser@2.0.0`، `xdg_directories@1.1.0`، `xml@7.0.1`، `yaml@3.1.4`
