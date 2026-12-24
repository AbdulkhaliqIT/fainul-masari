# الأدوات والتقنيات المستخدمة في تطوير النظام

**Tools and Technologies Used in System Development**

## 1. مقدمة

طُوّر نظام «مساري» لدعم التنقل التشاركي في محافظة إب من خلال تطبيقين مستقلين للراكب والسائق ولوحة ويب للإدارة. تُرسل هذه الواجهات الطلبات إلى خادم مركزي يطبق قواعد العمل ويتصل بقاعدة علائقية. يتيح هذا التنظيم إسناد التفاعل مع المستخدم إلى الواجهة، وتوحيد التحقق من الصلاحيات واعتماد الرحلة واحتساب تكلفتها في الجانب المركزي.

## 2. لغات البرمجة

استُخدمت لغة دارت (Dart) لبرمجة تطبيقي الهاتف. وهي لغة ذات نظام أنواع تدعم العمليات غير المتزامنة، ما يلائم تحديث حالة الشاشة عند وصول نتائج البحث والتسعير أو تغير حالة الرحلة [1]. واستُخدمت جافاسكربت (JavaScript)، المعيارية ضمن ECMAScript، في الخادم ولوحة الإدارة. أتاحت اللغة معالجة طلبات الشبكة والأحداث وتمثيل البيانات المتبادلة في صورة كائنات [2]. ووُظفت لغة كوتلن (Kotlin) في جزء محدد من تطبيق السائق لربط واجهته بوظيفة أصلية لنظام Android تتولى معاينة الوثائق [3]. أما استعلام البيانات والبرمجة داخل محرك القاعدة فاستُخدمت لهما SQL وPL/pgSQL.

## 3. تقنيات تطوير تطبيقات الهواتف الذكية

اعتمد التطبيقان على إطار فلاتر (Flutter)، الذي يبني شجرة من عناصر واجهة قابلة للتركيب والتحديث [4]. أتاح ذلك تمثيل حالات متعاقبة مثل انتظار القبول ومتابعة السائق وإنهاء الرحلة ضمن بنية عرض مشتركة المفاهيم. بلغ إصدار بيئة التطوير المحلية Flutter 3.41.8 مع Dart 3.11.5. واستُخدمت مكتبة GetX بإصدار 4.7.3 لإدارة الحالة والتنقل وربط المتحكمات بالشاشات [5].

تولت مكتبة ديو (Dio) 5.11.1 إنشاء طلبات الشبكة وإضافة بيانات المصادقة ومعالجة الاستجابات [6]. وحُفظت بعض معلومات الجلسة باستخدام التفضيلات المحلية (Shared Preferences)، وهي آلية لحفظ أزواج المفاتيح والقيم [7]. ينبغي تمييز هذا التخزين عن مخازن الأسرار المشفرة. وفي تطبيق السائق انتقلت بايتات الوثيقة عبر قناة منصة (Platform Channel) إلى PdfRenderer في Android لإنتاج معاينة للصفحة الأولى، وهي وظيفة تتيح للسائق مراجعة المستند قبل الإرسال [8]، [9].

## 4. تقنيات تطوير واجهات الويب

بُنيت لوحة الإدارة بمكتبة رياكت (React) 18.3.1 التي تنظّم الواجهة في مكونات قابلة لإعادة الاستخدام [10]. وُظف امتداد JSX لوصف المكوّنات، واستخدمت HTML لبنية الصفحة وCSS لتنسيقها، مع فئات Tailwind CSS 3.4.19 لتكييف التخطيط مع عرض الشاشة واتجاه العربية [11]. جُمّعت مكونات اللوحة باستخدام esbuild 0.25.12، مع إبقاء وحدتي الاتصال والمصادقة في ملفين مستقلين [12]. واستُخدمت Chart.js 4.4.1 لتحويل نتائج الاستعلامات التجميعية إلى رسوم تساعد المدير على قراءة مؤشرات التشغيل [13].

## 5. تقنيات تطوير الخادم

