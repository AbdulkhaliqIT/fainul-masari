# مساري — التدقيق الشامل للتقنيات والمعمارية البرمجية

**نظام النقل التشاركي الذكي بمحافظة إب**  
تقرير هندسي وأكاديمي لمشروع التخرج · 24 ديسمبر 2026 بتوقيت عدن  
المرجع المحلي `D:\axkar\fainal_msarry` · [فهرس المجلد](README.md) · [ملخص المناقشة](MASARI_TECHNOLOGY_SUMMARY_AR.md)

## 1. تعريف النسخة ونطاق المسؤولية

موضوع الدراسة النسخة المحلية لخدمات النقل وواجهاتها واختباراتها ووثائقها. الدليل البرمجي يعود إلى شجرة العمل لحظة الفحص، وقد تختلف أرقام أسطرها عن HEAD. هدف الدراسة توثيق الموجود وتشخيص حدود الاستنتاج دون تعديل تنفيذ النظام.

## 2. تاريخ التدقيق ومصادر الزمن

التدقيق في 24 ديسمبر 2026. أقرب تقارير التكامل المفصّلة المستخدمة مؤرخة 18 و22 ديسمبر. تُنسب المشاهدات السابقة إلى بيئتها، ولا تُنقل نتيجتها إلى أي تغيير محلي أحدث من دون تحقق مستقل.

## 3. نقطة Git وحالة العمل

الفرع `recovery/masari-phase1` عند `f92a4ffa9a276f139e0cf18f33e8048d9f82f06d`. قبل كتابة التقارير ظهر 36 ملفًا متتبعًا معدّلًا، بواقع 1086 إضافة و924 حذفًا في diff --stat، دون تغييرات مرحلية ظاهرة، وثمانية مداخل غير متتبعة في العرض المختصر. يشمل ذلك مجلدات كاملة. ظهرت تحذيرات LF/CRLF عند القراءة ولم تُعد كتابة الملفات. فيما يأتي موجز آخر الالتزامات.

| الالتزام | دلالة الرسالة |
|---|---|
| f92a4ff | دمج origin/main في فرع الاستعادة |
| a844111 | تكامل المرحلة الثانية ورفع الوثائق واختبارات الموقع |
| 9ef30ca | تغييرات تطبيق الراكب، لا تكفي رسالة الالتزام وحدها لإثبات كل ميزة |
| a824e73 | دمج سابق من origin/main |
| 37285c3 | حفظ التكامل والاختبارات والوثائق قبل الدمج |

يرد الجرد الكامل للحالة السابقة في القسم 32. اعتمد الفحص أوامر git status --short --branch وgit branch --show-current وgit rev-parse HEAD وgit log -5 --oneline وgit diff --stat وgit diff --cached --stat. لم يُجرَ checkout أو commit أو push.

## 4. الملخص التنفيذي

**مساري ثلاثة عملاء وخادم مركزي واحد وقاعدة PostgreSQL.** تنفذ واجهتا Flutter دورة الطلب والقبول والمتابعة، وتقدّم لوحة React الرقابة والقرارات والتقارير. تحكم المعاملات والمفاتيح والمحفزات سلامة الإسناد. تحمل HTTP أوامر العمل، وتبث Socket.IO التحديثات إلى الحسابات والغرف المخوّلة.

تتغير أربع نتائج مهمة عن وصف البحث القديم. لوحة المدير ويب، والمسافة مباشرة وليست مسافة شبكة الطرق، والدفع المثبت في القاعدة نقدي، والإشعارات داخل النظام لها تخزين وأحداث دون إثبات تشغيل خدمة FCM. توجد تجربة انحدار لأسعار السيارات خارج مسار النقل. لا دليل على تشغيل نموذج ذكاء اصطناعي في المطابقة أو التسعير.

## 5. منهجية التدقيق وتصنيف الدليل

| الرمز | المعيار | مثال أو حد |
|---|---|---|
| A · ACTIVE & VERIFIED | مسار تنفيذ مع دليل تشغيل متاح | بنية PostgreSQL مقروءة الآن، أو وظيفة لها أثر تشغيل سابق محدد أدناه |
| B · IMPLEMENTED IN CODE | استيراد أو شيفرة واستدعاء أو تعريف وظيفة دون إثبات تشغيل كامل | اتصال مزوّد جغرافي أو فرع احتياطي، ويبيّن التقرير إن كان غير موصول |
| C · CONFIGURED | إعداد قابل للتفعيل | طبقة بديلة بشروط أو منصة بناء |
| D · DECLARED ONLY | معلنة دون استخدام مباشر مثبت | firebase_messaging في تعريف السائق |
| E · DOCUMENTED ONLY | تذكرها الوثائق دون سند تنفيذي | Figma وJira في PDF |
| F · LEGACY | نسخة أو ملف خارج مسار الجذر الحالي | صفحات js/pages القديمة |
| G · UNVERIFIED | تعذر التحقق من الاستخدام الفعلي | رحلة GPS في شوارع إب أو تشغيل iOS |

تتبع الفحص من نقطة التشغيل إلى الاستيراد والاستدعاء والبيانات ثم قارنه بالقفل وبأثر التنفيذ المتاح. في الجداول تعني A أن الحالة المحددة وحدها لها شاهد. لا تثبت أن كل الصيغ والمنصات نجحت. لم يُشغّل بناء أو اختبار تطبيقي أو ترحيل أو استعلام بيانات أعمال أو عملية تغيير قاعدة. استُخدمت قراءة بيانات وصفية محلية فقط. لا تعرض التقارير أسرار الاتصال أو سجلات الأفراد.

## 6. مصادر الاختبار وحدود التغطية

