# اتساق وثائق التخرج مع تنفيذ مساري

[الفهرس](README.md) · مراجعة مصدرية في 24 ديسمبر 2026 · لم تتغير الوثائق الأصلية

## 1. تحديد النسخة ومجال الاستدلال

لم يُعثر على ملف بالاسم الحرفي The End project.pdf. استُخدمت [وثيقة مشروع التخرج العربية المتاحة](../../مشروع%20التخرج%20اخر%20اصدار212.pdf)، وعدد صفحاتها 34 في ترتيب PDF. رقم العمود الأول **ترتيب الملف بدءًا من 1**، وبين قوسين الرقم المطبوع عند ظهوره. استُخرج النص من جميع الصفحات، مع التركيز على الأهداف والحدود والمنهجية والأدوات وجداول المتطلبات ووصف المخططات. لا تحتوي الصفحتان 3 و10 على تدفق محتوى أو تعليقات PDF، وأعطى الاستخراج من 1 و11 مسافات وفواصل أسطر فقط. اقتصرت مقارنة الصفحات على النص، ولذلك لا يثبت البحث غياب تسمية داخل صورة. تظهر أرقام بعض العناوين بترتيب معكوس عند استخراج النص العربي. لا تُنسب تسمية ASP.NET إلى صفحة لم تذكرها صراحة.

وقورنت [نسخة جداول Word النهائية](../../Masary_Database_Tables_Final.docx) و[نسخة الجداول المنقحة v2](../../Masary_Database_Tables_Updated_v2.docx) بكتالوج التطوير. تتطابق بصمات النسخ المناظرة في مجلدات العمل الجانبية مع أصولها، لذلك لم تُحسب مراجع مستقلة. ملفات test-document.pdf مرفقات تجريبية. اعتمدت أرقام **الجداول** الثابتة في Word لا ترقيم صفحات متغير بتخطيط الطباعة. يصف «مطابق» توافق التقنية أو الوظيفة في النطاق المذكور فقط.

## 2. المصفوفة الأكاديمية