استُخدمت بيئة نود (Node.js) لتشغيل جافاسكربت على الخادم، بما يلائم معالجة طلبات متعددة تتضمن انتظار الشبكة وقاعدة البيانات [14]. وجّه إطار إكسبريس (Express) 5.3.0 الطلبات إلى معالجات متخصصة، ومرّرها عبر وظائف وسيطة للتحقق من الهوية والمدخلات [15]. ثم نفّذت خدمات المجال عمليات التسجيل والتسعير والرحلات والرقابة. أُسند الاتصال بقاعدة البيانات إلى مكتبة node-postgres المعروفة باسم pg بإصدار 8.23.1، التي تتيح ربط قيم الاستعلام بمعلمات منفصلة عن نصه [16].

## 6. نظام إدارة قاعدة البيانات

استُخدم نظام بوستغرس (PostgreSQL) بإصدار 18.3 في قاعدة التطوير المفحوصة. مثّل النموذج العلائقي المستخدمين والمركبات وطلبات النقل والرحلات في جداول ترتبط بمفاتيح خارجية. تضمّن المخطط العام عند القياس 30 جدولًا أساسيًا و56 قيد مفتاح خارجي وعرضين. أتاح الفصل بين الطلب والرحلة تسجيل الطلب قبل إسناده، وربط رحلة واحدة على الأكثر بكل طلب.

استُخدمت لغة الاستعلامات المهيكلة (SQL) لتعريف البيانات واسترجاعها، واستُخدمت لغة PL/pgSQL الإجرائية لتنفيذ قواعد مرتبطة بتغير الصفوف. تفحص المحفزات (Triggers) صلاحية انتقال حالة الرحلة وتحدّث التوفر ورصيد الولاء عند اكتمالها. يدعم تنفيذ هذه القواعد داخل المعاملة اتساق العمليات المرتبطة حتى عند استقبال طلبات متزامنة [17]، [18].

## 7. تقنيات الخرائط والموقع الجغرافي

استُخدمت مكتبة flutter_map 8.4.0 في التطبيقين، ومكتبة ليفلت (Leaflet) 1.9.4 في لوحة الإدارة لعرض طبقات الخريطة والعلامات والخطوط [19]، [20]. ضُبطت طبقة الشوارع افتراضيًا على خدمة بلاطات OpenStreetMap. يتوقف ظهور صورها على توافر الاتصال بالمزود وشروط استخدام الخدمة [21]. وتعتمد قراءة موضع الجهاز على Geolocator 14.1.2 التي تتعامل مع خدمات الموقع وإذن المستخدم [22]. قد تستفيد هذه الخدمات من نظام تحديد المواقع العالمي (GPS) ومن مصادر أخرى وفق إمكانات الجهاز.

دُمجت في الخادم طلبات لخدمتي نوميناتيم (Nominatim) وفوتون (Photon) للبحث عن المعالم وتحويل الإحداثيات إلى عناوين مقروءة [23]، [24]. وتدعم معالم محلية استمرار بعض عمليات الاختيار عند تعذر الاستجابة الخارجية. حُسبت المسافة المباشرة بين إحداثيين وفق صيغة هافرسين (Haversine) على نموذج كروي للأرض. واستُخدمت سرعة مرجعية لتقدير المدة. لا يتضمن هذا التقدير تحليل شبكة الشوارع أو تأثير الازدحام، ولذلك قد تختلف القيمة عن مسافة الطريق وزمن اجتيازه.

## 8. تقنيات الاتصال وتبادل البيانات

نُظّمت واجهة الخادم حول موارد وعمليات HTTP وفق أسلوب REST، واستخدم تنسيق جيسون (JSON) لتمثيل معظم الطلبات والاستجابات [25]، [26]. تتصل لوحة الإدارة عبر واجهة الجلب (Fetch API) في المتصفح [27]. يتيح توحيد العقد بين الواجهات الرجوع إلى الحالة المسجلة للطلب أو الرحلة بعد انقطاع الاتصال. يُنقل المرفق من تطبيق السائق بترميز Base64 داخل طلب JSON، ثم تُستعاد البايتات وتُفحص قبل تخزينها. وتُعاد البيانات الثنائية عند طلب المرفق من حساب مخوّل.