| المرجع | التاريخ والبيئة | الحصيلة وحدودها |
|---|---|---|
| [إدارة الويب:301](../../documentation/MASARI_ADMIN_COMPREHENSIVE_AUDIT_AR.md#L301) | 29 نوفمبر 2026، Chrome على loopback | قياس بواسطة Chrome DevTools Protocol. لا يثبت استخدام محرر معيّن. |
| [إعداد Android:9](../../documentation/phase1/01_ANDROID_SETUP_AR.md#L9) | 13 ديسمبر 2026، محاكي x86_64 وADB | إقلاع محاكي ودليل إعداد سابق، دون هاتف متصل في تلك الجولة. |
| [التكامل:145](../../documentation/MASARI_PHASE2_POST_MERGE_INTEGRATION_AR.md#L145) | 18 ديسمبر 2026، PostgreSQL معزولة وFlutter Web وChrome | استعادة وطلب وقبول وإنهاء وتقييم وتقرير. النقاط التي بُثت للموقع محاكاة. إخفاق شبكة الخرائط موثق في السطر 88. |
| [استكمال السائق:141](../../documentation/MASARI_PHASE3_DRIVER_ONBOARDING_AR.md#L141) | 22 ديسمبر 2026، PostgreSQL 18 معزولة وويب ومحاكي Android 36.1 | 48 اختبار خادم و7 للسائق و4 للراكب ناجحة حينئذ. جرى التحقق من التسجيل والقرار والرحلة على الويب، ومن اختيار الصور والوثائق في المحاكي. |
| [أثر تثبيت لاحق:1](../../.masari-local-run/field31/physical-driver-install.log#L1) و[بدء النشاط:1](../../.masari-local-run/field31/physical-driver-start.log#L1) | ملفات محلية مؤرخة 22 ديسمبر 2026 ضمن field31 | أثر نجاح تثبيت وبدء نشاط السائق في سجل موسوم physical. لا يحدد النجاح وحده بيئة رحلة ميدانية أو سلامة قراءات GPS. تقرير المرحلة الثالثة سطر 175 يخص جولته فقط. |

لا يثبت تطابق تاريخ سجلين أنهما من الجلسة نفسها. استُخدمت ملفات phase3_1 الرقمية للمقارنة الحسابية فقط. لم يُستنتج منها موقع حقيقي أو عدد رحلات إنتاجية.

## 7. خريطة المشروع ومداخل التشغيل

```text
fainal_msarry/
├── masari_passenger/       lib/ وtest/ ومشغلات المنصات
├── masari_driver/          lib/ وtest/ وAndroid الأصلي للمعاينة
├── admin_dashboard/        src/ وjs/ وcss/ وbuild.mjs
├── backend/                server.js وsrc/ وtests/ وscripts/
│   └── src/                config constants routes controllers services
│                           middlewares validators sockets docs utils
├── database/               schema.sql وqueries.sql وmigrations/ وملفات سابقة
├── scripts/                إعداد قاعدة واختبارات متصفح
├── docs/                   أدلة تشغيل وتقارير ولقطات قديمة
├── documentation/          تقارير الدمج والمراحل وأدلة التحقق
├── fainul-masari/          نسخة موازية للخادم والقاعدة ووصف Render
├── .admin-review/          أدوات QA وأدلة واجهة محلية
├── .masari-local-run/      تشغيل وتجارب ونسخة عمل إضافية
└── .git/                   السجل المحلي، مستبعد من إحصاء المصدر
```

| المكوّن | المسار | الوظيفة | التقنية | نقطة التشغيل أو التعريف | الدليل |
|---|---|---|---|---|---|
| الراكب | masari_passenger | طلب ومتابعة وتقييم | Flutter وDart | [main.dart:8](../../masari_passenger/lib/main.dart#L8) | A ويب، أجزاء Android |
| السائق | masari_driver | الملف والتوفر وتنفيذ الرحلة | Flutter وDart وKotlin | [main.dart:9](../../masari_driver/lib/main.dart#L9) | A ويب ومحاكي جزئي |
| الإدارة | admin_dashboard | تشغيل ومراقبة وإشراف | React وJavaScript | [build.mjs:14](../../admin_dashboard/build.mjs#L14) ثم [main.jsx:93](../../admin_dashboard/src/main.jsx#L93) | A بناء وعرض سابق |
| الخادم | backend | REST والأحداث والملفات الساكنة | Node.js وExpress | [server.js:12](../../backend/server.js#L12) | A تكامل سابق |
| البيانات | database | المعاملات وقيود العمل | PostgreSQL | [schema.sql:80](../../database/schema.sql#L80) وأربعة ترحيلات | A كتالوج محلي |
| أدوات الاختبار | scripts و.admin-review و.masari-local-run | تحقق في متصفح واختبار تكامل | CJS وPuppeteer وPython | [admin-browser.cjs:2](../../scripts/admin-browser.cjs#L2) و[phone.py:5](../../.masari-local-run/field31/phone.py#L5) | B أدوات مستقلة |
| النسخة الجانبية | fainul-masari | خادم وSQL سابقان | Node وRender YAML | [render.yaml:5](../../fainul-masari/render.yaml#L5) | F للجذر وC للنشر، لا إثبات نشر حي |
| دفتر مستقل | index.ipynb | انحدار أسعار سيارات | Python وscikit-learn | [الخلية 4](../../index.ipynb) | B للدفتر، G لتشغيله |

يتضمن الجذر أيضًا تعريفات بيئة نموذجية وملفي Git bundle وملفات نتائج نصية ووثيقة PDF وملفي Word. لم تُستعمل الحزم الاحتياطية أو مجلد dist كبديل للشيفرة. يمنع تكرار مجلدات العمل الاستنتاج من مجموع أسماء الملفات وحده.

## 8. اللغات

يضم lib في المشروعين 62 ملف Dart بمجموع 20747 سطرًا ماديًا، وملفات اختبار Dart سبعة منفصلة. للخادم 63 ملف JavaScript في server.js وsrc، وللوحة 14 ملف JSX ووحدتا JavaScript تقليديتان نشطتان. تنفذ SQL وPL/pgSQL قواعد قاعدة البيانات، ويضيف Kotlin معاينة Android. تؤدي PowerShell وPython أدوارًا مساندة. لا تُعد HTML وCSS وJSON وXML وYAML لغات برمجة تطبيقية. [الجرد التفصيلي](MASARI_TECHNOLOGY_INVENTORY_AR.md) يفصل أمثلة الأسطر والقوالب والعد.

## 9. الأطر وبيئات التشغيل

Flutter 3.41.8 وDart 3.11.5 نسختان محليتان، ويحدد القفل حدًا أدنى لـFlutter 3.41.0. React 18.3.1 مكتبة عرض، وExpress 5.3.0 إطار HTTP ضمن Node.js المحلي 24.14.1. تعتمد اللوحة على esbuild 0.25.12 وTailwind CSS 3.4.19. الإصداران 1.0.0 لحزمتي npm و1.0.0+1 للهاتفين يصفان المنتجين البرمجيين ولا يحددان إصدار الأطر.

## 10. المكتبات

يضم تعريف الخادم ثماني تبعيات تشغيل واثنتين للتطوير. للوحة خمس واثنتان على الترتيب. يعلن الراكب 11 اعتمادًا مباشرًا مع حزم SDK والتطوير، والسائق 17. تتطابق إصدارات القفل للمشترك. يورد [الجرد الكامل](MASARI_TECHNOLOGY_INVENTORY_AR.md) أسماء الحزم ونطاقاتها وأقفـالها وإصداراتها المحلية و444 مدخل قفل عابرًا عبر المشاريع الأربعة، مع إبقاء التكرار بين المشاريع. يحتاج استيراد PostCSS المباشر من شجرة عابرة إلى توثيق عند إعادة البناء.

## 11. تطبيق الراكب

يتولى PassengerAuthController الهوية، وPassengerRideController حالة الاختيار والتسعير والرحلة. تتصل بعض شاشات الدعم مباشرة بعميل Dio. كل مسار أدناه نسبي إلى /api/v1. يميّز وصف البيانات بين مورد محلي واستعلام خدمة. مرجع A الأساسي هو [المرحلة الثانية، الأسطر 97–118 و145–166:97](../../documentation/MASARI_PHASE2_POST_MERGE_INTEGRATION_AR.md#L97).

| العملية | التقنية | موضع العميل | العقد أو مصدر الحدث | الخدمة والبيانات | التحقق |
|---|---|---|---|---|---|
| حساب راكب | GetX وDio | [passenger_auth_controller.dart:119](../../masari_passenger/lib/modules/auth/passenger_auth_controller.dart#L119) | `POST /auth/register/passenger` | [registerPassenger:157](../../backend/src/services/auth.service.js#L157) · users user_roles passengers | B من شاشة التسجيل |
| دخول | Dio وتخزين الجلسة | [passenger_auth_controller.dart:70](../../masari_passenger/lib/modules/auth/passenger_auth_controller.dart#L70) | `POST /auth/login` | [login:249](../../backend/src/services/auth.service.js#L249) · users user_roles | A |
| تحديث الملف وبيانات الطوارئ | GetX وDio | [passenger_auth_controller.dart:162](../../masari_passenger/lib/modules/auth/passenger_auth_controller.dart#L162) | `PATCH /users/profile` | [updateMyProfile:13](../../backend/src/services/user.service.js#L13) · users passengers | B |
| موضعي الحالي | Geolocator | [passenger_ride_controller.dart:430](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L430) | خدمة موقع النظام وإذن المستخدم | خدمة موقع النظام وإذن المستخدم | B للرصد، A لرفض الإذن على الويب |
| الانطلاق والوجهة والسحب | flutter_map وLatLng | [passenger_home_screen.dart:274](../../masari_passenger/lib/modules/home/screens/passenger_home_screen.dart#L274) | اختيار محلي ثم عكس الإحداثيات | اختيار محلي ثم عكس الإحداثيات | A |
| بحث نصي | Dio وقائمة إب | [reverse_geocoding_service.dart:193](../../masari_passenger/lib/core/services/reverse_geocoding_service.dart#L193) | `GET /geo/search` | geo.routes · locations | A للنتائج المحلية، B للنداء الخارجي |
| تسمية نقطة | Dio ومخبأ | [reverse_geocoding_service.dart:151](../../masari_passenger/lib/core/services/reverse_geocoding_service.dart#L151) | `GET /geo/reverse` | geo.routes · locations | B خارجي |
| قائمة المعالم | Dio ودمج القاموس | [passenger_ride_controller.dart:291](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L291) | `GET /locations` | [listLocations:663](../../backend/src/services/pricing.service.js#L663) · locations | A |
| الفئة | GetX وDio | [passenger_ride_controller.dart:270](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L270) | `GET /vehicle-categories` | [listVehicleCategories:88](../../backend/src/services/pricing.service.js#L88) · vehicle_categories pricing_rules | A |
| تقدير قبل الإرسال | Dio وعداد مراجعة | [passenger_ride_controller.dart:624](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L624) | `POST /pricing/estimate` | [estimateRideFare:284](../../backend/src/services/pricing.service.js#L284) · vehicle_categories pricing_rules | A |
| طلب الرحلة | Dio | [passenger_ride_controller.dart:702](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L702) | `POST /ride-requests` | [createRideRequest:202](../../backend/src/services/ride.service.js#L202) · ride_requests passengers pricing_rules drivers vehicles | A |
| استعادة طلب معلق | Dio | [passenger_ride_controller.dart:763](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L763) | `GET /ride-requests/active` | [getMyActiveRideRequest:497](../../backend/src/services/ride.service.js#L497) · ride_requests | A |
| بيانات السائق عند القبول | Socket.IO وGetX | [passenger_ride_controller.dart:934](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L934) | ride:accepted من ride.service.js:758 وبيانات rides | ride:accepted من ride.service.js:758 وبيانات rides | A |
| تتبع حركة السائق | Socket.IO وLatLng | [passenger_ride_controller.dart:984](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L984) | ride:location:update من tracking.socket.js:320 | ride:location:update من tracking.socket.js:320 | A بمحاكاة، B لمرشح الحداثة المحلي |
| تنبيهات الاقتراب | Socket.IO واهتزاز الواجهة | [passenger_ride_controller.dart:1028](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L1028) | driver_arrived_nearby وأحداث 200 م من proximity.service.js:75 و144 | driver_arrived_nearby وأحداث 200 م من proximity.service.js:75 و144 | A بمحاكاة |
| حالة الرحلة واستعادتها | Socket.IO وDio | [passenger_ride_controller.dart:747](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L747) | `GET /rides/active` | [getActiveRideForUser:151](../../backend/src/services/rideMobile.service.js#L151) · rides ride_requests | A |
| إلغاء المعلق | Dio | [passenger_ride_controller.dart:793](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L793) | `PATCH /ride-requests/:id/cancel` | [cancelRideRequest:540](../../backend/src/services/ride.service.js#L540) · ride_requests | A |
| إلغاء رحلة قائمة | Dio | [passenger_ride_controller.dart:806](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L806) | `PUT /rides/:id/cancel` | [cancelActiveRide:1069](../../backend/src/services/ride.service.js#L1069) · rides drivers | B |
| تغيير الوجهة | Dio | [passenger_ride_controller.dart:859](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L859) | `PUT /rides/:id/update-destination` | [updateRideDestination:1097](../../backend/src/services/ride.service.js#L1097) · rides ride_requests pricing_rules | B |
| سجل الرحلات | Dio | [ride_history_screen.dart:39](../../masari_passenger/lib/modules/rides/screens/ride_history_screen.dart#L39) | `GET /rides/history` | [listRideHistoryForUser:170](../../backend/src/services/rideMobile.service.js#L170) · rides ride_requests | B |
| تقييم السائق | GetX وDio | [passenger_ride_controller.dart:905](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L905) | `POST /rides/:rideId/ratings` | [createRideRating:104](../../backend/src/services/safety.service.js#L104) · ratings rides | A |
| سجل التقييمات | Dio | [passenger_ratings_screen.dart:33](../../masari_passenger/lib/modules/ratings/screens/passenger_ratings_screen.dart#L33) | `GET /passengers/me/ratings` | [getPassengerRatings:526](../../backend/src/services/driverExtras.service.js#L526) · ratings | B |
| تقديم شكوى | Dio | [support_complaints_screen.dart:197](../../masari_passenger/lib/modules/support/screens/support_complaints_screen.dart#L197) | `POST /complaints` | [createComplaint:239](../../backend/src/services/safety.service.js#L239) · complaints | B |
| بلاغ مفقود مرتبط برحلة | Dio | [lost_items_screen.dart:278](../../masari_passenger/lib/modules/support/screens/lost_items_screen.dart#L278) | `POST /lost-items` | [reportLostItem:413](../../backend/src/services/safety.service.js#L413) · lost_items rides | B |
| الرصيد والمكافآت | Dio | [passenger_wallet_screen.dart:59](../../masari_passenger/lib/modules/wallet/screens/passenger_wallet_screen.dart#L59) | `GET /passengers/me/wallet` | [getPassengerWalletSummary:381](../../backend/src/services/driverExtras.service.js#L381) · passengers loyalty_transactions rides | B للعرض، A لاكتساب النقاط |
| استبدال المكافأة | Dio | [passenger_wallet_screen.dart:32](../../masari_passenger/lib/modules/wallet/screens/passenger_wallet_screen.dart#L32) | `POST /passengers/me/rewards/:rewardId/redeem` | [redeemPassengerReward:492](../../backend/src/services/driverExtras.service.js#L492) · loyalty_rewards passengers loyalty_transactions | B من الشاشة |
| استغاثة أثناء الرحلة | Dio | [passenger_ride_controller.dart:884](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L884) | `POST /sos` | [triggerSosAlert:601](../../backend/src/services/safety.service.js#L601) · sos_alerts rides | B |
| عرض جهات الطوارئ | Dio | [support_complaints_screen.dart:56](../../masari_passenger/lib/modules/support/screens/support_complaints_screen.dart#L56) | `GET /emergency-contacts` | [listEmergencyContacts:768](../../backend/src/services/safety.service.js#L768) · emergency_contacts | B |
| صندوق الإشعارات | Dio | [notifications_screen.dart:34](../../masari_passenger/lib/modules/notifications/screens/notifications_screen.dart#L34) | `GET /notifications` | [listUserNotifications:255](../../backend/src/services/driverExtras.service.js#L255) · notifications | B |
| أماكن شخصية محفوظة | لا مسار حفظ ظاهر | [passenger_ride_controller.dart:299](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L299) | المعالم مشتركة، تعذر التحقق من الاستخدام الفعلي لحفظ شخصي | المعالم مشتركة، تعذر التحقق من الاستخدام الفعلي لحفظ شخصي | G |

تختلف بيانات الطوارئ في ملف الراكب عن دليل emergency_contacts. يستخدم طلب SOS آخر موضع سائق متاح أو نقطة الالتقاء عند تعذره، وفق [passenger_ride_controller.dart:887](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L887)، فلا يضمن إرسال موضع الراكب نفسه. تتوفر دالة لإرسال موقع الراكب في عميل المقبس، ولم يثبت استدعاؤها من مسار الشاشة. ترسل الواجهة scheduled_at وpayment_method في السطرين 713–715. لا تدرجهما عملية إنشاء الطلب في [ride.service.js:385](../../backend/src/services/ride.service.js#L385). لا يمكن تقديم حجز مؤجل مؤكد أو دفع محفظة على أساس عناصر الاختيار وحدها.

## 12. تطبيق السائق

يتولى AuthController اختيار شاشة الاستكمال أو العمل، ويتعامل ProfileController مع الوثائق، وVehicleController مع المركبة، وDriverHomeController مع التوفر والرصد، وRideController مع القبول والانتقالات. دليل A هو [دورة الويب:23](../../documentation/MASARI_PHASE3_DRIVER_ONBOARDING_AR.md#L23) و[تجربة محاكي Android:169](../../documentation/MASARI_PHASE3_DRIVER_ONBOARDING_AR.md#L169) و[تجربة الاستعادة:129](../../documentation/MASARI_PHASE2_POST_MERGE_INTEGRATION_AR.md#L129).

| العملية | التقنية | موضع العميل | العقد أو مصدر الحدث | الخدمة والبيانات | التحقق |
|---|---|---|---|---|---|
| تسجيل السائق | GetX وDio | [auth_controller.dart:158](../../masari_driver/lib/modules/auth/auth_controller.dart#L158) | `POST /auth/register/driver` | [registerDriver:203](../../backend/src/services/auth.service.js#L203) · users user_roles drivers | A ويب |
| الدخول | Dio وSharedPreferences | [auth_controller.dart:108](../../masari_driver/lib/modules/auth/auth_controller.dart#L108) | `POST /auth/login` | [login:249](../../backend/src/services/auth.service.js#L249) · users user_roles | A ويب ومحاكي |
| استكمال الهوية | Dio | [profile_controller.dart:64](../../masari_driver/lib/modules/profile/profile_controller.dart#L64) | `PATCH /users/profile` | [updateMyProfile:13](../../backend/src/services/user.service.js#L13) · users passengers | B |
| تحديث الرخصة | Dio | [profile_controller.dart:74](../../masari_driver/lib/modules/profile/profile_controller.dart#L74) | `PATCH /drivers/me` | [updateMyDriverProfile:226](../../backend/src/services/driver.service.js#L226) · drivers | B |
| قراءة المركبات والوثائق | Dio | [profile_controller.dart:106](../../masari_driver/lib/modules/profile/profile_controller.dart#L106) | `GET /drivers/me` | [getMyDriverProfile:219](../../backend/src/services/driver.service.js#L219) · drivers users vehicles driver_documents | A |
| إضافة المركبة | Dio | [vehicle_controller.dart:134](../../masari_driver/lib/modules/vehicles/vehicle_controller.dart#L134) | `POST /drivers/me/vehicles` | [addMyVehicle:329](../../backend/src/services/driver.service.js#L329) · vehicles vehicle_categories | A |
| تعديل المركبة | Dio | [vehicle_controller.dart:135](../../masari_driver/lib/modules/vehicles/vehicle_controller.dart#L135) | `PATCH /drivers/me/vehicles/:id` | [updateMyVehicle:410](../../backend/src/services/driver.service.js#L410) · vehicles vehicle_categories | B |
| التقاط صورة أو اختيار وثيقة | image_picker وfile_selector | [driver_documents_screen.dart:347](../../masari_driver/lib/modules/profile/screens/driver_documents_screen.dart#L347) | بايتات جهاز، PNG أو JPEG أو PDF | بايتات جهاز، PNG أو JPEG أو PDF | A محاكي |
| معاينة الصفحة الأولى | MethodChannel وKotlin | [MainActivity.kt:34](../../masari_driver/android/app/src/main/kotlin/com/example/masari_driver/MainActivity.kt#L34) | Android PdfRenderer، والويب Blob وiframe في document_pdf_preview_web.dart:21 | Android PdfRenderer، والويب Blob وiframe في document_pdf_preview_web.dart:21 | A محاكي |
| رفع الوثيقة | Dio وBase64 | [profile_controller.dart:168](../../masari_driver/lib/modules/profile/profile_controller.dart#L168) | `POST /drivers/me/documents` | [uploadDriverDocument:546](../../backend/src/services/driver.service.js#L546) · driver_documents driver_document_attachments | A |
| استلام القرار | Socket.IO وGetX | [auth_controller.dart:33](../../masari_driver/lib/modules/auth/auth_controller.dart#L33) | notification:new ثم إعادة قراءة الهوية، driver.service.js:28 | notification:new ثم إعادة قراءة الهوية، driver.service.js:28 | A ويب |
| التوفر | Dio واشتراك الغرفة | [driver_home_controller.dart:126](../../masari_driver/lib/modules/home/driver_home_controller.dart#L126) | `PATCH /drivers/me/availability` | [updateMyAvailability:684](../../backend/src/services/driver.service.js#L684) · drivers vehicles | A |
| عرض الطلبات | Socket.IO وسحب Dio | [ride_controller.dart:207](../../masari_driver/lib/modules/rides/ride_controller.dart#L207) | `GET /ride-requests/available` | [listAvailableRideRequestsForDriver:598](../../backend/src/services/ride.service.js#L598) · ride_requests vehicles drivers | A |
| قبول بمركبة | Dio | [ride_controller.dart:239](../../masari_driver/lib/modules/rides/ride_controller.dart#L239) | `POST /ride-requests/:id/accept` | [acceptRideRequest:706](../../backend/src/services/ride.service.js#L706) · ride_requests rides vehicles drivers | A |
| تحديد الموقع | Geolocator أو دبوس | [driver_home_controller.dart:295](../../masari_driver/lib/modules/home/driver_home_controller.dart#L295) | حساسات النظام أو اختيار يدوي في السطر 91 | حساسات النظام أو اختيار يدوي في السطر 91 | B للرصد الحقيقي |
| نشر الموقع | Socket.IO ثم Dio | [driver_home_controller.dart:210](../../masari_driver/lib/modules/home/driver_home_controller.dart#L210) | `PUT /drivers/me/location` | [updateMyLocation:758](../../backend/src/services/driver.service.js#L758) · driver_realtime_locations rides ride_tracking | A للتبادل السابق، B لمرشحات النسخة المحلية |
| الاقتراب والبدء والإنهاء | Dio وGetX | [ride_controller.dart:329](../../masari_driver/lib/modules/rides/ride_controller.dart#L329) | `PATCH /rides/:id/status` | [updateRideStatus:776](../../backend/src/services/ride.service.js#L776) · rides ride_requests loyalty_transactions | A |
| استعادة الرحلة | Dio | [ride_controller.dart:175](../../masari_driver/lib/modules/rides/ride_controller.dart#L175) | `GET /rides/active` | [getActiveRideForUser:151](../../backend/src/services/rideMobile.service.js#L151) · rides ride_requests | A |
| السجل | Dio | [ride_history_screen.dart:48](../../masari_driver/lib/modules/rides/screens/ride_history_screen.dart#L48) | `GET /rides/history` | [listRideHistoryForUser:170](../../backend/src/services/rideMobile.service.js#L170) · rides ride_requests | B |
| الطلبات المسماة مجدولة | Dio | [ride_history_screen.dart:68](../../masari_driver/lib/modules/rides/screens/ride_history_screen.dart#L68) | `GET /ride-requests/scheduled` | [listScheduledRideRequests:197](../../backend/src/services/rideMobile.service.js#L197) · ride_requests vehicles | B جزئي |
| الإشعارات | Dio | [notifications_screen.dart:29](../../masari_driver/lib/modules/notifications/screens/notifications_screen.dart#L29) | `GET /notifications` | [listUserNotifications:255](../../backend/src/services/driverExtras.service.js#L255) · notifications | B |
| الشكوى | Dio | [support_complaints_screen.dart:60](../../masari_driver/lib/modules/support/screens/support_complaints_screen.dart#L60) | `POST /complaints` | [createComplaint:239](../../backend/src/services/safety.service.js#L239) · complaints | B |
| التقييمات | Dio | [driver_ratings_screen.dart:29](../../masari_driver/lib/modules/ratings/screens/driver_ratings_screen.dart#L29) | `GET /drivers/me/ratings` | [getDriverRatings:190](../../backend/src/services/driverExtras.service.js#L190) · ratings | B |
| صافي الإيراد | Dio | [wallet_controller.dart:25](../../masari_driver/lib/modules/wallet/wallet_controller.dart#L25) | `GET /drivers/me/wallet` | [getDriverWalletSummary:11](../../backend/src/services/driverExtras.service.js#L11) · rides system_settings | B محسوب |
| تسجيل فكة | Dio | [wallet_controller.dart:59](../../masari_driver/lib/modules/wallet/wallet_controller.dart#L59) | `POST /drivers/me/wallet/transfer-change` | [transferChangeToPassengerWallet:144](../../backend/src/services/driverExtras.service.js#L144) · rides + ذاكرة | B مؤقت |

يؤدي حفظ البيانات العامة ثم الرخصة إلى طلبين مستقلين، فيمكن نجاح أحدهما قبل الآخر. يراجع التطبيق الملف من الخادم. تتطلب معاينة Android قناة أصلية، بينما يستخدم الويب [Blob وiframe:21](../../masari_driver/lib/modules/profile/screens/document_pdf_preview_web.dart#L21). لا تثبت ملفات iOS تشغيل المعاينة هناك. يقدّم [rideMobile.service.js:229](../../backend/src/services/rideMobile.service.js#L229) مفهومًا تقريبيًا للجدولة باختبار فرق الانتهاء والطلب أكثر من عشر دقائق وإسناد expires_at للموعد. هذا يختلف عن حفظ الموعد الذي اختاره الراكب.

تضبط بيانات Android في التطبيقين إذن الإنترنت وحالة الشبكة وإذني الموقع الدقيق والتقريبي، وتسمح بحركة واضحة في البيان الرئيسي. يستخدم السائق منتقي النظام والكاميرا، ويحتوي Info.plist على أوصاف كاميرا ومكتبة صور. لا يثبت البيان وحده إذنًا ممنوحًا أو تنفيذ تتبع خلفي. راجع [AndroidManifest.xml:2](../../masari_driver/android/app/src/main/AndroidManifest.xml#L2) و[AndroidManifest.xml:2](../../masari_passenger/android/app/src/main/AndroidManifest.xml#L2).

## 13. تقرير مستقل للوحة المدير

### 13.1 كيف تحددت الواجهة الحالية

يبني [build.mjs:9](../../admin_dashboard/build.mjs#L9) مجلد التوزيع بنسخ api.js وauth.js فقط من js، ونسخ Leaflet وChart، وتوليد أدوات التنسيق، وتجميع src/main.jsx. يحمّل [index.html:13](../../admin_dashboard/index.html#L13) ملفات الموردين وعميل Socket.IO ووحدتي الاتصال والمصادقة ثم admin.bundle.js. يركّب [main.jsx:93](../../admin_dashboard/src/main.jsx#L93) جذر React. النتيجة **واجهة React مع وحدتي JavaScript تقليديتين نشطتين**. لا يدخل js/app.js ولا js/router.js ولا js/pages في هذا البناء. لم يُنفّذ أمر البناء لأنه يعيد إنشاء dist.

### 13.2 دورة عمل المدير

| المجال | التقنية والسلوك | مرجع التنفيذ |
|---|---|---|
| الدخول والجلسة | FormData ثم Auth.login وقراءة /auth/me. يتحقق من دور إداري أو dashboard.access. يستعيد الملف عند بدء الصفحة. | [main.jsx:30](../../admin_dashboard/src/main.jsx#L30) و87، [auth.js:33](../../admin_dashboard/js/auth.js#L33) |
| تخزين الرموز والأخطاء | localStorage، وFetch مع إعادة محاولة تحديث عند 401، وإنهاء محلي عند إلغاء الجلسة أو تعطيل الحساب. تعاد أخطاء الشبكة بصورة مستقلة. | [api.js:6](../../admin_dashboard/js/api.js#L6) و43 و60 و80 |
| الحالة المشتركة | Hooks من نوع useState وuseEffect وuseRef وuseCallback. Context للمربعات والتنبيهات وحالة الاتصال. | [shared.jsx:26](../../admin_dashboard/src/shared.jsx#L26) و153، [connection.jsx:5](../../admin_dashboard/src/connection.jsx#L5) |
| التنقل والصلاحيات | تسعة أقسام في مصفوفة pages. يرشّح الأذونات ويقرأ location.hash ويتابع hashchange. القوائم لا تستبدل حارس الخادم. | [main.jsx:14](../../admin_dashboard/src/main.jsx#L14) و44 و54 |
| المكونات والنماذج | حقول وجداول وأزرار وحوارات مشتركة، تحويل المدخلات الرقمية وإزالة المسافات من غير كلمات المرور ومنع إعادة الإرسال المتزامنة. | [shared.jsx:75](../../admin_dashboard/src/shared.jsx#L75) و101 و114 و125 |
| البحث والترقيم | useList يبدأ بصفحة 1 وحد 15. تُرسل المرشحات في الاستعلام، وتستعمل المكونات Pagination وFilters. لبعض التقارير ترقيم محلي. | [shared.jsx:60](../../admin_dashboard/src/shared.jsx#L60) و94 و140، [reports.jsx:11](../../admin_dashboard/src/reports.jsx#L11) |
| التحديث اللحظي والتعافي | window.io ينشر إشارات DOM لاستهلاك الشاشات. يفصل حالة الشبكة وHTTP والمقبس، ويعيد useResource القراءة عقب عودة الاتصال. | [connection.jsx:8](../../admin_dashboard/src/connection.jsx#L8) و31، [shared.jsx:40](../../admin_dashboard/src/shared.jsx#L40) |
| الرسم والمراقبة | Chart.js على canvas، وLeaflet للعلامات والخطوط وتعديل المقاس. تمييز زمن آخر رصد وإتاحة التحديث. | [dashboard.jsx:21](../../admin_dashboard/src/dashboard.jsx#L21) و41، [maps.jsx:16](../../admin_dashboard/src/maps.jsx#L16) |
| التقارير | تصفية بتاريخ عدن والحالة، وتنزيل CSV بترميز UTF-8 عبر Blob، وتقييمات في طلب مستقل. لا مسار تصدير PDF مثبت هنا. | [reports.jsx:12](../../admin_dashboard/src/reports.jsx#L12) و30، [api.js:152](../../admin_dashboard/js/api.js#L152)، [report.routes.js:61](../../backend/src/routes/report.routes.js#L61) |
| الوثائق | طلب المرفق المخزّن بصلاحية، وفحص النوع ثم رابط كائن مؤقت يلغى عند مغادرة العرض. تكبير صورة وتنزيل PDF، ومسار مميز للرابط الأقدم. | [driver-documents.jsx:43](../../admin_dashboard/src/driver-documents.jsx#L43) و78 و103 |
| التسلسل والأخطاء | قفل قرار الوثيقة ومنع مراجعة نسخة قديمة، وإتاحة التحقق من قرار شكوى بعد تعذّر التأكيد. | [driver-documents.jsx:113](../../admin_dashboard/src/driver-documents.jsx#L113) و[complaint-decision.jsx:58](../../admin_dashboard/src/complaint-decision.jsx#L58) |
| العربية والتجاوب | lang=ar وdir=rtl وNoto Sans Arabic من Google Fonts، مع تنسيقات CSS واستعلامات وسيطة ودرجات Tailwind ووضع داكن. | [index.html:2](../../admin_dashboard/index.html#L2) و9، [styles.css:383](../../admin_dashboard/css/styles.css#L383) و395، [main.jsx:83](../../admin_dashboard/src/main.jsx#L83) |

### 13.3 مسؤوليات الأقسام والبدائل القديمة

تعرض [people.jsx:33](../../admin_dashboard/src/people.jsx#L33) المستخدمين والأدوار والسائقين والمركبات والمرفقات. تختص [rides.jsx:54](../../admin_dashboard/src/rides.jsx#L54) بالرحلات والإلغاء الإداري، و[operations.jsx:17](../../admin_dashboard/src/operations.jsx#L17) بالخطوط والمخالفات والعقوبات، و[pricing.jsx:33](../../admin_dashboard/src/pricing.jsx#L33) بالفئات والقواعد والمعالم، و[safety.jsx:7](../../admin_dashboard/src/safety.jsx#L7) بالطوارئ والبلاغات، و[system.jsx:17](../../admin_dashboard/src/system.jsx#L17) بالإعدادات والإشعارات والولاء والتدقيق. تكملها القيادة والتقارير أعلاه.

A للبناء والعرض على Chrome وفق [MASARI_PHASE3_DRIVER_ONBOARDING_AR.md:146](../../documentation/MASARI_PHASE3_DRIVER_ONBOARDING_AR.md#L146) و154، وB للفروع غير المثبتة منفردة. F لملفات JavaScript القديمة الأربعة عشر، بما فيها الصفحات وأدواتها، وD لحزمة lucide. لم يظهر في البناء الحالي Vite أو TypeScript أو React Router أو Redux أو Axios أو Bootstrap. تتولى React Context وFetch والتنقل بالتجزئة الوظائف المعنية. لا تُنسب صفحة قديمة إلى نموذج تجريبي إلا بدليل. النسخة في .masari-local-run/phase2/admin-before شاهد مقارنة فقط.

## 14. الخادم المركزي

| المسؤولية | التنفيذ وطريقة التواصل | الدليل |
|---|---|---|
| التشغيل | CommonJS في backend، start يشغّل node server.js وdev يعرّف nodemon. يرتبط Socket.IO بخادم HTTP نفسه. | [package.json:7](../../backend/package.json#L7)، [server.js:12](../../backend/server.js#L12) |
| التوجيه | Express Router يركّب المجالات تحت /api/v1 ويعرض /health أيضًا. ترتبط مسارات محمولة بأسماء بديلة ببعض المعالجات نفسها. | [index.js:69](../../backend/src/routes/index.js#L69)، [rideMobile.routes.js:13](../../backend/src/routes/rideMobile.routes.js#L13) |
| المتحكمات والخدمات | المتحكم يقرأ الهوية والمدخلات ويرد بالنتيجة، والخدمة تنفذ البحث والقبول والمعاملة. تستعلم تقارير وعمليات مباشرة. | [ride.controller.js:65](../../backend/src/controllers/ride.controller.js#L65)، [ride.service.js:706](../../backend/src/services/ride.service.js#L706)، [report.routes.js:47](../../backend/src/routes/report.routes.js#L47) |
| التحقق | دوال validators صريحة مع validate وAppError. لا استخدام مثبت لـZod أو Joi أو Multer. | [validate.middleware.js:1](../../backend/src/middlewares/validate.middleware.js#L1)، [driver.validator.js:296](../../backend/src/validators/driver.validator.js#L296) |
| الوصول | pg.Pool بحد افتراضي 20 واتصال 10 ثوان وخمول 30 ثانية وحد عبارة 15 ثانية. يمرر query القيم منفصلة. | [env.js:49](../../backend/src/config/env.js#L49)، [db.js:29](../../backend/src/config/db.js#L29) |
| الأخطاء والتسجيل | تغليف asyncHandler وخريطة أخطاء PostgreSQL ومعالجة أجسام الطلب وسجل console للأخطاء. يفصل ذلك عن أثر قرارات الإدارة. | [error.middleware.js:43](../../backend/src/middlewares/error.middleware.js#L43) و119، [audit.service.js:1](../../backend/src/services/audit.service.js#L1) |
| الوثائق | OpenAPI 3.0.3 في /api/v1/openapi.json وSwagger UI 5.18.2 من unpkg في /api/v1/docs. تهيئة persistAuthorization ظاهرة. | [docs.routes.js:9](../../backend/src/routes/docs.routes.js#L9) و88–96، [openapi.spec.js:150](../../backend/src/docs/openapi.spec.js#L150) |
| الإعداد | dotenv يقرأ البيئة، ويفصل config إعدادات الربط والرموز والمهل. ملف backend/config/db.js يعيد تصدير وحدة src. | [env.js:5](../../backend/src/config/env.js#L5)، [db.js:2](../../backend/config/db.js#L2) |

يثبت [e2e.openapi.test.js:184](../../backend/tests/e2e.openapi.test.js#L184) سيناريو اختبار متعدد المراحل في المصدر. لا يثبت وجود الاختبار اكتمال توصيف الواجهة. سجل [المسارات الكامل](MASARI_SOFTWARE_ARCHITECTURE_AR.md) يسمي العمليات الخمس والعشرين التي لا يقابلها تعريف طريقة ومسار في المواصفة.

## 15. البيانات والتخزين

قُرئ كتالوج PostgreSQL 18.3 المحلي داخل جلسة للقراءة وحدها. ظهرت **30 جدولًا و30 مفتاحًا أساسيًا و56 قيدًا مرجعيًا و75 فهرسًا وعرضان و16 دالة تطبيق و27 محفزًا غير داخلي و16 تعدادًا**. يفسر المخطط الأساس 26 جدولًا وتضيف ترحيلتان أربعة. يشرح [تقرير قاعدة البيانات](MASARI_DATABASE_TECHNOLOGIES_AR.md) بقية الترحيلات، وأثر احتساب NOT NULL وفهارس القيود ودوال pgcrypto، وكل علاقة ومفتاح. لم يُفحص محتوى أعمال حي.

تمر الوثيقة من فحص [document_upload.dart:25](../../masari_driver/lib/core/utils/document_upload.dart#L25) ثم [profile_controller.dart:154](../../masari_driver/lib/modules/profile/profile_controller.dart#L154) إلى حارس رفع مخصص، وتُفك إلى Buffer وتحفظ في BYTEA مع نوع المحتوى. يقارن الخادم بيانات الملف المكرر، ويحفظ file_url للإحالة إلى مسار الاسترجاع، ويقبل أيضًا تمثيل رابط وفق الفرع الموجود. لا دليل على اعتماد مخزن سحابي للصور. لا يثبت مسار الوثائق رفع كل نوع محتمل من الصور الشخصية.

## 16. الخرائط

يعرض flutter_map الهاتفين وتعرض Leaflet خريطة المدير. مصدر صور الشوارع الافتراضي OpenStreetMap، وتستخدم /geo/search و/geo/reverse اتصالات Nominatim وPhoton مع معالم بديلة. موقع الجهاز من Geolocator أو إدخال يدوي. [التقرير الجغرافي](MASARI_MAPS_GPS_REALTIME_AR.md) يفصل طلب الخلفية عن الرسم وإذن الجهاز عن دقة GPS ويفسر غياب إثبات مسار ملاحي.

## 17. التتبع اللحظي

القياس الجديد يمر بترشيح زمني ومكاني، ثم إرسال مع ACK أو مسار PUT. تقبل قاعدة البيانات الرصد الأحدث فقط. تُرسل تحديثات الرحلة للغرف المخوّلة، وتُحفظ عينات السجل منفصلة عن آخر موقع. تطابق واجهة الراكب هوية السائق والرحلة وترتيب الطابع الزمني. [tracking.socket.js:253](../../backend/src/sockets/tracking.socket.js#L253) و[passenger_ride_controller.dart:984](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L984) دليل التنفيذ. تُعد تعديلات الحداثة المحلية B ما لم يثبت السيناريو نفسه في سجل مؤرخ.

## 18. قنوات الاتصال

العقد الأساسي هو HTTP وJSON. تستخدم Flutter عميل Dio واللوحة Fetch. يستقبل العميل بيانات الملف الثنائية والتقرير بصيغة CSV، ويُحمّل Swagger واجهة HTML. تستخدم Socket.IO المصافحة والغرف، مع ضبط websocket وpolling على الهاتف. تؤدي محاولات إعادة الاتصال والسحب الدوري والمصالحة وظائف مختلفة. مثال حاسم أن الراكب يستطيع إعادة قراءة الرحلة من /rides/active إذا فاته حدث القبول، وفق [passenger_ride_controller.dart:747](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L747). لا يوجد ضمان تسليم دائم لكل حدث.

## 19. الأمان وحماية البيانات

الفحص وصفي ودفاعي. تشير كلمة «اختبار» إلى موضع حالة اختبار في الشجرة. يورد القسم 6 حصيلة الحزم تاريخيًا. عند غياب رابط اختبار خاص لا يُفترض نجاح مستقل لهذا الضابط.

| الوسيلة | الطبقة والبيانات المحمية وآلية العمل | الشاهد | الدرجة ودليل اختبار متاح |
|---|---|---|---|
| تجزئة كلمات المرور | الخادم يستخدم bcryptjs مع كلفة افتراضية 10 ومقارنة بالملخص. لا يستعيد النص من الملخص. | [password.js:10](../../backend/src/utils/password.js#L10) و23، [env.js:60](../../backend/src/config/env.js#L60) | A · [auth.test.js:100](../../backend/tests/auth.test.js#L100) و139 |
| توثيق الطلب | JWT وصول موقّع، فحص الانتهاء والنوع والمعرّف والإبطال وإصدار جلسات الحساب، ثم استعلام النشاط. | [jwt.js:109](../../backend/src/utils/jwt.js#L109) و[auth.middleware.js:38](../../backend/src/middlewares/auth.middleware.js#L38) | A · [auth.test.js:396](../../backend/tests/auth.test.js#L396) |
| التجديد والخروج | الافتراضي 7 أيام للوصول و30 للتحديث، قابلان للضبط. تُحفظ بصمة SHA-256 للتحديث ويُستهلك المفتاح عند التدوير. إبطال جماعي بعد تغيير كلمة المرور. | [env.js:56](../../backend/src/config/env.js#L56)، [jwt.js:159](../../backend/src/utils/jwt.js#L159)، [auth.service.js:353](../../backend/src/services/auth.service.js#L353) | A · [auth.test.js:287](../../backend/tests/auth.test.js#L287) |
| التخزين المحلي | SharedPreferences وlocalStorage لبيانات الجلسة. لا دليل على تشفير تطبيقي لهذه القيم أو استخدام مخزن مفاتيح آمن. | [passenger_auth_controller.dart:279](../../masari_passenger/lib/modules/auth/passenger_auth_controller.dart#L279) و[api.js:6](../../admin_dashboard/js/api.js#L6) | A للاستعادة · [MASARI_PHASE2_POST_MERGE_INTEGRATION_AR.md:148](../../documentation/MASARI_PHASE2_POST_MERGE_INTEGRATION_AR.md#L148) |
| الأدوار والصلاحيات | تُقرأ العضويات وصلاحيات vw_user_permissions. يعيد rbac.middleware التصدير من auth.middleware. تحرس اللوحة العرض والخادم العملية. | [auth.middleware.js:51](../../backend/src/middlewares/auth.middleware.js#L51) و152، [rbac.middleware.js:1](../../backend/src/middlewares/rbac.middleware.js#L1) | A · [rbac.test.js:163](../../backend/tests/rbac.test.js#L163) |
| ملكية الموارد | تفاصيل الرحلة للطرف أو لصاحب صلاحية إدارية مناسبة، وانتقال التنفيذ مقيد، واتصال الطوارئ بمالكه أو بنطاق عام. | [ride.service.js:880](../../backend/src/services/ride.service.js#L880) و828، [20261213_emergency_contact_ownership.sql:4](../../database/migrations/20261213_emergency_contact_ownership.sql#L4) | A جزئي · [MASARI_ADMIN_INTEGRATION_RECOVERY_AR.md:35](../../documentation/MASARI_ADMIN_INTEGRATION_RECOVERY_AR.md#L35) |
| المدخلات والاستعلام | دوال تحقق للحقل والتاريخ وحدود الموقع، وربط قيم SQL بمعلمات. الشروط المتغيرة تُبنى في الخدمات. لا يُستنتج أمان شامل من مثال واحد. | [driver.validator.js:99](../../backend/src/validators/driver.validator.js#L99) و363، [user.service.js:84](../../backend/src/services/user.service.js#L84) | B · [driver.test.js:188](../../backend/tests/driver.test.js#L188) |
| مرفقات السائق | JSON عام 10kb، ومسار وثائق بعد المصادقة والصلاحية 6mb، والملف بعد فك الترميز حتى 4 MiB. فحص صيغة Base64 والنوع وبداية البايتات. القراءة الإدارية documents.review. | [app.js:39](../../backend/src/app.js#L39)، [driver.routes.js:85](../../backend/src/routes/driver.routes.js#L85) و148، [documentAttachment.js:10](../../backend/src/utils/documentAttachment.js#L10) | A · [driver.test.js:572](../../backend/tests/driver.test.js#L572) |
| سجل التدقيق | يسجل الفاعل والإجراء والهدف والتغييرات. يقيد محفز UPDATE وتُحرس القراءة بصلاحية audit_logs.view. | [audit.service.js:1](../../backend/src/services/audit.service.js#L1)، [schema.sql:880](../../database/schema.sql#L880)، [user.routes.js:76](../../backend/src/routes/user.routes.js#L76) | A في قرارات مختبرة · [pricing.test.js:281](../../backend/tests/pricing.test.js#L281) |
| البيئة وCORS وHelmet | تهيئة الأصول وقواعد المحتوى والترويسات للمتصفح. يسمح الإعداد الافتراضي العام للأصل عند غياب قائمة مضبوطة. يحتاج نشر الإنتاج مراجعة مستقلة. | [env.js:12](../../backend/src/config/env.js#L12) و[app.js:13](../../backend/src/app.js#L13) و33 | B · لا اختبار نشر مستقل |
| حد محاولات الدخول | عداد في ذاكرة العملية حسب عنوان IP، حد 30 لكل نافذة 15 دقيقة لمسار الدخول. لا يُعمم على كل API. | [auth.routes.js:16](../../backend/src/routes/auth.routes.js#L16) و[rateLimiter.middleware.js:26](../../backend/src/middlewares/rateLimiter.middleware.js#L26) | B · لم يُختبر الحد الآن |
| أمن النقل | الخادم ينشئ HTTP والبيانان يسمحان بالاتصال الواضح. دعم SSL لقاعدة البيانات مشروط ويستخدم rejectUnauthorized:false عند تفعيله. لا إثبات TLS نهائي أو تحقق كامل من الشهادة. | [server.js:12](../../backend/server.js#L12)، [db.js:7](../../backend/src/config/db.js#L7)، [api_endpoints.dart:23](../../masari_driver/lib/core/constants/api_endpoints.dart#L23) | C للخيارات وG لضمان HTTPS/WSS |
| خصوصية المواقع | فحص الغرفة وملكية البث وتقريب قائمة المتاحين. سجل المتابعة الدقيق أوسع حساسية ويتطلب أدوات إدارة ومدة احتفاظ محددة. | [tracking.socket.js:72](../../backend/src/sockets/tracking.socket.js#L72) و220، [driverExtras.service.js:359](../../backend/src/services/driverExtras.service.js#L359) | B للمرشحات الحالية · [socket.tracking.test.js:249](../../backend/tests/socket.tracking.test.js#L249) |

التجزئة دالة أحادية الاتجاه للمقارنة، والترميز قابل للعكس دون سر، والتشفير يهدف إلى السرية باستخدام مفتاح. يحمي توقيع JWT سلامة الادعاءات وأصالتها وفق المفتاح، ولا يخفي محتواها. لا يوجد ما يبرر وصف هذه النسخة بتوقيع رقمي غير متماثل أو تشفير شامل. لا يثبت فحص توقيع ملفه الثنائي خلو محتواه من كل خطر. تظل خرائط جلسات [jwt.js:10](../../backend/src/utils/jwt.js#L10) محلية لعملية واحدة. يُستحسن مراجعة تدوير الأسرار وتخزين الرموز وسياسة الأصل والحماية أثناء النقل قبل أي تشغيل عام.

## 20. الخوارزميات وقواعد العمل

تعمل القواعد التالية على مدخلات محددة. تقيس أمثلة الأرقام أثر القاعدة ولا تكشف قيماً حية. يتضمن [تحليل الموقع](MASARI_MAPS_GPS_REALTIME_AR.md) الصيغ الرياضية الكاملة والسرعات والعتبات ومسارات الإرسال.

| القاعدة والتقنية | المدخلات والخطوات والمخرج | مثال أو حد | الموضع |
|---|---|---|---|
| المسافة الكروية · JS | تحويل الإحداثيات إلى راديان ثم Haversine. المسافة الخام للتنبيه، ومدورة بمنزلتين وحد 0.1 كم للتقدير. | 35 مترًا تبقى 35 للتنبيه، و0.1 كم للتسعير. | [calculateRawHaversineDistanceKm:17](../../backend/src/utils/geo.js#L17) و39 |
| الزمن · JS | تقسيم الكيلومترات على السرعة والضرب في 60 ثم السقف، دقيقة على الأقل. | 3 كم عند 30 كم/س تعطي 6 دقائق. | [estimateDurationMinutes:52](../../backend/src/utils/geo.js#L52) |
| التسعير · SQL | اختيار أكبر الحد الأدنى والأساس مضافًا إليه بدل المسافة والزمن، ثم ضرب الذروة والتقريب العشري. | فئة التأسيس الاقتصادية، 1.95 كم و4 دقائق ومعامل 1 تعطي 970. إذا انتهت بدقيقة تصبح 910. | [fn_calculate_fare:670](../../database/schema.sql#L670) و[MASARI_PHASE2_POST_MERGE_INTEGRATION_AR.md:173](../../documentation/MASARI_PHASE2_POST_MERGE_INTEGRATION_AR.md#L173) |
| ترشيح ومطابقة · JS وSQL | اعتماد وتوفر ونشاط وفئة صحيحة، حساب مسافة وفرز، إرسال عرض، ثم تحقق من القبول. | المرشح بلا موقع قد يبقى في نتيجة الدفع. لا تحسين رياضي شامل أو إسناد قسري للأقرب. | [createRideRequest:421](../../backend/src/services/ride.service.js#L421) و[listAvailableRideRequestsForDriver:598](../../backend/src/services/ride.service.js#L598) |
| اختيار المركبة · SQL | فحص الملكية ثم التحقق من النشاط والفئة بالمحفز. عند غياب الاختيار تُختار أول مركبة مناسبة بترتيب رقمها. | مركبتان مؤهلتان دون اختيار تؤديان إلى الأقل معرّفًا. تتحقق السعة عند إدارة المركبة. | [acceptRideRequest:731](../../backend/src/services/ride.service.js#L731)، [validateVehicleCapacity:292](../../backend/src/services/driver.service.js#L292) |
| آلة حالات الطلب · SQL | قفل ملف الراكب، تصفية المنتهي، والتحقق من غياب المعلّق والرحلة النشطة ثم pending أو رفض. | طلب ثانٍ متزامن ينتظر القفل، ويواجه حالة تعارض إذا بقي الأول معلقًا. الانتهاء يُنفذ أيضًا عند بعض القراءات. | [ride.service.js:207](../../backend/src/services/ride.service.js#L207) و500 و[schema.sql:357](../../database/schema.sql#L357) |
| حسم القبول · معاملة | قفل الطلب والسائق، اختبار pending والمهلة والتوفر ثم INSERT وحيد. تتحول حالة الطلب ويصبح السائق on_trip. | لا تسمح UNIQUE على request_id برحلتين للطلب ذاته حتى مع محاولتين. | [ride.service.js:709](../../backend/src/services/ride.service.js#L709)، [trg_fn_rides_before_insert:681](../../database/schema.sql#L681) و729 |
| آلة حالات الرحلة · PL/pgSQL | accepted ثم arriving ثم in_progress ثم completed. يسمح بالإلغاء من كل حالة غير نهائية ضمن الحراس، وتُثبت الأزمنة. | لا يجوز القفز من accepted مباشرة إلى completed. بعد النهاية يمنع المحفز تعديل الرحلة. | [trg_fn_rides_before_update:745](../../database/schema.sql#L745) |
| التوفر · JS وSQL | يفرض التحول إلى online اعتمادًا ومركبة مفعلة، ويمنع التغيير اليدوي أثناء on_trip، ويعيد المحفز التوفر عند الإنهاء. | اعتماد الوثائق لا يغير وحده حالة التوفر. online لا يثبت وصول GPS حديث. | [updateMyAvailability:705](../../backend/src/services/driver.service.js#L705) و[schema.sql:798](../../database/schema.sql#L798) |
| حداثة الرصد · Dart وJS | فحص الوقت والقيم ومقارنة آخر رصد، ثم UPSERT مشروط بالأحدث. | القراءة المتأخرة 70 ثانية لا تعامل كحركة حية عند تزويد زمنها. | [usableFix:46](../../masari_driver/lib/modules/home/driver_home_controller.dart#L46) و[tracking.socket.js:167](../../backend/src/sockets/tracking.socket.js#L167) |
| تنبيهات القرب · JS وSQL | تحديد الهدف حسب المرحلة وقياس مسافة خام ثم قفل وفحص إشعار الحدث قبل الحفظ. | قد تطلق 45 م في accepted تنبهين مختلفين، ولا تُعاد نفس فئة التنبيه إذا وُجد سجلها. | [evaluateRideProximity:47](../../backend/src/services/proximity.service.js#L47) و10 |
| الولاء · PL/pgSQL | عند الإكمال فقط، floor للأجرة النهائية × معدل كل مئة ÷ 100. تحديث الرصيد وتسجيل الموجب مرة واحدة. الاستبدال بقفل واختبار كفاية الرصيد. | 910 بمعدل واحد تعطي 9 نقاط. مكافأة تكلف 7 تترك 2 إذا كان الرصيد السابق 9. | [schema.sql:813](../../database/schema.sql#L813) و[fn_redeem_reward:941](../../database/schema.sql#L941) |
| العمولة والمحفظة · JS | آخر 100 رحلة مكتملة للسائق على الأكثر. تقريب الأجرة والعمولة وطرحها، مع معدل احتياطي 0.15 ثم طرح فكة الذاكرة. | عند 1000 ومعدل 0.15 يبقى 850 قبل الفكة. الرصيد المعروض لا يمثل سجل تسويات شاملًا. | [getDriverWalletSummary:36](../../backend/src/services/driverExtras.service.js#L36) و62 و123 |
| اكتمال الملف · Dart | اختيار مركبة بأعلى عدد من الاستمارة والتأمين المقبولين للتقديم، وترجيح النشطة عند تعادل، ثم عد الهوية الشخصية والمركبة وأربع وثائق. | أربعة عناصر متحققة من ستة تعني ثلثي المؤشر. تشمل المقدمة للمراجعة، فلا تعني الاعتماد. | [_reviewVehicle:64](../../masari_driver/lib/modules/auth/screens/pending_approval_screen.dart#L64) و105 و162 |
| الصلاحية والنسخة · Dart وJS | الأحدث بأعلى document_id لنفس النوع والمركبة والسائق. رفض المرفوض أو المنتهي عند حساب التقدم. فحص تاريخ مستقبلي عند تزويد انتهاء الوثيقة. | رفع نسخة أحدث يجعل مراجعة السابقة تعيد 409. غياب تاريخ اختياري لا يعني تحققًا خارجيًا من الوثيقة. | [pending_approval_screen.dart:40](../../masari_driver/lib/modules/auth/screens/pending_approval_screen.dart#L40)، [driver.validator.js:297](../../backend/src/validators/driver.validator.js#L297)، [driver.service.js:1287](../../backend/src/services/driver.service.js#L1287) |
| تسلسل القرارات · JS وSQL | قفل صف السائق ثم الوثيقة وفحص is_current، تسجيل تغيّر القرار وإشعاره. يتطلب الرفض سببًا. لقرار الحساب قفل وفحص مستقلان. | لا يقتضي اكتمال المؤشر موافقة تلقائية. يُمنع تعليق أو رفض السائق المنفذ لرحلة. القرار المطابق قد يعاد دون إشعار جديد. | [updateDriverApprovalStatus:1067](../../backend/src/services/driver.service.js#L1067) و1265، [driver.validator.js:418](../../backend/src/validators/driver.validator.js#L418) |
| منع تكرار الرفع · SQL | قفل السائق ومطابقة بيانات الوثيقة والمركبة والنوع والمحتوى الفعلي قبل الإدراج. | مطابقة نفس البايتات والبيانات تعيد مرجعًا موجودًا. تغير بيانات الوثيقة قد ينشئ نسخة أخرى. | [uploadDriverDocument:552](../../backend/src/services/driver.service.js#L552) و585 |
| مصالحة النتائج · Dart | زيادة رقم مراجعة التسعير وإسقاط الرد السابق إن تغيّر المسار، ومراجعة الحالة بعد نتيجة انتقال غير مؤكدة. | الرد الأقدم لا يستبدل تقدير الوجهة الأخيرة. لا يثبت ذلك تطابق السعر حتى لحظة التأكيد. | [estimateFare:617](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L617)، [ride_controller.dart:315](../../masari_driver/lib/modules/rides/ride_controller.dart#L315) |

النتيجة خوارزميات قائمة على القواعد وصيغ عددية وفرز وآلة حالات. لا يوجد دليل على حل مسألة تحسين أسطول أو تدريب أو استدلال آلي في الخدمة. لا تُصنّف تسمية «ذكي» كآلية تقنية.

## 21. أدوات التطوير والتصميم

| الفئة | الأدوات | قوة الدليل |
|---|---|---|
| تطوير مثبت | Flutter وDart وNode.js وnpm وGradle وAndroid SDK وGit وPostgreSQL وpg | A مستند إلى المداخل والأقفال ونتائج البناء السابقة وقراءة البيئة. الإصدارات في الجرد. |
| أدوات لها شاهد تاريخي | Chrome وChrome DevTools Protocol وADB وAndroid Emulator وأدوات Flutter وpsql | A للبيئات المبينة في القسم 6. تؤكد أوامر إعداد قاعدة نوفمبر مسار psql في [MASARI_ADMIN_COMPREHENSIVE_AUDIT_AR.md:315](../../documentation/MASARI_ADMIN_COMPREHENSIVE_AUDIT_AR.md#L315) |
| أدوات مساندة مكتوبة | PowerShell وPuppeteer وPython للأتمتة وSwagger UI لعرض المواصفة | B بحسب الاستدعاءات، وC للجوانب المعتمدة على تحميل مورد خارجي دون شاهد عرض. |
| متاحة محليًا | VS Code عبر code.cmd، Android Studio وJBR 21.0.10 وpgAdmin 4 ضمن PostgreSQL | G لاختيار المحرر أو تنفيذ الإدارة من pgAdmin. تثبيت الأداة لا يثبت دورها في التطوير. |
| موثقة فقط | Figma وLucidchart وDraw.io وJira وTrello وPostman | E وفق صفحتي 15 و16 من PDF. تعذر التحقق من الاستخدام الفعلي. |
| مهيأة أو مجهولة | Render في fainul-masari، Docker وخطوط CI/CD | C لملف Render في النسخة الجانبية. G لتشغيله الفعلي ولبقية وسائل النشر. |
| توصيات مستقبلية | قياس حمل متزامن، وتحقق ميداني من GPS، وفحص تلقائي لاتساق العقد | مقترحات خاصة بالمراجعة، لا تدخل في قائمة الأدوات المستخدمة. |

## 22. الاختبار وضمان الجودة

قيس تعريف الحالات مباشرة من استدعاءات it وtest وtestWidgets، دون إعادة تنفيذ. في الواجهة الخلفية 13 ملفًا و49 تعريفًا ثابتًا، وفي السائق 9 والراكب 6. قد يختلف العدد التنفيذي عند وجود تكرار ديناميكي. لا تتضمن حصيلة 7 و4 المعلنة في تقرير 22 ديسمبر إثباتًا مستقلًا لتشغيل ملفّي حداثة الموقع غير المتتبّعين في حالتهما الحالية. لا تُعد زيادة التعريفات دليل نجاح.

| ملف الاختبار | تعريفات ظاهرة | النطاق |
|---|---|---|
| [backend/tests/admin.phase6.test.js:1](../../backend/tests/admin.phase6.test.js#L1) | 4 | قرارات الإدارة وفصل التفويض والتقارير |
| [backend/tests/auth.test.js:1](../../backend/tests/auth.test.js#L1) | 6 | الدخول والتجديد والإبطال |
| [backend/tests/driver.test.js:1](../../backend/tests/driver.test.js#L1) | 7 | الملف والمركبات والوثائق والموقع |
| [backend/tests/e2e.openapi.test.js:1](../../backend/tests/e2e.openapi.test.js#L1) | 2 | عقد API وتسلسل الرحلة |
| [backend/tests/geo.test.js:1](../../backend/tests/geo.test.js#L1) | 3 | المعالم ودقة المسافة |
| [backend/tests/health.test.js:1](../../backend/tests/health.test.js#L1) | 5 | استجابة الصحة وربط القاعدة |
| [backend/tests/pricing.test.js:2](../../backend/tests/pricing.test.js#L2) | 4 | التقدير وتغيير القواعد |
| [backend/tests/proximity.test.js:1](../../backend/tests/proximity.test.js#L1) | 1 | تزامن التنبيهات ومنع التكرار |
| [backend/tests/rbac.test.js:1](../../backend/tests/rbac.test.js#L1) | 3 | الأدوار ورفض غير المخول |
| [backend/tests/ride.test.js:1](../../backend/tests/ride.test.js#L1) | 4 | الطلب والقبول والحالات |
| [backend/tests/safety.test.js:1](../../backend/tests/safety.test.js#L1) | 5 | التقييم والشكاوى والطوارئ |
| [backend/tests/socket.tracking.test.js:1](../../backend/tests/socket.tracking.test.js#L1) | 2 | مصافحة وغرف ورصد ورفض القديم |
| [backend/tests/system.test.js:1](../../backend/tests/system.test.js#L1) | 3 | الولاء والتنبيهات والإعدادات |
| [masari_driver/test/document_upload_test.dart:1](../../masari_driver/test/document_upload_test.dart#L1) | 3 | الترويسة والحجم والنسخ |
| [masari_driver/test/location_freshness_test.dart:1](../../masari_driver/test/location_freshness_test.dart#L1) | 2 | اختبار وحدة للرصد المتقادم والحدود |
| [masari_driver/test/ride_requests_test.dart:1](../../masari_driver/test/ride_requests_test.dart#L1) | 3 | العروض والتعافي من رد القبول |
| [masari_driver/test/widget_test.dart:1](../../masari_driver/test/widget_test.dart#L1) | 1 | Widget لظهور الدخول دون رمز |
| [masari_passenger/test/fare_estimate_test.dart:1](../../masari_passenger/test/fare_estimate_test.dart#L1) | 3 | تقادم التسعيرة واستعادة الطلب |
| [masari_passenger/test/location_freshness_test.dart:1](../../masari_passenger/test/location_freshness_test.dart#L1) | 2 | اختبار وحدة للرصد المتقادم والحدود |
| [masari_passenger/test/widget_test.dart:1](../../masari_passenger/test/widget_test.dart#L1) | 1 | Widget لظهور الدخول دون رمز |

- **وحدة وWidget.** تستخدم اختبارات Flutter حالات رصد مصطنعة ونماذج واستعادة ومضاهاة شاشات دون جلسة. يختبر geo.test.js:71 المسافات القريبة بمعزل عن العرض.
- **تكامل وAPI.** يستخدم الخادم node:test وnode:assert وطلبات HTTP وعميل Socket.IO. اختبارات التتبع تفحص العضوية وحالة الرحلة، وتتحقق اختبارات SQL والتكامل من آثار الكتابة على بيئة اختبار. لا دليل على Supertest.
- **من طرف إلى طرف.** يمر e2e.openapi.test.js عبر واجهات الخادم، وتضيف [admin-journey.cjs:1](../../scripts/admin-journey.cjs#L1) و[mobile-journey.cjs:1](../../.admin-review/recovery/mobile-journey.cjs#L1) أتمتة متصفح. يفرّق التقرير بين رحلة نُفّذت على مستوى HTTP ورحلة من الشاشات الثلاث.
- **فحص وظيفي ومحاكي.** تسجل تقارير المراحل تفاعلات ولقطات ومراجعات بصرية، بعضها مؤتمت، ولا تسمح بتصنيف كل خطوة اختبارًا يدويًا. يثبت محاكي Android وظائف منتقاة. لا وثيقة كافية لرحلة ميدانية كاملة على هاتفين حقيقيين.

## 23. إدارة الإصدارات

النسخ المحلية للأدوات وملفات الأقفال في [الجرد](MASARI_TECHNOLOGY_INVENTORY_AR.md). يوجد عنوان بعيد يشير إلى GitHub وتاريخ دمج، ولم يُستعلم عن حالة المستودع البعيد. لا يثبت وجود origin/main نشرًا، ولا يربط Git المجلدات غير المتتبعة تلقائيًا بالالتزام. يجب تحديد الفرع والالتزام والتعديلات المحلية عند إعادة إنتاج الأرقام.

## 24. الحكم المعماري

يتكوّن النظام من عملاء مستقلين وخلفية أحادية معيارية بطبقات وتطبيق قواعد داخل PostgreSQL. تشترك المجالات في server.js ومخطط وPool. تستدعي المتحكمات الخدمات، وتظهر استثناءات مباشرة داخل report.routes وadminOperations.routes. لا تثبت البنية MVC خالصًا أو خدمة مستقلة لكل مجال أو Repository عامًا. يوضح [تقرير المعمارية](MASARI_SOFTWARE_ARCHITECTURE_AR.md) أين تنتهي مسؤولية كل طبقة. تقيّد الذاكرة المحلية ومزامنة صلاحيات الجلسات وتصفية المرشحين داخل العملية قابلية التوسع قبل اختبارات الحمل.

## 25. مخططات النظام

يتضمن [ملف المعمارية والمخططات التسعة](MASARI_SOFTWARE_ARCHITECTURE_AR.md) البنية والمكدس والسياق والتكامل وتدفق البيانات وتسلسل الرحلة والتتبع والتفويض وعلاقات المجالات. تُقرأ المخططات مع سجل HTTP، ومع [جدول الأحداث والغرف](MASARI_MAPS_GPS_REALTIME_AR.md) و[المراجع الخارجية للبيانات](MASARI_DATABASE_TECHNOLOGIES_AR.md). لا ترمز الأسهم إلى ضمان اتصال شبكي دائم.

## 26. مطابقة وثائق التخرج

تبيّن صفحات الملف 7 و14–16 و24–25 حاجة تصحيح وصف واجهة المدير ومزود المسافة وقناة الأحداث والإشعارات. لم يظهر اسم The End project.pdf حرفيًا. قارنت المراجعة الملف العربي ذي 34 صفحة بنسخة العمل وقارنت جدولي Word الوصفيين، وفي كل منهما 27 عنوان جدول. [مصفوفة الصفحات والجداول والتعديلات المقترحة](MASARI_RESEARCH_IMPLEMENTATION_COMPARISON_AR.md) تعرض حدود ما أمكن استخراجه.

## 27. التقنيات القديمة وغير المستخدمة

يُصنف مسار MySQL ومجلد fainul-masari والواجهة القديمة F بالنسبة إلى تطبيق الجذر. فُحصت الحزم والسكربتات الجانبية دون اعتمادها جزءًا من التشغيل الحالي. توجد firebase_messaging وgoogle_maps_flutter وcupertino_icons وlucide بدرجة D وفق جرد المشاريع، وpath_provider في وحدة كاش جزئية B لم يتأكد ربطها بمكوّن الخريطة الحالي. لا ينبغي حذف تبعية اعتمادًا على جرد ثابت وحده. لا تغيير في هذه المراجعة.

## 28. حدود الإثبات

تعذر التحقق من الاستخدام الفعلي لتطبيق iOS، أو نشر Docker وCI/CD، أو FCM وإشعارات الخلفية، أو مشاركة رابط خارجي للرحلة، أو حفظ أماكن شخصية لكل حساب، أو دفع إلكتروني وتسوية مالية، أو حجز مقعد باص فعلي، أو نجاح مزوّدي الخرائط في الشبكة الحالية. لا يثبت بدء نشاط Android دقة GPS أو استمرارية التتبع في الخلفية، ولا يثبت رسم خط وجود محرك طرق.

## 29. ما يُعتمد في البحث

يُقدّم Flutter وDart وGetX وDio، وReact وJavaScript وJSX وHTML وCSS وTailwind، وNode.js وExpress وpg وPostgreSQL وSQL وPL/pgSQL، وHTTP وJSON وSocket.IO، وGeolocator وflutter_map وLeaflet وOpenStreetMap، وJWT وbcryptjs والأدوار والصلاحيات. تُذكر الخدمات الخارجية بوصفها تكاملات مبرمجة مع حدودها، وKotlin لمعاينة PDF، وGit وأدوات الاختبار والتوثيق بحسب الدور. تُترك الأسماء الدقيقة للحزم الثانوية للملاحق.

## 30. توصيات مرتبة حسب أثرها

| الأولوية | الملاحظة المبنية على الشيفرة | ما ينبغي حسمه بعد التدقيق |
|---|---|---|
| قبل تسليم البحث | فروق C# وخرائط Google وFCM والدفع والجدولة | تصحيح النص والرسوم وقاموس البيانات وربط الادعاءات بمرحلة تحقق محددة. |
| قبل العرض العملي | تجارب سابقة أخفقت في جلب الخلفية، وتختلف المسافة المباشرة عن الطريق | اختبار المزود والإذن ميدانيًا، وعرض التقدير بصفته تقديرًا قابلًا للاختلاف. |
| قبل تشغيل عام | HTTP واضح محتمل، رموز مخزنة محليًا، إعدادات CORS وTLS قابلة للضبط، وموقع دقيق | تحديد سياسة نقل آمن وحفظ الأسرار وإبطال الجلسات وفترات الاحتفاظ والحاجة لمعالجة الموقع لدى طرف خارجي. |
| سلامة القرار | يُعالج اكتمال التقديم والاعتماد ومراجعة الوثائق وتفعيل المركبة بصورة منفصلة | تثبيت السياسة المطلوبة صراحة واختبار الحالات الحدية مثل انتهاء الرخصة وتغير صلاحية المراجع. |
| اتساق التكامل | تباين نصف قطر الدفع والسحب والإبراز، وفجوة المواصفة وتعدد مسارات الإنشاء | توحيد دلالات الأهلية والتواريخ ومقارنة تسجيل المسارات بوصفها آليًا في بيئة اختبار منفصلة. |
| قابلية إعادة الإنتاج | سكربت إعداد يشير إلى مخطط موازٍ، واستيراد PostCSS عابر | تعيين مصدر مرجعي لقاعدة التطوير وتوثيق تسلسل الترحيلات وفحص البناء من الأقفال في نسخة معزولة مستقبلًا. |
| قبل التوسع | خرائط الذاكرة المحلية والغرف واسترجاع المرشحين قبل الفرز | قياس الحمل وحدود القاعدة ومدة وصول الحدث واستعادة الحالة بعد انقطاع الشبكة قبل التوسع لعدة عمليات. |

## 31. المراجع

تعتمد الحقائق التنفيذية على الروابط المحلية المرفقة. تشرح [المراجع الرسمية المرقمة في الفصل الأكاديمي](MASARI_ACADEMIC_TOOLS_AND_TECHNOLOGIES_AR.md) الأسس التقنية دون أن تُستخدم لإثبات تركيب مكتبة في المشروع. المراجع التاريخية موضحة في القسم 6 والمقارنة في القسم 26.

## 32. ملحق الأدلة البرمجية وحالة البداية

| المسألة | سلسلة قابلة للمراجعة |
|---|---|
| طلب رحلة | passenger_ride_controller.dart:702 ← ride.routes.js:25 ← ride.controller.js:8 ← ride.service.js:202 ← schema.sql:275 |
| قرار السائق | people.jsx:113 ← driver.routes.js:117 ← driver.controller.js:138 ← driver.service.js:1056 ← auth_controller.dart:33 |
| آخر موقع | driver_home_controller.dart:200 ← socket_service.dart:216 ← tracking.socket.js:253 و320 ← passenger_ride_controller.dart:984 |
| التكلفة | pricing.service.js:335 و369 ← schema.sql:670 ← ride.service.js:837 ← schema.sql:745 و813 |
| التقرير | reports.jsx:12 ← report.routes.js:41 ← rides وusers وvehicles ← CSV في السطر 66 |

### حالة الشجرة قبل إنشاء المجلد

```text
## recovery/masari-phase1
 M admin_dashboard/src/driver-documents.jsx
 M admin_dashboard/src/people.jsx
 M admin_dashboard/src/shared.jsx
 M backend/src/app.js
 M backend/src/controllers/auth.controller.js
 M backend/src/controllers/driver.controller.js
 M backend/src/docs/openapi.spec.js
 M backend/src/routes/driver.routes.js
 M backend/src/services/auth.service.js
 M backend/src/services/driver.service.js
 M backend/src/services/driverExtras.service.js
 M backend/src/sockets/tracking.socket.js
 M backend/src/validators/driver.validator.js
 M backend/tests/driver.test.js
 M backend/tests/socket.tracking.test.js
 M docs/MASARI_COMPREHENSIVE_SYSTEM_AUDIT.txt
 M masari_driver/lib/core/network/socket_service.dart
 M masari_driver/lib/core/services/reverse_geocoding_service.dart
 M masari_driver/lib/models/driver_extra_models.dart
 M masari_driver/lib/modules/auth/auth_controller.dart
 M masari_driver/lib/modules/auth/screens/pending_approval_screen.dart
 M masari_driver/lib/modules/home/driver_home_controller.dart
 M masari_driver/lib/modules/home/screens/driver_home_screen.dart
 M masari_driver/lib/modules/home/widgets/ibb_interactive_map.dart
 M masari_driver/lib/modules/profile/profile_controller.dart
 M masari_driver/lib/modules/profile/screens/driver_documents_screen.dart
 M masari_driver/lib/modules/rides/ride_controller.dart
 M masari_driver/lib/modules/rides/screens/active_ride_screen.dart
 M masari_driver/lib/modules/vehicles/screens/vehicles_screen.dart
 M masari_driver/lib/modules/vehicles/vehicle_controller.dart
 M masari_driver/test/document_upload_test.dart
 M masari_passenger/lib/core/network/socket_service.dart
 M masari_passenger/lib/modules/home/screens/passenger_home_screen.dart
 M masari_passenger/lib/modules/home/widgets/ibb_interactive_map.dart
 M masari_passenger/lib/modules/rides/passenger_ride_controller.dart
 M masari_passenger/lib/modules/rides/screens/passenger_active_ride_screen.dart
?? .admin-review/
?? .masari-local-run/
?? admin_dashboard/dist/
?? documentation/MASARI_PHASE3_DRIVER_ONBOARDING_AR.md
?? documentation/phase3/
?? documentation/phase3_1/
?? masari_driver/test/location_freshness_test.dart
?? masari_passenger/test/location_freshness_test.dart
```

### نتيجة التحقق في 24 ديسمبر 2026

تطابق الفرع والالتزام وحالة `git status --short --branch` مع سجل البداية بعد استثناء سطر الإضافة الوحيد `?? documentation/technology_audit/`. بقيت إحصائية التعديلات السابقة عند 36 ملفًا و1086 إضافة و924 حذفًا، وظل ناتج `git diff --cached --stat` فارغًا. وتطابقت البصمة المجمعة لمحتوى 11620 ملفًا سابقًا أمكن قراءته من قائمة `git ls-files -mo --exclude-standard` بعد استبعاد مجلد التدقيق. لا يشمل فحص البصمات الملفات المتجاهلة أو التغييرات اللاحقة لوقت المراجعة.

شمل فحص التوثيق ملفات Markdown العشرة بترميز UTF-8، و1032 إحالة محلية باحتساب التكرار، وعدد أعمدة الجداول وحدود أسطر الإحالات. اجتازت المخططات التسعة فحص صياغة Mermaid دون تقييم مظهرها بعد العرض. وعند مطابقة الطريقة والمسار بعد توحيد أسماء المعاملات، وافقت 100 عملية موثّقة تحت `/api/v1` تعريفات الخادم، إضافة إلى `GET /health` الجذري. تبقى 25 عملية تحت بادئة الإصدار خارج المواصفة. لم تُرسل طلبات تشغيل للتحقق من هذه العمليات.