| الصفحة | المذكور أو المقصود | المثبت في النسخة | المطابقة | التصحيح المقترح | الدليل |
|---|---|---|---|---|---|
| 5 (2) | المطابقة مع أقرب وسيلة متاحة | ترشيح وفرز ثم قبول تنافسي، مسارات البحث تختلف | مطابق جزئيًا | وصف قائمة مؤهلين وفرز بالمسافة مع قبول ذري، وحذف ضمان الأقرب دائمًا. | [ride.service.js:421](../../backend/src/services/ride.service.js#L421) و461 و706 |
| 5 (2)، 15 (8) | المسافة والزمن من Google Maps API | Haversine وسرعة مرجعية ودالة SQL | غير مطابق | استبدال Google في معادلة التسعير بمسافة مباشرة مع بيان حدود الزمن. | [geo.js:39](../../backend/src/utils/geo.js#L39)، [pricing.service.js:335](../../backend/src/services/pricing.service.js#L335) |
| 5 (2)، 24 (15) | مشاركة المسار الحي مع ذوي الراكب | تتبّع للأطراف والمدير، لا رابط مشاركة خارجي مؤقت ظاهر | مذكور وغير منفذ | فصل المتابعة الداخلية عن مشاركة الغير وإبقاء الأخيرة ضمن المقترحات. | [tracking.socket.js:72](../../backend/src/sockets/tracking.socket.js#L72)، [MASARI_PHASE2_POST_MERGE_INTEGRATION_AR.md:240](../../documentation/MASARI_PHASE2_POST_MERGE_INTEGRATION_AR.md#L240) |
| 7 (4) | تطبيق Android حصري | مشروعا Flutter، بناء Android وتجارب ويب أيضًا | مطابق جزئيًا | ذكر Android هدفًا، وFlutter Web بيئة تحقق، وتجنب إثبات iOS من القالب. | [MASARI_PHASE3_DRIVER_ONBOARDING_AR.md:147](../../documentation/MASARI_PHASE3_DRIVER_ONBOARDING_AR.md#L147) |
| 7 (4)، 15 (8) | برنامج إدارة مكتبي Windows بلغة C# و.NET | React وJSX وJavaScript في المتصفح | غير مطابق | تعديل الحدود والفصل النظري ومخطط النشر إلى لوحة ويب يقدمها Express. | [main.jsx:93](../../admin_dashboard/src/main.jsx#L93)، [app.js:49](../../backend/src/app.js#L49) |
| 7 (4) | Agile ودورات قصيرة | تقارير مراحل وتاريخ دمج، دون سجل كامل للدورات | تعذر التحقق | ذكرها منهجية معلنة وربطها بأدلة التخطيط والمراجعة عند توافرها. | [MASARI_ADMIN_INTEGRATION_RECOVERY_AR.md:5](../../documentation/MASARI_ADMIN_INTEGRATION_RECOVERY_AR.md#L5)، [سجل Git](MASARI_COMPLETE_TECHNOLOGY_AUDIT_AR.md) |
| 14 (7) | Flutter وGetX وDio | استدعاءات في التطبيقين | مطابق | إضافة Dart وتحديد وظيفة كل مكتبة، وفصل عميل HTTP عن تأمين النقل. | [main.dart:18](../../masari_passenger/lib/main.dart#L18)، [dio_client.dart:9](../../masari_driver/lib/core/network/dio_client.dart#L9) |
| 14 (7) | الاعتماد الكلي على WebSockets | Socket.IO مع websocket وpolling وREST احتياطي | مطابق جزئيًا | تمييز بروتوكول الأحداث عن وسيلة النقل وعن السحب الدوري. | [socket_service.dart:62](../../masari_driver/lib/core/network/socket_service.dart#L62)، [driver_home_controller.dart:208](../../masari_driver/lib/modules/home/driver_home_controller.dart#L208) |
| 15 (8) | MySQL وPostgreSQL كقاعدتين مستخدمتين | قاعدة اتصال pg وPostgreSQL 18.3، وملفات MySQL أقدم | مطابق جزئيًا | اعتماد PostgreSQL في وصف التشغيل، ونقل MySQL إلى تاريخ البدائل. | [db.js:1](../../backend/src/config/db.js#L1)، [كتالوج الخادم](MASARI_DATABASE_TECHNOLOGIES_AR.md) |
| 15 (8) | Lucidchart وDraw.io وFigma | مذكورة في البحث، لا ملف مصدر تصميم يثبت الأداة | تعذر التحقق | وصف المخططات المعروضة دون نسبة برنامج الرسم إلا بملف أو سجل عمل. | [فقرة أدوات التصميم](../../مشروع%20التخرج%20اخر%20اصدار212.pdf) |
| 15 (8) | Git وGitHub في فقرتين | مستودع وفروع وسجل ووجهة بعيدة مرتبطة بـGitHub | مطابق | دمج الفقرتين، دون افتراض اعتماد إجراءات GitHub Actions. | [بيانات Git](MASARI_COMPLETE_TECHNOLOGY_AUDIT_AR.md) |
| 16 (9) | Jira وTrello | لا سجل لوحة مهام مرفق | تعذر التحقق | تجنب الجزم بممارستهما اعتمادًا على وصف Agile. | [فقرة إدارة المشروع](../../مشروع%20التخرج%20اخر%20اصدار212.pdf) |
| 16 (9) | Node.js وExpress وواجهات REST | الخادم المركزي يشغّل الثلاثة | مطابق | إضافة خدمة لوحة المدير والغرف والاتصال بقاعدة البيانات. | [server.js:12](../../backend/server.js#L12)، [app.js:65](../../backend/src/app.js#L65) |
| 16 (9)، 25 (16) | Firebase Cloud Messaging خدمة دفع أساسية | تبعية سائق فقط، تنبيهات محفوظة وأحداث جلسات | مذكور وغير منفذ | حذف FCM من وصف التشغيل ومخطط السياق الحالي. توضيح حدود الإشعار عند إغلاق التطبيق. | [pubspec.yaml:42](../../masari_driver/pubspec.yaml#L42)، [system.service.js:537](../../backend/src/services/system.service.js#L537) |
| 16 (9) | Postman في ضمان الجودة | اختبارات node:test وFlutter وسكربتات متصفح | تعذر التحقق | إرفاق مجموعة Postman أو اعتماد أدوات الاختبار ذات الشواهد. | [e2e.openapi.test.js:1](../../backend/tests/e2e.openapi.test.js#L1)، [admin-browser.cjs:2](../../scripts/admin-browser.cjs#L2) |
| 19 (12) | الولاء والمفقودات ولوحة الرقابة | قواعد اكتساب واستبدال وبلاغ مرتبط برحلة وتقارير | مطابق | الإبقاء عليها وتحديد الفرق بين نقاط الولاء والمدفوعات. | [schema.sql:813](../../database/schema.sql#L813) و941، [lost_items_screen.dart:278](../../masari_passenger/lib/modules/support/screens/lost_items_screen.dart#L278) |
| 23 (14) | التسجيل والدخول وأرقام الطوارئ | خدمة هوية وملف راكب ودليل منفصل لجهات الاتصال | مطابق | بيان مساري ملف الراكب وجدول emergency_contacts. | [user.service.js:57](../../backend/src/services/user.service.js#L57)، [safety.routes.js:96](../../backend/src/routes/safety.routes.js#L96) |
| 24 (15) | FR-A06 وFR-P04، إدارة خط وحجز مقعد باص | إدارة خطوط واختيار فئة مركبة، دون حجز مقعد على خط | مطابق جزئيًا | عدم مساواة إدارة الخطوط بمخزون المقاعد والحجز الجماعي. | [adminOperations.routes.js:37](../../backend/src/routes/adminOperations.routes.js#L37)، [schema.sql:275](../../database/schema.sql#L275) |
| 24 (15) | FR-D09 وFR-D10، رفض الطلب والإرشاد الملاحي | قبول مثبت، لا قرار رفض مستقل في سجل المسارات ولا توجيه شوارع | مطابق جزئيًا | تمييز تجاهل العرض وإلغاء رحلة عن رفض موثق. وصف خطوط اتجاه تقريبية. | [rideMobile.routes.js:27](../../backend/src/routes/rideMobile.routes.js#L27)، [ride.service.js:472](../../backend/src/services/ride.service.js#L472) |
| 24 (15) | FR-D13 وإنهاء الرحلة والتحصيل | تثبيت أجرة وحقل دفع نقدي | مطابق جزئيًا | تجنب وصف بوابة دفع أو إثبات قبض مالي أو تحويل محافظ. | [schema.sql:321](../../database/schema.sql#L321)، [driverExtras.service.js:182](../../backend/src/services/driverExtras.service.js#L182) |
| 24 (15) | FR-D17، مشكلة أو مفقود من السائق | شاشة شكوى سائق وواجهة مفقودات للراكب | مطابق جزئيًا | تحديد المستخدم الذي يمكنه الإبلاغ من الشاشة وتجنب تعميمها على الطرفين. | [support_complaints_screen.dart:60](../../masari_driver/lib/modules/support/screens/support_complaints_screen.dart#L60)، [lost_items_screen.dart:278](../../masari_passenger/lib/modules/support/screens/lost_items_screen.dart#L278) |
| 24 (15) | FR-A18 إلى A20 وFR-P11 إلى P14 | تقييمات وتقارير وتدقيق وشكاوى ومفقودات وولاء | مطابق | تسمية CSV للتصدير وتحديد إحصاءات الرحلات ومصدرها. | [report.routes.js:41](../../backend/src/routes/report.routes.js#L41)، [system.jsx:42](../../admin_dashboard/src/system.jsx#L42)، [passenger_wallet_screen.dart:32](../../masari_passenger/lib/modules/wallet/screens/passenger_wallet_screen.dart#L32) |
| 25 (16) | الاعتمادية والأداء والخصوصية | قيود ومعاملات وفلترة ملكية واختبارات وظيفية، دون قياس إنتاجي | مطابق جزئيًا | تحويل الأهداف إلى مؤشرات قياس وتجنب ضمان زمن أو حماية مطلقة. | [auth.middleware.js:40](../../backend/src/middlewares/auth.middleware.js#L40)، [driverExtras.service.js:355](../../backend/src/services/driverExtras.service.js#L355) |
| 25 (16)، 26–34 | سياق الخدمات الخارجية ومخططات التدفق وحالات الاستخدام | بلاطات OSM وبحث Nominatim وPhoton وقناة داخلية للأحداث | غير مطابق | تصحيح وصف حدود السياق ومراجعة أسهم الخرائط والإشعارات في الرسوم قبل تسليمها. | [مخططات التنفيذ](MASARI_SOFTWARE_ARCHITECTURE_AR.md)، [geo.routes.js:310](../../backend/src/routes/geo.routes.js#L310) |
| غير وارد في جرد ص14–16 | طبقة الويب الفعلية | React وJSX وTailwind وesbuild وLeaflet وChart.js | منفذ وغير مذكور | إضافة قسم ويب وإزالة وصف سطح المكتب. | [build.mjs:9](../../admin_dashboard/build.mjs#L9)، [dashboard.jsx:21](../../admin_dashboard/src/dashboard.jsx#L21) |
| غير وارد في جرد ص14–16 | التخزين والأمان والعقود | pg وPL/pgSQL وJWT وbcryptjs وOpenAPI وSocket.IO | منفذ وغير مذكور | إضافة دور كل تقنية ومكان فرضها. | [جرد الإصدار والاستدعاء](MASARI_TECHNOLOGY_INVENTORY_AR.md) |
| غير وارد في جرد ص14–16 | الموقع والمستندات | Geolocator وflutter_map وPdfRenderer وBYTEA | منفذ وغير مذكور | وصف قراءة الموقع ومعاينة الملف وفصلها عن التخزين. | [MainActivity.kt:34](../../masari_driver/android/app/src/main/kotlin/com/example/masari_driver/MainActivity.kt#L34)، [20261202_driver_document_attachments.sql:6](../../database/migrations/20261202_driver_document_attachments.sql#L6) |

## 3. مطابقة قاموسي البيانات

يحمل كل ملف Word عناوين 27 جدولًا، من 3.2 إلى 3.28. لا يساوي الفرق بين 27 و30 ثلاثة جداول مضافة ببساطة. انقسمت مفاهيم، واختفت أخرى، وتغيرت أسماء ومفاتيح. يقارن الجدول الوظائف والتصميم الأساسي، ولا يفيد أن كل طول ونوع وقيمة افتراضية في Word مطابق.

| جدول Word | المفهوم | المقابل في public | المطابقة | التصحيح | دليل التحقق |
|---|---|---|---|---|---|
| (3.2) | جدول الأدوار | roles | مطابق جزئيًا | اعتماد الأدوار الإدارية المتعددة إلى جانب دورَي الراكب والسائق. | [roles:100](../../database/schema.sql#L100) |
| (3.3) | جدول المستخدمين | users | مطابق جزئيًا | فصل الملفين passengers وdrivers عن الحساب. | [users:80](../../database/schema.sql#L80) |
| (3.4) | جدول ربط المستخدمين بالأدوار | user_roles | مطابق جزئيًا | توحيد الاسم وبيان assigned_by. | [user_roles:132](../../database/schema.sql#L132) |
| (3.5) | جدول الصلاحيات | permissions | مطابق | إثبات مفاتيح الصلاحيات المستخدمة في المسارات. | [permissions:111](../../database/schema.sql#L111) |
| (3.6) | جدول ربط الأدوار بالصلاحيات | role_permissions | مطابق | بيان المفتاح المركب. | [role_permissions:124](../../database/schema.sql#L124) |
| (3.7) | جدول السائقين | drivers | مطابق جزئيًا | تمييز الاعتماد عن التوفر وإضافة وثائق السائق. | [drivers:152](../../database/schema.sql#L152) |
| (3.8) | جدول المركبات | vehicles | مطابق جزئيًا | إثبات مرجع الفئة والملكية والحالة. | [vehicles:189](../../database/schema.sql#L189) |
| (3.9) | جدول أنواع الرحلات | vehicle_categories | مطابق جزئيًا | فئة المركبة لا تمثل وحدها حجز مقعد في حافلة. | [vehicle_categories:178](../../database/schema.sql#L178) |
| (3.10) | جدول الأجرة | pricing_rules | مطابق جزئيًا | تفصيل المعاملات والحد الأدنى ومفعول الذروة والقاعدة المرتبطة بالطلب. | [pricing_rules:235](../../database/schema.sql#L235) |
| (3.11) | جدول المواقع | locations | مطابق | تمييز المعالم العامة عن مكان شخصي محفوظ. | [locations:257](../../database/schema.sql#L257) |
| (3.12) | جدول طلبات الرحلات | ride_requests | مطابق جزئيًا | ربط الطلب بالتقدير والصلاحية والفئة. | [ride_requests:275](../../database/schema.sql#L275) |
| (3.13) | جدول الرحلات | rides | مطابق جزئيًا | اعتماد اسم rides ومفتاحها المستقل عن الطلب. | [rides:306](../../database/schema.sql#L306) |
| (3.14) | جدول تفاصيل الرحلة | rides + ride_requests | مطابق جزئيًا | لا جدول تفاصيل مستقل أو إثبات محطات وسيطة بهذه الدلالة. | [rides:306](../../database/schema.sql#L306)، [ride_requests:275](../../database/schema.sql#L275) |
| (3.15) | جدول تتبع موقع السائق | driver_realtime_locations + ride_tracking | مطابق جزئيًا | فصل آخر رصد عن السجل المتعدد لكل رحلة. | [driver_realtime_locations:372](../../database/schema.sql#L372)، [ride_tracking:361](../../database/schema.sql#L361) |
| (3.16) | جدول المحافظ الإلكترونية | — | مذكور وغير منفذ | ملخصات محسوبة فقط، لا دفتر مستقل للمحفظة. | [driverExtras.service.js:430](../../backend/src/services/driverExtras.service.js#L430) |
| (3.17) | جدول حركات المحفظة | — | مذكور وغير منفذ | الفكة في ذاكرة العملية، وليست حركة نقدية دائمة. | [driverExtras.service.js:182](../../backend/src/services/driverExtras.service.js#L182) |
| (3.18) | جدول المدفوعات | — | مذكور وغير منفذ | قيد cash وحقل الأجرة في rides، لا سجل مدفوعات منفصل. | [schema.sql:321](../../database/schema.sql#L321) |
| (3.19) | جدول عمولات التطبيق | — | مذكور وغير منفذ | تحسب العمولة عند القراءة، لا جدول عمولات مستقل. | [driverExtras.service.js:63](../../backend/src/services/driverExtras.service.js#L63) |
| (3.20) | جدول حركات الصندوق | — | مذكور وغير منفذ | لا سجل صندوق نقدي مقابل في public. | [الجرد المحلي](MASARI_DATABASE_TECHNOLOGIES_AR.md) |
| (3.21) | جدول العقوبات والتحذيرات | driver_violations + driver_penalties | مطابق جزئيًا | توثيق فصل المخالفة عن الجزاء. | [driver_violations:13](../../database/migrations/20261122_admin_operations.sql#L13)، [driver_penalties:27](../../database/migrations/20261122_admin_operations.sql#L27) |
| (3.22) | جدول الشكاوى | complaints | مطابق | توضيح أن ربط الرحلة اختياري. | [complaints:400](../../database/schema.sql#L400) |
| (3.23) | جدول المفقودات | lost_items | مطابق | البلاغ مرتبط برحلة وهوية مبلّغ. | [lost_items:418](../../database/schema.sql#L418) |
| (3.24) | جدول بلاغات الطوارئ | sos_alerts | مطابق جزئيًا | الفصل عن جهات الاتصال ودليل الأرقام. | [sos_alerts:433](../../database/schema.sql#L433) |
| (3.25) | جدول الإشعارات | notifications | مطابق | توثيق حقل data وحالة القراءة وعلاقة الرحلة. | [notifications:500](../../database/schema.sql#L500) |
| (3.26) | جدول النسخ الاحتياطية | — | مذكور وغير منفذ | ملف نسخ محلي لا يثبت جدولًا أو جدولة نسخ. | [الجرد المحلي](MASARI_DATABASE_TECHNOLOGIES_AR.md) |
| (3.27) | جدول التقييمات | ratings | مطابق | إثبات ارتباط المقيّم والطرف الآخر بالرحلة. | [ratings:386](../../database/schema.sql#L386) |
| (3.28) | جدول حركات نقاط الولاء | loyalty_transactions | مطابق جزئيًا | إضافة loyalty_rewards والرصيد الناتج. | [loyalty_transactions:475](../../database/schema.sql#L475) |

تُضاف في القاموس المنقح جداول ملفات الركاب ووثائق السائق والمرفقات والملكية الطارئة والخطوط والمكافآت والتدقيق والإعدادات. يُستبدل الوصف العام Auto Increment بتعريف الهوية المناسب لكل عمود PostgreSQL حيث يرد GENERATED ALWAYS AS IDENTITY. بعض المفاتيح الأساسية موروثة من الجدول الأب أو مركبة. لا حاجة لافتراض قاعدة مكانية من DECIMAL(10,7) في Word.

## 4. صياغة تصحيح مختصرة

«يعتمد النظام على تطبيقين مطورين بإطار Flutter ولوحة إدارة تعمل من المتصفح باستخدام React. يدير خادم Node.js وExpress عمليات النظام عبر HTTP وأحداث Socket.IO، ويحفظ البيانات في PostgreSQL. تعتمد تقديرات المسافة على إحداثيات النقطتين، وتُعرض الخرائط بطبقات قابلة للتهيئة. تُحفظ الإشعارات في قاعدة البيانات ويُبث عدد منها إلى الجلسات المتصلة.»

عامل الفريق وصف C# كتوصيف قديم. تدعمه نتيجة الفحص المستقلة لمداخل التشغيل والملفات. تعذر التحقق من ورود ASP.NET نصًا في PDF المستخرج ومن تشغيلها في النظام. لا يتطلب التصحيح أي تغيير في الكود. للتفصيل راجع [الفصل الأكاديمي ومراجعه](MASARI_ACADEMIC_TOOLS_AND_TECHNOLOGIES_AR.md).