## 9. تقنيات التتبع اللحظي

استُخدمت مكتبة Socket.IO 4.8.4 على الخادم لإرسال أحداث ثنائية الاتجاه، مع عميل socket_io_client 3.1.6 في تطبيقي Flutter [28]. تنظّم الغرف مستلمي التحديثات حسب الحساب أو الرحلة أو صلاحية المتابعة. يرسل السائق إحداثيات مؤرخة، ويقارن الخادم زمن الرصد بالقيمة المسجلة، ويفصل بين آخر موقع معروف وعينات مسار الرحلة. يستقبل الراكب المسافة المتبقية والتنبيهات المرتبطة بمرحلة الرحلة. يحد هذا الفصل من الحاجة إلى إعادة طلب تفاصيل الرحلة كاملة عند كل تغير في موضع المركبة.

## 10. تقنيات الأمان والتحكم بالصلاحيات

استُخدمت خوارزمية bcrypt من خلال مكتبة bcryptjs لاشتقاق تجزئة كلمة المرور والتحقق منها عند الدخول [29]. وأصدر الخادم رموز وصول وتحديث وفق بنية JSON Web Token ‏(JWT). يتيح التحقق من التوقيع كشف التعديل في الرمز، وتحدد مدة الصلاحية نطاق قبوله زمنيًا. لا يوفر التوقيع بمفرده سرية المحتوى [30]. واعتمد التفويض على أدوار الحساب وصلاحياته وعلاقته بالمورد، مثل اشتراط أن يكون مشترك التتبع طرفًا في الرحلة أو مخوّلًا إداريًا. وحُفظت إجراءات إدارية في سجل تدقيق لدعم تتبع القرارات.

## 11. أدوات تطوير البرمجيات

استُخدمت أدوات إدارة الحزم npm وDart Pub لوصف متطلبات المشاريع الفرعية وتثبيت شجرة الإصدارات في ملفات القفل. يُستفاد من ملف القفل في تمييز النسخة المحلولة عن النطاق المسموح به [31]. واستُخدمت أدوات Flutter وGradle وAndroid SDK لبناء حزم Android التجريبية، مع ضبط هدف ترجمة Java على الإصدار 17 [32]. يمثّل توثيق هذه الإعدادات أساسًا لإعادة إعداد بيئة مشابهة.

## 12. أدوات الاختبار والتحقق

اعتمدت اختبارات الخادم على مشغل الاختبارات المضمّن في Node.js للتحقق من الدوال والاستجابات وتكاملها مع PostgreSQL [33]. واستُخدمت أدوات اختبار Flutter لفحص المنطق وبناء الشاشات، ومنها مسار الدخول عند غياب جلسة محفوظة [34]. وتضمنت أدوات التحقق من الويب سكربتات تعتمد على Puppeteer للتحكم في المتصفح [35]. فرّقت عملية التقييم بين الاختبارات البرمجية وتجارب المتصفح ومحاكي Android. يتطلب قياس دقة الموقع أثناء حركة فعلية سجلًا ميدانيًا مستقلًا.

## 13. أدوات إدارة الإصدارات

استُخدم نظام جِت (Git) لتتبع تغيّر الملفات وتنظيم الفروع ودمج التعديلات. ارتبط المستودع بوجهة على GitHub، وهي منصة لاستضافة المستودعات والتعاون على الشيفرة [36]، [37]. يحدد رقم الالتزام نقطة مرجعية، ويكملها وصف التغييرات المحلية عند توثيق نسخة لم تُودع جميع تعديلاتها بعد.

## 14. أدوات توثيق النظام

استُخدمت مواصفة OpenAPI 3.0.3 لوصف جانب من عمليات واجهة الخادم، وهُيّئت Swagger UI لعرض هذا الوصف في المتصفح [38]، [39]. وتدعم ملفات ماركداون (Markdown) تنظيم تقارير التنفيذ والأدلة [40]. واستُخدمت ميرميد (Mermaid) في ملاحق هذا التدقيق لتمثيل العلاقة بين التطبيقات وتسلسل الرحلة وتدفق الموقع برسوم معرفة نصيًا [41].

## 15. ملخص البيئة التقنية

تتكامل واجهتا Flutter ولوحة React مع خادم Node.js وExpress عبر طلبات HTTP وأحداث Socket.IO. تتولى PostgreSQL حفظ البيانات وتطبيق قيود الاتساق، وتُستخدم الخدمات المكانية لتسمية المواقع وعرضها. ويستند قرار إتاحة الطلب وقبوله إلى قواعد محددة تشمل حالة السائق وفئة المركبة وصلاحية الطلب. وتجمع الأجرة بين حد أدنى وأساس وتكلفتَي المسافة والزمن ومعامل الذروة. تصف هذه الآليات نظامًا قائمًا على قواعد حسابية وانتقالات حالات محددة.

## المراجع التقنية

[1] Dart, “Dart overview,” [Online]. Available: [https://dart.dev/overview](https://dart.dev/overview). Accessed: Dec. 24, 2026.

[2] Ecma International, “ECMAScript Language Specification,” [Online]. Available: [https://tc39.es/ecma262/](https://tc39.es/ecma262/). Accessed: Dec. 24, 2026.

[3] Kotlin, “Kotlin for Android,” [Online]. Available: [https://kotlinlang.org/docs/android-overview.html](https://kotlinlang.org/docs/android-overview.html). Accessed: Dec. 24, 2026.

[4] Flutter, “Flutter architectural overview,” [Online]. Available: [https://docs.flutter.dev/resources/architectural-overview](https://docs.flutter.dev/resources/architectural-overview). Accessed: Dec. 24, 2026.

[5] pub.dev, “get,” [Online]. Available: [https://pub.dev/packages/get](https://pub.dev/packages/get). Accessed: Dec. 24, 2026.

[6] pub.dev, “dio,” [Online]. Available: [https://pub.dev/packages/dio](https://pub.dev/packages/dio). Accessed: Dec. 24, 2026.

[7] pub.dev, “shared_preferences,” [Online]. Available: [https://pub.dev/packages/shared_preferences](https://pub.dev/packages/shared_preferences). Accessed: Dec. 24, 2026.

[8] Flutter, “Write platform-specific code with platform channels,” [Online]. Available: [https://docs.flutter.dev/platform-integration/platform-channels](https://docs.flutter.dev/platform-integration/platform-channels). Accessed: Dec. 24, 2026.

[9] Android Developers, “PdfRenderer,” [Online]. Available: [https://developer.android.com/reference/android/graphics/pdf/PdfRenderer](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer). Accessed: Dec. 24, 2026.

[10] React, “Quick Start,” [Online]. Available: [https://react.dev/learn](https://react.dev/learn). Accessed: Dec. 24, 2026.

[11] Tailwind CSS, “Installation, v3,” [Online]. Available: [https://v3.tailwindcss.com/docs/installation](https://v3.tailwindcss.com/docs/installation). Accessed: Dec. 24, 2026.

[12] esbuild, “esbuild,” [Online]. Available: [https://esbuild.github.io/](https://esbuild.github.io/). Accessed: Dec. 24, 2026.

[13] Chart.js, “Chart.js documentation,” [Online]. Available: [https://www.chartjs.org/docs/latest/](https://www.chartjs.org/docs/latest/). Accessed: Dec. 24, 2026.

[14] Node.js, “Introduction to Node.js,” [Online]. Available: [https://nodejs.org/en/learn/getting-started/introduction-to-nodejs](https://nodejs.org/en/learn/getting-started/introduction-to-nodejs). Accessed: Dec. 24, 2026.

[15] Express, “Routing,” [Online]. Available: [https://expressjs.com/en/guide/routing.html](https://expressjs.com/en/guide/routing.html). Accessed: Dec. 24, 2026.

[16] node-postgres, “Queries,” [Online]. Available: [https://node-postgres.com/features/queries](https://node-postgres.com/features/queries). Accessed: Dec. 24, 2026.

[17] PostgreSQL, “PostgreSQL 18 Documentation, Chapter 37. Triggers,” [Online]. Available: [https://www.postgresql.org/docs/18/triggers.html](https://www.postgresql.org/docs/18/triggers.html). Accessed: Dec. 24, 2026.

[18] PostgreSQL, “PostgreSQL 18 Documentation, Chapter 41. PL/pgSQL,” [Online]. Available: [https://www.postgresql.org/docs/18/plpgsql.html](https://www.postgresql.org/docs/18/plpgsql.html). Accessed: Dec. 24, 2026.

[19] flutter_map, “flutter_map documentation,” [Online]. Available: [https://docs.fleaflet.dev/](https://docs.fleaflet.dev/). Accessed: Dec. 24, 2026.

[20] Leaflet, “Leaflet API reference,” [Online]. Available: [https://leafletjs.com/reference.html](https://leafletjs.com/reference.html). Accessed: Dec. 24, 2026.

[21] OpenStreetMap Foundation, “Tile Usage Policy,” [Online]. Available: [https://operations.osmfoundation.org/policies/tiles/](https://operations.osmfoundation.org/policies/tiles/). Accessed: Dec. 24, 2026.

[22] pub.dev, “geolocator,” [Online]. Available: [https://pub.dev/packages/geolocator](https://pub.dev/packages/geolocator). Accessed: Dec. 24, 2026.

[23] Nominatim, “Reverse,” [Online]. Available: [https://nominatim.org/release-docs/latest/api/Reverse/](https://nominatim.org/release-docs/latest/api/Reverse/). Accessed: Dec. 24, 2026.

[24] komoot, “Photon,” [Online]. Available: [https://github.com/komoot/photon](https://github.com/komoot/photon). Accessed: Dec. 24, 2026.

[25] RFC Editor, “RFC 9110, HTTP Semantics,” [Online]. Available: [https://www.rfc-editor.org/rfc/rfc9110](https://www.rfc-editor.org/rfc/rfc9110). Accessed: Dec. 24, 2026.

[26] RFC Editor, “RFC 8259, The JavaScript Object Notation (JSON) Data Interchange Format,” [Online]. Available: [https://www.rfc-editor.org/rfc/rfc8259](https://www.rfc-editor.org/rfc/rfc8259). Accessed: Dec. 24, 2026.

[27] MDN Web Docs, “Fetch API,” [Online]. Available: [https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API). Accessed: Dec. 24, 2026.

[28] Socket.IO, “Introduction,” [Online]. Available: [https://socket.io/docs/v4/](https://socket.io/docs/v4/). Accessed: Dec. 24, 2026.

[29] bcrypt.js, “bcrypt.js,” [Online]. Available: [https://github.com/dcodeIO/bcrypt.js](https://github.com/dcodeIO/bcrypt.js). Accessed: Dec. 24, 2026.

[30] RFC Editor, “RFC 7519, JSON Web Token (JWT),” [Online]. Available: [https://www.rfc-editor.org/rfc/rfc7519](https://www.rfc-editor.org/rfc/rfc7519). Accessed: Dec. 24, 2026.

[31] npm Docs, “package-lock.json,” [Online]. Available: [https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json](https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json). Accessed: Dec. 24, 2026.

[32] Flutter, “Build and release an Android app,” [Online]. Available: [https://docs.flutter.dev/deployment/android](https://docs.flutter.dev/deployment/android). Accessed: Dec. 24, 2026.

[33] Node.js, “Test runner,” [Online]. Available: [https://nodejs.org/api/test.html](https://nodejs.org/api/test.html). Accessed: Dec. 24, 2026.

[34] Flutter, “Testing Flutter apps,” [Online]. Available: [https://docs.flutter.dev/testing/overview](https://docs.flutter.dev/testing/overview). Accessed: Dec. 24, 2026.

[35] Puppeteer, “Puppeteer,” [Online]. Available: [https://pptr.dev/](https://pptr.dev/). Accessed: Dec. 24, 2026.

[36] Git, “About Version Control,” [Online]. Available: [https://git-scm.com/book/en/v2/Getting-Started-About-Version-Control](https://git-scm.com/book/en/v2/Getting-Started-About-Version-Control). Accessed: Dec. 24, 2026.

[37] GitHub Docs, “What is GitHub?,” [Online]. Available: [https://docs.github.com/en/get-started/start-your-journey/about-github-and-git](https://docs.github.com/en/get-started/start-your-journey/about-github-and-git). Accessed: Dec. 24, 2026.

[38] OpenAPI Initiative, “OpenAPI Specification v3.0.3,” [Online]. Available: [https://spec.openapis.org/oas/v3.0.3.html](https://spec.openapis.org/oas/v3.0.3.html). Accessed: Dec. 24, 2026.

[39] Swagger, “Swagger UI,” [Online]. Available: [https://swagger.io/tools/swagger-ui/](https://swagger.io/tools/swagger-ui/). Accessed: Dec. 24, 2026.

[40] CommonMark, “CommonMark Spec,” [Online]. Available: [https://spec.commonmark.org/](https://spec.commonmark.org/). Accessed: Dec. 24, 2026.

[41] Mermaid, “Quickstart,” [Online]. Available: [https://mermaid.js.org/intro/](https://mermaid.js.org/intro/). Accessed: Dec. 24, 2026.

## ملحق تحقق للمراجع الأكاديمية خارج نص الفصل

المراجع السابقة لتعريف التقنيات. يستند إسنادها إلى مساري وإصداراتها إلى ملفات المشروع. يربط [جرد الحزم](MASARI_TECHNOLOGY_INVENTORY_AR.md) كل نسخة بمصدرها، ويفصل [تقرير المطابقة](MASARI_RESEARCH_IMPLEMENTATION_COMPARISON_AR.md) ما يحتاج تحريرًا في البحث.

| الفقرات | أمثلة من التنفيذ |
|---|---|
| 2–4 | [main.dart:9](../../masari_driver/lib/main.dart#L9)، [MainActivity.kt:34](../../masari_driver/android/app/src/main/kotlin/com/example/masari_driver/MainActivity.kt#L34)، [main.jsx:93](../../admin_dashboard/src/main.jsx#L93)، [build.mjs:12](../../admin_dashboard/build.mjs#L12) |
| 5–6 | [server.js:12](../../backend/server.js#L12)، [db.js:61](../../backend/src/config/db.js#L61)، [schema.sql:745](../../database/schema.sql#L745)، [قياس الكتالوج المحلي](MASARI_DATABASE_TECHNOLOGIES_AR.md) |
| 7–9 | [geo.routes.js:227](../../backend/src/routes/geo.routes.js#L227)، [geo.js:17](../../backend/src/utils/geo.js#L17)، [tracking.socket.js:253](../../backend/src/sockets/tracking.socket.js#L253)، [api.js:43](../../admin_dashboard/js/api.js#L43) |
| 10–12 | [password.js:10](../../backend/src/utils/password.js#L10)، [jwt.js:109](../../backend/src/utils/jwt.js#L109)، [auth.middleware.js:40](../../backend/src/middlewares/auth.middleware.js#L40)، [e2e.openapi.test.js:184](../../backend/tests/e2e.openapi.test.js#L184)، [admin-browser.cjs:2](../../scripts/admin-browser.cjs#L2) |
| 13–15 | [سجل Git والمنهج](MASARI_COMPLETE_TECHNOLOGY_AUDIT_AR.md)، [openapi.spec.js:150](../../backend/src/docs/openapi.spec.js#L150)، [docs.routes.js:88](../../backend/src/routes/docs.routes.js#L88)، [المخططات](MASARI_SOFTWARE_ARCHITECTURE_AR.md) |
