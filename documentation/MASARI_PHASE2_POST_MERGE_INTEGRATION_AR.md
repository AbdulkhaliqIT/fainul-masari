# مساري | المرحلة الثانية — تحقق التكامل بعد الدمج واستعادة الانحدارات

تاريخ بدء الفحص السابق 15 ديسمبر 2026. استؤنف التنفيذ في 18 ديسمبر 2026 بتوقيت `Asia/Aden`.

## 1. الملخص التنفيذي

**نجحت دورة الرحلة الأساسية من الواجهات الثلاث بعد الإصلاح.** نُفذت جلسات راكب وسائق ومدير مستقلة على PostgreSQL تطويرية معزولة. شمل الاختبار البحث العربي، إنشاء طلب واستعادته وإلغاءه، إنشاء طلب جديد، قبول السائق، متابعة المدير، بدء الرحلة، إغلاق التطبيقين بنسختيهما الويب وإعادة فتحهما، الإنهاء والتقييم والتقرير. اختلف معرف الطلب عن معرف الرحلة. أثبتت اختبارات التتبع بإحداثيات محاكية إطلاق تنبيهَي 200 و50 مترًا مرة واحدة. نجح الخادم 46/46 بعد الإصلاح مقابل 42/42 قبله. نجح الراكب 4/4 بعد إضافة اختبارين والسائق 4/4.

عُولجت عيوب في دقة التتبع المترية، معالجة الإحداثيات، تكرار الإشعارات، استعادة طلب معلق، إدارة غرف الرحلة والتزامن بين التسعير والعناوين. ما زالت خلفية الخرائط الخارجية غير متاحة من شبكة الجهاز. الأماكن المحفوظة الشخصية غير منفذة رغم عنوان التزام الفريق. اكتمل بناء APK وتثبيت التطبيقين، لكن واجهة نظام المحاكي تعطلت، فلا يثبت ذلك تسجيل الدخول الميداني على Android.

**التصنيف** ✅ نجاح فعلي، 🟡 تحقق جزئي، 🔴 فشل فعلي، ⚪ تعذر التحقق، 🔵 قراءة الكود فقط. محاكاة موقع GPS أو اختبار Web لا تمثل اختبارًا ميدانيًا في شوارع إب.

## 2. التاريخ والفرع والالتزام

- الفرع `recovery/masari-phase1`، وHEAD `a824e73ee93a3943d2fba7865cc8bd8d7e542790`.
- الدمج `a824e73 Merge remote-tracking branch 'origin/main' into recovery/masari-phase1`، والداه `37285c3d3ce5767a496b42ea8beafa2497f916ae` و`1810cf5df8948f813b2f8a0ee4e2647997a17125`.
- نقطة الالتقاء `54c7f27212069f7922546084f38cb4f839d5f743`. نتيجة `git merge-base --is-ancestor 1810cf5 HEAD` هي 0. طرف origin/main المسجل محليًا `1810cf5` بعنوان `Add auto-location sync, saved places, and full passenger features`.
- نُفذت status وbranch -a وlog --graph --oneline --decorate وdiff وremote -v. عنوان origin `https://github.com/AbdulkhaliqIT/fainul-masari.git`.

## 3. نتيجة الدمج والحالة السابقة

تعديل `backend/src/sockets/tracking.socket.js` الذي يعيد `ride:<id>` في ACK ويضيف قائمة الغرف البديلة كان موجودًا قبل هذا الفحص، واحتفظت به. تعديل `docs/MASARI_COMPREHENSIVE_SYSTEM_AUDIT.txt` وكشوف التشغيل المحلية كانت موجودة أيضًا. بين `37285c3` والدمج، تغيّرت واجهات التتبع والبحث وحالة الرحلة، وظلت إصلاحات المسارات والصلاحيات والتسعير الأساسية مثبتة، بدليل اختبارات الخادم والواجهات. لم ينفذ reset أو clean أو push أو merge جديد.

## 4. جرد تحديث الفريق

مقارنة `git diff --name-status 54c7f27 1810cf5` أظهرت 28 ملفًا منها إضافتان و26 تعديلًا وصفر حذف.

- الإضافتان `backend/src/routes/geo.routes.js` و`fainul-masari/backend/src/routes/geo.routes.js`.
- في `backend/src/` وكذلك `fainul-masari/backend/src/` تعدلت `routes/index.js`، `services/driver.service.js`، `services/driverExtras.service.js`، `services/proximity.service.js`، `services/ride.service.js`، `sockets/tracking.socket.js`.
- في `masari_driver/lib/` تعدلت `core/constants/api_endpoints.dart`، `core/network/socket_service.dart`، `core/services/reverse_geocoding_service.dart`، `modules/home/driver_home_controller.dart`، `modules/rides/ride_controller.dart`، `modules/rides/screens/active_ride_screen.dart`.
- في `masari_passenger/lib/` تعدلت `core/constants/api_endpoints.dart`، `core/network/socket_service.dart`، `core/services/reverse_geocoding_service.dart`، `main.dart`، `modules/home/screens/passenger_home_screen.dart`، `modules/home/widgets/ibb_interactive_map.dart`، `modules/rides/passenger_ride_controller.dart`، `modules/rides/screens/passenger_active_ride_screen.dart`.
- لم يتضمن التحديث تعديلات مباشرة على React أو SQL. استُخدم خادم `backend/` الجذري وفق README. النسخة المتداخلة ليست نقطة تشغيل المشروع المعتمدة.

## 5. خط أساس معزول

في 15 ديسمبر أُنشئت قواعد `masari_phase2_baseline` و`masari_phase2_ui` و`masari_phase2_after` في عنقود 55442 وسُجلت نتائجها كمرجع تاريخي. في 18 ديسمبر أُنشئت قواعد مستقلة جديدة `masari_phase2_20261218_baseline` و`masari_phase2_20261218_ui` و`masari_phase2_20261218_after` و`masari_phase2_20261218_postfix` و`masari_phase2_20261218_e2e`. ضُبط `DB_NAME` لكل اختبار. خادم ما قبل الإصلاح 5521، خادم التكامل النهائي 5524، خادم القياسات المباشرة 5527، واجهتا Web بعد الإصلاح 5525 و5526. بقيت `masari_db` خارج اختبارات هذه المرحلة.

طُبّق `database/schema.sql` ثم `20261122_admin_operations.sql` ثم `20261125_pricing_integrity.sql` ثم `20261202_driver_document_attachments.sql` ثم `20261213_emergency_contact_ownership.sql` باستخدام psql مع `ON_ERROR_STOP=1`. لم توجد ترحيلات أحدث. أعاد health حالة connected وعدد 30 جدولًا بتوقيت Asia/Aden. PostgreSQL 18.3، Flutter 3.41.8. السجلات في `.masari-local-run/phase2-current/`. محاولة Flutter الأولى واجهت صلاحية lockfile داخل SDK، ثم أُعيدت الأوامر بصلاحية SDK المناسبة.

## 6. الاختبارات قبل الإصلاح وبعده

| الأمر | قبل | بعد | الدليل |
|---|---|---|---|
| Backend `npm test` | ✅ 42/42، 11 مجموعة، 21.67 ثانية | ✅ 46/46، 12 مجموعة، 0 فشل أو تجاوز، 36.15 ثانية | `before-backend.log`, `final-backend-all.log` |
| Passenger `flutter analyze --no-pub` | 🟡 تنبيه إهمال SimpleAttributionWidget، 0 أخطاء ترجمة | 🟡 تحليل بلا أخطاء ترجمة، بقي تنبيه الإهمال السابق وحده بعد تصحيح الأقواس | سجلات `recheck-before` و`after` و`final-passenger-analyze-retry.log` |
| Passenger `flutter test --no-pub` | ✅ 2/2 | ✅ 4/4 | `recheck-before-masari_passenger-test.log`, `final-passenger-test.log` |
| Driver `flutter analyze --no-pub` | 🟡 تنبيه إهمال، 0 أخطاء ترجمة | 🟡 التنبيه نفسه، 0 أخطاء ترجمة | `recheck-before-masari_driver-analyze.log`, `after-masari_driver-analyze.log` |
| Driver `flutter test --no-pub` | ✅ 4/4 | ✅ 4/4 | `recheck-before-masari_driver-test.log`, `after-masari_driver-test.log` |
| Passenger `flutter build web` | ✅ 147.3 ثانية | ✅ 129.6 ثانية ثم إعادة بناء النسخة النهائية 82.7 ثانية | `recheck-before-masari_passenger-build-web.log`, `final-passenger-build-web.log` |
| Driver `flutter build web` | ✅ 153.1 ثانية | ✅ 116.9 ثانية | `recheck-before-masari_driver-build-web.log`, `after-masari_driver-build-web.log` |
| React `npm run build` | ✅ سجل 15 ديسمبر وإعادة البناء قبل الفحص | ✅ بعد الفحص | `before-admin-build.log` في phase2، `final-admin-build.log` |
| Passenger `flutter build apk --debug` | ✅ 81.6 ثانية، سجل 15 ديسمبر | ✅ 78.0 ثانية ثم إعادة بناء النسخة النهائية 60.0 ثانية | `masari_passenger-apk.log` في phase2 و`final-passenger-build-apk.log` |
| Driver `flutter build apk --debug` | ✅ 166 ثانية، سجل 15 ديسمبر | ✅ 57.2 ثانية | `masari_driver-apk.log` في phase2 و`after-masari_driver-build-apk.log` |

لم تُحذف اختبارات. عُزلت بيانات الاختبارات عن قاعدة التشغيل. تحذيرات wasm في بناء JavaScript غير مانعة.

## 7. المشكلات المثبتة وأسبابها والإصلاحات

| العملية | قبل الإصلاح | المشكلة | التعديل | بعد الإصلاح | الدليل | الملف المسؤول |
|---|---|---|---|---|---|---|
| إحداثيات reverse | 🔴 lat=&lng= أعاد 200 وعنوانًا خاطئًا | Number('') يساوي صفرًا | رفض المدخلات الفارغة | ✅ 400 INVALID_COORDINATES | `geo-before.jsonl`, `geo-after.jsonl`, `geo.test.js` | `geo.routes.js` |
| الاسم الجغرافي مع عطل المزود | 🔴 جامعة إب أعادت شارع الجامعة التقريبي وخُزن دائمًا | لا اعتماد على معلم القاعدة وcache للبديل | معلم قريب موثق، مصدر واضح وTTL ساعة للعناوين الخارجية | ✅ عنوان البوابة من locations، محاكاة عودة المزود | `geo-after.jsonl`, `geo.test.js` | `geo.routes.js`, `reverse_geocoding_service.dart` للتطبيقين |
| ترتيب البحث | 🟡 خطر نتائج غير دقيقة | عدم تقييد موقع Photon ومفتاح تكرار العرض فقط | تقديم القاعدة وترتيب محدد، إحداثيان للمقارنة وتقييد ضمن اليمن | ✅ بحث عربي واختبار استبعاد خارج اليمن | `geo.test.js`, `journey-after.json` | `geo.routes.js` |
| تنبيه أقل من 50 مترًا | 🔴 نقطة تبعد 11م أعادت 100م | حد التسعير 0.1كم استُخدم للتتبع | Haversine خام للتتبع، إبقاء حد التسعير | ✅ 11م وتنبيه واحد | `api-resilience-after.jsonl`, `api-proximity-final.jsonl` | `utils/geo.js`, `proximity.service.js`, `tracking.socket.js` |
| التكرار بعد إعادة تهيئة الخدمة | 🔴 إشعاران أصبحا أربعة | Set مؤقت في الذاكرة | قفل سجل الرحلة وإدراج التنبيه ذريًا في DB | ✅ 2 ثم 2 بعد إعادة تحميل الوحدة، اختبار متزامن | `proximity-before.jsonl`, `proximity-after.jsonl`, `proximity.test.js` | `proximity.service.js` |
| غرفة رحلة مكتملة | 🔴 join للرحلة 1 المكتملة وغياب ACK للمغادرة | غياب تحقق النشاط وleave | رفض غير النشطة، مغادرة الغرفتين بعد الإنهاء | ✅ رفض join وإقرار leave | `tracking-before.jsonl`, `socket.tracking.test.js` | `tracking.socket.js`, `ride.service.js` والتطبيقان |
| موقع قديم بلا ride_id | 🔴 قُبل رصد بتاريخ يناير فوق آخر نقطة | اعتماد now() دون مقارنة | observed_at ومقارنة الطابع، الصلاحية والاعتماد | ✅ STALE_LOCATION ورفض غير السائق | `tracking-before.jsonl`, `socket.tracking.test.js` | `tracking.socket.js` |
| استعادة طلب معلق | 🔵 الراكب كان يستدعي rides/active فقط | الطلب مستقل عن الرحلة المقبولة | GET ride-requests/active عند الاستعادة/خسارة الرد | ✅ استعاد الطلب 4 وألغاه عبر UI | `journey-after.json`, `fare_estimate_test.dart` | `api_endpoints.dart`, `passenger_ride_controller.dart` |
| السعر أثناء انتظار الاسم | 🔵 يبقى السعر السابق عند reverse | التسعير يبدأ بعد انتظار الاسم | بدء quote فور تغير الإحداثيات وrevision | ✅ اختبار السعر أثناء انتظار reverse والرد المتأخر | `final-passenger-test.log` | `passenger_ride_controller.dart` |
| جلسة الراكب القديمة | 🔵 Controller دائم وغرفة قديمة | logout يفصل Socket فقط | حذف Controller وتصفير الغرفة وتطابق معرّفات الرصد | ✅ خروج ودخول حساب راكب آخر واستعادة رحلته الصحيحة | `journey-after.json`, الكود | `passenger_auth_controller.dart`, `socket_service.dart` |
| إعادة اتصال السائق | 🔵 onConnect لا يضم الرحلة الحالية | عضوية الغرفة مفقودة ومسار يدوي مزدوج | حفظ الغرفة والتوفر، استعادة بعد فقد القبول، قناة واحدة يدويًا | ✅ استعادة الرحلة بعد الإغلاق، تحقق مباشر من عدم التكرار؛ انقطاع حي جزئي | `journey-after.json`, `api-resilience-after.jsonl` | SocketService وRideController وDriverHomeController |
| رفض GPS | 🔵 fallback صامت | مركز افتراضي غير مؤكد | رسالة وتأكيد الانطلاق اليدوي | ✅ ظهرت الرسالة فعليًا في واجهة الراكب | لقطة `journey-gps-denied.png` | `passenger_ride_controller.dart` |

## 8. نتائج الخرائط والبحث

`/api/v1/geo/search` يستعلم القاعدة وNominatim وPhoton بصورة متوازية، و`/geo/reverse` يستخدم مهلة 4500ms ثم معلمًا قريبًا أو تقريب الحي/الإحداثيات. يقدم البحث القاعدة ويحدد المصدر ويفصل الذاكرة المؤقتة لنتائج المزود عن بديل الانقطاع. يتصل التطبيقان بالخادم في reverse، ويستعمل الراكب search ويضيف اقتراحات محلية.

| الطلب | النتيجة الفعلية بعد الإصلاح | المصدر |
|---|---|---|
| جامعة إب | ✅ 13.9895، 44.1704، معرف 2 | PostgreSQL |
| جولة العدين | ✅ 13.9782، 44.1842، معرف 1 | PostgreSQL |
| مستشفى الثورة | ✅ 13.9721، 44.1783، معرف 3 | PostgreSQL |
| السحول | 🟡 []، ليست في القاعدة التأسيسية والمزودان متعطلان | لا نتيجة موثقة |
| نص غير موجود | ✅ [] | نتيجة فارغة |
| reverse لجامعة إب | ✅ اسم الجامعة وعنوان البوابة `source=locations` | PostgreSQL |
| reverse فارغ | ✅ 400 | تحقق المدخلات |

في الشبكة المعزولة وكذلك محاولة خارج العزل أعاد curl طلبًا لكل من OSM tiles وNominatim وPhoton HTTP 000 وصفر بايت مع مهلة 12–13.8 ثانية. ظهرت في الشاشة رسالة تعذّر تحميل الخريطة والخلفية الرمادية مع العلامات العاملة. لا يوجد إثبات لصور الشوارع الحالية. التقرير السابق سجل 64 محاولة فاشلة، وأثبتت الجولة الحالية استمرار المشكلة بطلبات مستقلة ولقطة شاشة دون ادعاء إعادة نفس العدد. اختبار Nominatim/Photon يعمل بالمحاكاة (`geo.test.js`)، مع إثبات HTTP والقاعدة الفعليين لحالة تعطل المزود المحلي والعودة المحاكية. لم تُخترع إحداثيات السحول أو تضاف خدمة مدفوعة.

## 9. وظائف الراكب الجديدة — العمليات المطلوبة

| العملية | قبل الإصلاح | المشكلة | التعديل | بعد الإصلاح | الدليل | الملف المسؤول |
|---|---|---|---|---|---|---|
| 1 تسجيل الدخول | ✅ | - | - | ✅ حساب مستقل | `journey-after.json` | `passenger_auth_controller.dart` |
| 2 استعادة الجلسة | ✅ رحلة مقبولة | المعلق غائب | فحص المعلق | ✅ الطلب والرحلة بعد إعادة فتح التبويب | `journey-after.json` | `passenger_auth_controller.dart`, `passenger_ride_controller.dart` |
| 3 قراءة الموقع | 🟡 GPS محاكى | لا هاتف متصل | حماية الاختيار والـrevision | ✅ محاكاة موقع الانطلاق | `journey-after.json` | `passenger_ride_controller.dart` |
| 4 رفض الصلاحية | 🔵 fallback صامت | موقع افتراضي | رسالة وتأكيد يدوي | ✅ ظهرت الرسالة في لقطة | `journey-gps-denied.png` | نفس الملف |
| 5 تعطيل GPS | 🔵 معالجة الخدمة غير المفعلة | اختبار النظام غير مثبت | نفس مسار التأكيد | 🟡 رفض الإذن مثبت، تعطيل النظام غير مثبت | Geolocator والكود | نفس الملف |
| 6 معالم إب | ✅ مرجعية | الخارجية متعطلة | fallback وترتيب | ✅ جولة العدين وجامعة إب ومستشفى الثورة | `geo-after.jsonl`, `journey-after.json` | `geo.routes.js` |
| 7 البحث العربي | ✅ | استجابة قديمة محتملة | revision ومسح القائمة | ✅ اختيار فعلي من BottomSheet | `journey-after.json` | `passenger_home_screen.dart`, `passenger_ride_controller.dart` |
| 8 مكان غير موجود | ✅ API | - | نتيجة فارغة واضحة | ✅ API وشاشة النتائج الفارغة | `geo-after.jsonl`, `geo.test.js` | `geo.routes.js` |
| 9 الانطلاق | ✅ محاكاة | تعارض GPS مع اليدوي | حماية revision | ✅ اختيار جولة العدين بالبحث | `journey-after.json` | `passenger_ride_controller.dart` |
| 10 الوجهة | ✅ | السعر ينتظر العنوان | quote فوري | ✅ جامعة إب بالبحث | `journey-after.json` | نفس الملف |
| 11 تحريك الدبابيس | 🔵 onPickupDragged وonDropoffDragged | التحقق الحي غير مكتمل | حماية السعر | ✅ سحب دبوس الوجهة وتغير إحداثيات التسعير | `ibb_interactive_map.dart` | نفس الملف |
| 12 اختيار المركز | 🔵 موجود بعد pan | يتطلب UI | - | ✅ تثبيت المركز وتغير طلب الأجرة | `ibb_interactive_map.dart` | نفس الملف |
| 13 تبديل الانطلاق والوجهة | 🔵 swap | انتظار العنوان | منع swap أثناء التعيين | ✅ انعكاس إحداثيات الانطلاق والوجهة وسعر الفئة الثانية | مراجعة الكود | `passenger_ride_controller.dart` |
| 14 حفظ مكان شخصي | 🔴 غائب | لا CRUD ولا جدول/مخزن | مؤجل كتطوير ميزة | 🔴 غائب | جرد الكود | الراكب وschema.sql |
| 15 تعديل مكان محفوظ | 🔴 غائب | لا نموذج | - | 🔴 غائب | جرد الكود | الراكب |
| 16 حذف مكان محفوظ | 🔴 غائب | لا نموذج | - | 🔴 غائب | جرد الكود | الراكب |
| 17 استعادة الأماكن الشخصية | 🔴 غائب | لا تخزين دائم | - | 🔴 غائب | SharedPreferences | `api_endpoints.dart` |
| 18 عزل الأماكن بين الحسابات | ⚪ غير قابل للاختبار لغياب الميزة | لا أماكن شخصية | - | ⚪ مؤجل حتى تنفيذها | جرد المصدر | الراكب |
| 19 فئة المركبة | ✅ | - | المحافظة | ✅ اقتصادي في الرحلة وتغيير إلى مريح من UI | `journey-after.json`, `pricing.test.js` | `passenger_home_screen.dart` |
| 20 تحديث السعر مع الموقع | ✅ API | تأخير reverse | quote فوري | ✅ 700→970 في اختبار الوجهة المعدلة | `fare_estimate_test.dart` | `passenger_ride_controller.dart` |
| 21 تحديث السعر مع الفئة | ✅ الخادم | - | - | ✅ من اقتصادي إلى مريح، 1505 ريالًا | `pricing.test.js` | `pricing.service.js`, `passenger_home_screen.dart` |
| 22 استجابة تسعير متأخرة | ✅ revision سابق | نافذة انتظار reverse | حماية السعر والعنوان | ✅ اختبار الرد القديم بعد الأحدث | `final-passenger-test.log` | `passenger_ride_controller.dart` |
| 23 إنشاء طلب | ✅ | خسارة الرد | استعادة المعلق | ✅ الطلب 5، HTTP 201 | `journey-after.json` | `ride.service.js` |
| 24 الإلغاء | ✅ API | غياب المعلق عند الاستعادة | استرجاعه ثم إلغاؤه | ✅ الطلب 4، PATCH 200 | `journey-after.json` | `passenger_ride_controller.dart` |
| 25 متابعة السائق | ✅ العلامة | دقة 50م وتكرار aliases | حساب خام وفلترة معرف وطابع | ✅ الشاشة النشطة وبث نقاط محاكية | `journey-after.json`, `api-proximity-final.jsonl` | `tracking.socket.js`, `passenger_ride_controller.dart` |

المعالم الحالية تُخزن في `locations` وقاموس `ReverseGeocodingService.ibbCatalog`، مع ذاكرة عناوين مؤقتة. SharedPreferences وLocal Storage لبيانات الجلسة. لا توجد أماكن محفوظة شخصية أو CRUD أو مفتاح تخزين لها في هذه النسخة رغم رسالة الالتزام. الميزة غائبة وليست وظيفة مثبتة سابقًا تعطلت عند الدمج.

## 10. وظائف السائق السابقة

| العملية | قبل الإصلاح | المشكلة | التعديل | بعد الإصلاح | الدليل | الملف المسؤول |
|---|---|---|---|---|---|---|
| MASARI_API_ORIGIN | ✅ | - | Web 5524 وAndroid 10.0.2.2:5524 | ✅ اتصال REST وSocket في Web | سجلات build وjourney | `api_endpoints.dart` |
| التوفر واستقبال الطلب | ✅ | إعادة اتصال | حالة توفر محفوظة | ✅ التوفر قبل الطلب 5 | `journey-after.json` | `driver_home_controller.dart`, `ride_controller.dart` |
| القائمة الفارغة مقابل خطأ الاتصال | ✅ اختبار | - | إبقاء السلوك | ✅ 4/4 Flutter | `ride_requests_test.dart` | `ride_controller.dart` |
| القبول ومنع الضغط المتكرر | ✅ | خسارة الرد بعد حفظ القبول | البحث عن الرحلة بعد الخطأ | ✅ قبوله عبر UI، رفض قبول مكرر 422 | `journey-after.json`, `api-resilience-after.jsonl` | `ride_controller.dart`, `ride.service.js` |
| استعادة الرحلة وإعادة الدخول | ✅ | عضوية غرفة reconnect | حفظ الغرفة الحالية | ✅ استعادة الرحلة 3 | `journey-after.json`, `journey-before-resume.json` | `ride_controller.dart`, `socket_service.dart` |
| تبديل الحساب | ✅ فلترة المالك بالاختبارات | عضوية قديمة | مغادرة الغرفة وفصل الجلسة | ✅ تسجيل الخروج والدخول بحساب السائق الآخر واستعادة الرحلة 2 | `account-switch-ui.json`, `ride_requests_test.dart` | `driver_auth_controller.dart`, SocketService |
| الوصول، البدء، الإنهاء | ✅ | - | إبقاء آلة الحالة | ✅ PATCH 200 من UI لكل انتقال | `journey-after.json` | `active_ride_screen.dart`, `ride.service.js` |
| إرسال الموقع | ✅ | إرسال يدوي مزدوج ودقة المسافة | قناة واحدة، طابع الرصد | ✅ REST 200 وSocket، 7 نقاط من الرحلة الفعلية | `api-proximity-final.jsonl`, `journey-after-db.jsonl` | `driver.service.js`, `tracking.socket.js` |

ثبت نجاح المسارات العادية `GET /ride-requests/available` و`POST /ride-requests/:id/accept` و`GET /rides/active` و`PATCH /rides/:id/status`. لم تتكرر أخطاء تظليل المسارات في السيناريو الناجح. حالات 409 و422 عند تكرار الطلب أو القبول أو الإنهاء متوقعة وفق قيود النظام.

## 11. التكامل الحقيقي بين التطبيقات الثلاثة

قبل الإصلاح نُفذت ثلاثة تسجيلات دخول، الطلب 3 وقبوله وظهوره في لوحة المدير. توقف السكربت الأول بسبب تغير اسم زر الوصول إلى «وصلت لموقع العميل»، واللقطة أثبتت وجوده. استؤنفت نفس رحلة الاختبار من الواجهات بعد إعادة الدخول، ثم أُنجزت الرحلة والتقييم والتقرير. `journey-before-initial.json` و`journey-before-resume.json`.

بعد الإصلاح نُفذت جلسات Chrome مستقلة على قاعدة e2e. إجراءات المستخدم التالية نُفذت من عناصر Flutter وReact مباشرة. استُخدمت طلبات API للقراءة والتحقق ولتجربة المحاكاة المنفصلة فقط.

1. تسجيل دخول السائق 3 والراكب 5 والمدير 1.
2. البحث العربي عن جولة العدين وجامعة إب من نافذة البحث الجديدة. طلب 4 ثم إغلاق تبويب الراكب واستعادته وإلغاؤه من الشاشة.
3. تفعيل توفر السائق قبل إرسال طلب جديد. إعادة الاختيار من البحث وفئة اقتصادي وعرض 970 ريالًا و1.95 كم.
4. الطلب 5 والرحلة 3 والمركبة 1، اللوحة إب-12-45890. **اختلاف معرف الطلب عن الرحلة مثبت**. ظهر السائق والراكب والمركبة والحالة في جدول الإدارة عبر التحديث الحي.
5. الوصول والبدء عبر أزرار السائق، وظهور الحالة `in_progress` لدى المدير دون إعادة تحميل يدوية.
6. إغلاق تبويبي السائق والراكب وإعادة فتحهما في الجلسات نفسها. استعادة الرحلة 3 النشطة على الطرفين.
7. إنهاء الرحلة عبر شاشة السائق. الأجرة النهائية 910 ريالًا، الولاء 9، تقييم الراكب بمعرف 3. ظهر التقرير والتقييم في لوحة الإدارة وصف الرحلة مرة واحدة.

الدليل `journey-after.json`, `journey-after.log`, `journey-after-db.jsonl` ولقطات `journey-after-driver-reopened.png`, `journey-after-passenger-reopened.png`, `journey-after-report.png`. واجهت أداة الاختبار أخطاء محدد عنصر عنوان البحث، التقاط OPTIONS 204 وETag 304. جرى تصحيح السكربت من أجل مطابقة العنصر الظاهر وإعادة تنفيذ الخطوات دون تجاوزها. اكتمل السيناريو النهائي بنجاح.

## 12. التتبع اللحظي وتنبيهات الاقتراب

على قاعدة اختبار أخرى اتصل ثلاثة عملاء Socket.IO مع توكنات اختبار. أُرسلت نقاط محاكية من `driver:location:send` ثم REST. بيان المسافات بعد الإصلاح وفق `api-proximity-final.jsonl`.

| النقطة المحاكية | المسافة | الراكب | المدير |
|---|---:|---|---|
| أبعد من 200م | 334م | تحديث موقع | تحديث موقع |
| داخل 200م | 111م | `driver_near_pickup` مرة | تحديث واقتراب |
| داخل 50م | 11م | `driver_arrived_nearby` مرة | تحديث موقع |
| تكرار الإحداثيات | 11م | تحديث رصد زمني دون تكرار التنبيه | تحديث موقع |

تحققت 4 نقاط قياسية لكل من الراكب والمدير و4 أحداث باسم التوافق `driver_location_changed` على كل طرف مناسب. فلترة التطبيق للطابع الزمني ومعرفَي الرحلة والسائق تمنع معالجة الاسمين بوصفهما نقطتين منفصلتين. `ride:join` يدعم `ride:<id>` و`ride_<id>`، وACK يحافظ على العقد الأصلي. نفذت `ride:leave` وأزيل الاشتراك في الغرفتين بعد الحالة النهائية. رفضت محاولة تحديث قديم STALE_LOCATION، ونجح PUT حديث 200. قبل الإصلاح كانت 11م محسوبة 100م، لذلك فشل التنبيه. بعده نجح مع الحفاظ على حد تسعير 0.1 كم. قبل الإصلاح تكرر زوج إشعار الاقتراب بعد مسح ذاكرة العملية (2 ثم 4)، وبعده 2 ثم 2. الاختبار الجديد يثبت ذلك بالتزامن وإعادة تحميل الوحدة. سجلت PostgreSQL تنبيه الوصول مرة واحدة و7 نقاط تتبع في رحلة الواجهات.

أثبتت لقطات الراكب والسائق علامات ومعلومات الرحلة. في تحقق بصري إضافي مستقل من الواجهات الثلاث على الرحلة التأسيسية 2 (`tracking-three-ui.json`)، تغير موضع GPS المحاكى من واجهة السائق إلى (13.9751، 44.1783) ثم (13.9731، 44.1783). رصدت واجهة الراكب 334 ثم 111 مترًا وحرّكت لوحة المدير عنصر SVG للعلامة الصحيحة دون إعادة تحميل (`adminMarkerMoved: true` و`passengerDistanceVisible: true` للنقطتين). خلفية الشوارع ما زالت فارغة. مشاركة المسار مع العائلة برابط محدود الصلاحية غير متاحة في التطبيق الحالي، فلا توجد واجهة مشاركة قابلة لاختبار الانتهاء والاشتراك. 

## 13. التسعير ومطابقة وثيقة التخرج

استخرج نص وثيقة `مشروع التخرج اخر اصدار212.pdf` (34 صفحة). صفحة PDF 18، جدول المقارنة، تصف الحساب الآلي المسبق وفق المعايير المعتمدة. صفحة PDF 24 تتضمن FR-P05 وFR-P06 (اختيار المواقع وحساب السعر مسبقًا)، FR-D13 (إنهاء الرحلة وتحصيل الأجرة)، FR-A16 وFR-A17 (إدارة التسعير والولاء). لا تحدد الوثيقة معاملًا رقميًا ثابتًا أو ضمان مطابقة تقدير الزمن للزمن الفعلي.

- تجربة الاستعادة التاريخية `documentation/MASARI_ADMIN_INTEGRATION_RECOVERY_AR.md` و`.admin-review/recovery/mobile-journey.json` استخدمت قاعدة السعر 4، أساس 600 ريال ومسافة 1.95 كم، و200/كم و20/دقيقة. التقدير عند 4 دقائق = 600+390+80 = 1070. النهائي عند دقيقة = 600+390+20 = 1010. الفرق 60 يوافق فرق 3 دقائق.
- تجربة اليوم بقاعدة السعر 1 (أساس 500)، التقدير = 500+390+80 = 970. النهائي عند دقيقة = 500+390+20 = 910. أعادت `fn_calculate_fare` 910 مطابقًا لـ`rides.final_fare`، وقيد الولاء 9 نقاط مرة واحدة وتقييمًا واحدًا.
- في اختبار مستقل بنفس المسافة 1.95 كم والزمن 4 دقائق، حسب الخادم 970 قبل الطلب وبعد الإنهاء. رفضت إعادة الإنهاء 422 وسجل الولاء مرة واحدة. اختبارات pricing تتحقق من الحد الأدنى وتعدد الفئات، والقواعد التاريخية المحجوزة وخليفة السعر للطلبات الجديدة.
- إذا تغيرت القاعدة النشطة بين لحظة عرض التقدير وتأكيد الطلب يعيد الخادم حساب المبلغ من القاعدة السارية عند إرسال الطلب. النظام الحالي لا يقفل quote سابقًا ولا يرسل expected_pricing_id. إعادة تأكيد السعر الجديد تحتاج سياسة منتج معتمدة. تمت حماية واجهة الراكب من عرض الرد القديم بسبب تزامن تغيير المواقع، دون تغيير سياسة التسعير والدفع النقدي وقواعد الولاء.

## 14. انقطاع الاتصال والاتساق

| العملية | قبل الإصلاح | المشكلة | التعديل | بعد الإصلاح | الدليل | الملف المسؤول |
|---|---|---|---|---|---|---|
| قبل الإرسال | 🔵 رسائل Dio | تحتاج شبكة متغيرة | استعادة الطلب عند الشك | ✅ Offline من Chrome، لا طلب نشط بعد إعادة الاتصال | `extra-passenger-ui.log` | `passenger_ride_controller.dart` |
| خسارة رد الطلب بعد الحفظ | 🔵 حالة الواجهة | عدم فحص الطلب النشط | استعادة GET للمعلق | ✅ اختبار تجاهل الرد ثم إعادة الإرسال 409 واستعادة الطلب 3، ومن UI استعادة الطلب 4 | `api-resilience-after.jsonl`, `journey-after.json` | `passenger_ride_controller.dart`, `ride.service.js` |
| أثناء القبول وخسارة الرد | 🟡 قيود الخادم موجودة | الواجهة تعيد القائمة | البحث عن الرحلة بعد الفشل | ✅ قبول 201 ثم إعادة 422 واستعادة request 4/ride 3 في الاختبار المباشر | `api-resilience-after.jsonl` | `ride_controller.dart` |
| أثناء الرحلة بعد إعادة فتح | ✅ تاريخيًا للسائق | حفظ الغرفة | استعادة الطرفين | ✅ استعادة الرحلة 3 بعد إغلاق التبويبين | `journey-after.json` | التطبيقان |
| إعادة اتصال لحظية | 🔵 reconnect موجود | لا حفظ للغرفة | إعادة الانضمام | 🟡 إعادة فتح الواجهة مثبتة، قطع الشبكة في كل انتقال غير مثبت من UI | `journey-after.json`, `socket.tracking.test.js` | SocketService |
| منع التكرار | ✅ قيود SQL | - | المحافظة | ✅ طلب 409، قبول وإتمام 422، قيد ولاء واحد | `api-proximity-final.jsonl`, `ride.test.js` | `ride.service.js`, schema.sql |

اختبار تجاهل الاستجابة بعد نجاح الطلب يحاكي فقدان الرد على مستوى API. إغلاق وفتح الواجهات Web مثبت. لا يمثل ذلك اختبار انقطاع الاتصال اللاسلكي في هاتف ميداني.

## 15. Android والهواتف

`flutter doctor -v` أظهر Flutter 3.41.8 وAndroid SDK 36.1.0 وJDK 21 وAndroid Emulator 36.2.12. سجل عدم قبول بعض تراخيص SDK. `flutter devices` أظهر Windows وChrome وEdge. `flutter emulators` أظهر `Medium_Phone_API_36.1`. قبل بدء المحاكي كانت قائمة ADB دون هاتف متصل. بنجاح بُني كلا APK debug باستخدام `--dart-define=MASARI_API_ORIGIN=http://10.0.2.2:5524`.

- `masari_passenger/build/app/outputs/flutter-apk/app-debug.apk` و`masari_driver/build/app/outputs/flutter-apk/app-debug.apk` موجودان، وتم تثبيتهما بنجاح على المحاكي.
- شُغّل المحاكي `emulator-5562` بوضع قراءة فقط دون حفظ snapshot. وصل boot completed بعد نحو 93 ثانية وظهر في ADB. حُقن موقع محاكى `adb emu geo fix 44.1842 13.9782`.
- نجح التثبيت المتدفق للحزمتين، وظهر `MainActivity` لكل منهما كنشاط مستأنف. سجل `am start -W` مهلة، وفشلت إحدى قراءات UIAutomator. أظهر XML رسالة `Pixel Launcher isn't responding`، وبعد محاولة استئناف التشغيل ظهرت رسالة `System UI isn't responding`. أوقف المحاكي التجريبي بعد الفحص دون حفظ حالته.
- 🟡 أثبت بناء APK وتثبيته وبدء نشاط التطبيق. لم يثبت اكتمال الواجهة أو مصادقة Android واتصاله بالخادم من المحاكي بسبب تعطل واجهة النظام. ⚪ لا هاتف فعلي ولا تشغيل GPS ميداني. الدليل `android-doctor-current.log`, `android-adb-current.log`, `emulator-final.out.log`, `masari_driver-android-window.xml`, `masari-passenger-android-retry.xml` وسجلات APK في phase2-current.

## 16. مطابقة PostgreSQL النهائية

الرحلة الختامية في قاعدة e2e أعادت الاستعلامات الفعلية `ride_id=3`, `request_id=5`, `ride_status=completed`, `driver_id=3`, `passenger_id=5`, `vehicle_id=1`, `pricing_id=1`. المسافة المقدرة والفعلية 1.95 كم، الزمن المقدر 4 والفعلية دقيقة، التقدير 970، النهائي 910، وإعادة `fn_calculate_fare` أعادت 910. عدد صفوف الولاء واحد والتقييم واحد والتتبع 7. سجل تقرير React صفًا واحدًا للرحلة. `journey-after-db.jsonl` يحتوي بيان SQL. في اختبار المحاكاة نتيجة 970 عند 4 دقائق، وقيد ولاء واحد وتنبيه وصول واحد، ورفضت إعادة الإنهاء.

## 17. الملفات والدوال المعدلة

| الملف | الدالة/الموضع |
|---|---|
| `backend/src/utils/geo.js` | `calculateRawHaversineDistanceKm` الجديدة مع إبقاء `calculateHaversineDistanceKm` للتسعير |
| `backend/src/routes/geo.routes.js` | `/reverse`, `/search`، التحقق والمصادر والذاكرة والترتيب |
| `backend/src/services/proximity.service.js` | `evaluateRideProximity`, `saveAlertOnce` |
| `backend/src/sockets/tracking.socket.js` | `registerTrackingHandlers`, `handleDriverLocationUpdate`, join/leave |
| `backend/src/services/driver.service.js` | بث timestamp للموقع المحفوظ |
| `backend/src/services/ride.service.js` | `emitRideStatus`، تنظيف غرف الرحلة |
| `backend/tests/geo.test.js` | 3 اختبارات للبحث والإحداثيات والحد المتري |
| `backend/tests/proximity.test.js` | مقاومة التكرار والتزامن وإعادة تحميل الوحدة |
| `backend/tests/socket.tracking.test.js` | توسيع فحص الغرف والموقع القديم والصلاحية |
| `masari_passenger/lib/core/constants/api_endpoints.dart` | `activeRideRequest` |
| `masari_passenger/lib/core/network/socket_service.dart` | `joinRideRoom`, `clearActiveRideRoom`, `disconnect` |
| `masari_passenger/lib/core/services/reverse_geocoding_service.dart` | `fetchRealAddress` |
| `masari_passenger/lib/modules/auth/passenger_auth_controller.dart` | `_clearSession` |
| `masari_passenger/lib/modules/rides/passenger_ride_controller.dart` | `searchIbbPlaces`, `detectCurrentLocationAsPickup`, `updatePickupCoords`, `updateDropoffCoords`, `swapPickupAndDropoff`, `confirmAndRequestRide`, `checkActiveRide`, `cancelActiveRide`, `_bindSocketListeners` |
| `masari_passenger/test/fare_estimate_test.dart` | حالتان جديدتان للسعر وقت geocoding واستعادة الطلب |
| `masari_driver/lib/core/network/socket_service.dart` | حفظ الغرفة والتوفر والاتصال، `clearActiveRideRoom`, observed_at |
| `masari_driver/lib/core/services/reverse_geocoding_service.dart` | `resolveAddress` |
| `masari_driver/lib/modules/home/driver_home_controller.dart` | `sendLocationNow`، قناة واحدة عند الإرسال اليدوي |
| `masari_driver/lib/modules/rides/ride_controller.dart` | `_checkActiveRide`, `acceptRequest`, `onClose`, `_handleRideCompleted`, `_handleRideCancelled` |
| `documentation/MASARI_PHASE2_POST_MERGE_INTEGRATION_AR.md` | التقرير |

تعديلات التدقيق المحلية السابقة بقيت محفوظة. لا تغييرات في schema.sql أو React أو سياسة الدفع. السجلات وأدوات الاختبار المؤقتة في `.masari-local-run/phase2-current/`، لم تُدفع إلى GitHub.

## 18. حالة الوظائف السابقة بعد الدمج

اختبارات المصادقة والصلاحيات والإدارة والسلامة والمستندات والتسعير والرحلات الأساسية والولاء وSocket.IO السابقة اجتازت الفحص الجديد. حافظ الدمج على واجهة API origin وحل Route Shadowing، مع انحدارات التتبع والاستعادة والبحث المبيّنة التي أُصلحت. ثبت تكامل الرحلة الأساسية من الواجهات، وإثبات حالات التتبع المترية على مستوى HTTP/Socket/PostgreSQL. لم تُعد كتابة تطبيق أو تُحذف خاصية.

## 19. تحقق إضافي من واجهة الراكب

نجح الاختبار الإضافي في Chrome (`extra-passenger-ui.json`) في رفض إذن الموقع وظهور رسالة تأكيد الانطلاق اليدوي، واختيار جولة العدين، وعرض رسالة عدم وجود نتيجة عند البحث عن نص غير موجود، ثم تغيير فئة المركبة إلى مريح وحصول الراكب على تسعيرة 1505 ريالًا، وتبديل نقطة الانطلاق والوجهة وتطابق إحداثيات طلب التسعير، ومحاكاة قطع الشبكة قبل إرسال الطلب ثم التأكد بعد إعادة الاتصال من عدم إنشاء طلب معلق. بقي التحقق من نص رسالة الخطأ عند قطع الاتصال جزئيًا، كما ظهرت رموز بديلة للحروف العربية في لقطة واحدة أثناء العرض ثم ظهرت النصوص العربية سليمة في لقطة لاحقة. لقطات `journey-gps-denied.png` و`journey-empty-search.png` و`journey-swapped.png` و`journey-offline-before-request.png` تثبت الحالات المرئية. أعيد تنفيذ تحليل الراكب بعد إغلاق المحاكي، وسجل تنبيه الإهمال الموجود سابقًا وحده؛ المحاولة السابقة واجهت نفاد الذاكرة. نجح بناء الويب وAPK للنسخة النهائية بعد تصحيح الأقواس. في اختبار مستقل لاحق (`map-gesture-ui.json`) حُرّك دبوس الوجهة فتغيّر طلب التسعير إلى 13.988676، 44.168984، ثم جرى تحريك/تكبير الخريطة وتثبيت مركزها من الزر الفعلي فصار 13.989966، 44.172132؛ نجحت استجابات التسعير HTTP 200. سُجل خروج الراكب HTTP 200 وعادت شاشة تسجيل الدخول، لكن تحديد حقل البريد في محاولة الدخول للحساب الآخر لم ينجح في تلك المحاولة. أُعيد اختبار تبديل الحساب في `account-switch-ui.json` ونجح في نفس جلسة الويب: الراكب من الحساب 5 إلى 6 والسائق من الحساب 3 إلى 4، واستعاد الطرفان الرحلة 2 الخاصة بالحسابين الجديدين. لقطتا `journey-passenger-switched-account.png` و`journey-driver-switched-account.png` تثبتان الشاشة. دليل الإيماءات `map-gesture-ui.log` و`journey-map-after-wheel.png`.

## 20. اكتمال الكود والاختبارات والواجهات والميدان

- اكتمال الكود: دورة الرحلة الأساسية متاحة، والأماكن المحفوظة الشخصية ومشاركة مسار الرحلة برابط محدود الصلاحية غائبتان في النسخة المدققة.
- الاختبارات الآلية: Backend 46/46، الراكب 4/4، السائق 4/4. بناء React وWeb وAPK ناجح.
- التكامل بين الواجهات: رحلة Web مشتركة مكتملة، الطلب 5 والرحلة 3 والتقييم 3، استعادة طرفي الرحلة، تحديث جدول المدير في الزمن الحقيقي. حركة علامة المدير ومسافة الراكب مثبتتان في الواجهات عبر GPS محاكى، وتنبيها 200 و50م مثبتان على مستوى Socket.IO وPostgreSQL.
- الاختبار الميداني: لا هاتف فعلي أو GPS في شوارع إب. خلفية الشارع الحقيقية لم تُحمّل. المحاكي شهد تعطل واجهة نظامه.

## 21. النواقص المتبقية

🟡 الوصول إلى مزودي بلاطات وبحث الخرائط من شبكة مستقرة، التحقق من السحول، اختبار GPS فعلي وتسجيل الدخول على Android، انقطاع الشبكة الفعلي خلال جميع انتقالات الرحلة. 🔴 الأماكن المحفوظة الشخصية ليست منفذة. ⚪ مشاركة المسار العام المحدود زمنياً لا يمكن اختبارها لغياب الوظيفة. تبقى المفقودات والمحفظة والجدولة وتطوير الخصائص الغائبة خارج نطاق الاستعادة الحالية. تغيير قاعدة السعر بين العرض والتأكيد له سلوك حالي واضح (استخدام القاعدة السارية وقت الطلب)، ومراجعة سياسة إعادة العرض تتطلب قرارًا معتمدًا.

## 22. الخطوة التنفيذية التالية

إكمال الاختبار على شبكة تستطيع الوصول إلى مزودي الخرائط وعلى هاتف حقيقي في إب، ثم تنفيذ رحلة ميدانية كاملة باستخدام النسخة التي اجتازت التكامل، مع تعطيل الاتصال وإعادته خلال الرحلة. بعد ذلك تُراجع ميزة الأماكن المحفوظة كعمل مستقل حسب نطاق المرحلة التالية.

## 23. سجل الأدلة

سجلات 18 ديسمبر في [phase2-current](../.masari-local-run/phase2-current/)، والسجلات السابقة في `.masari-local-run/phase2/` و`.admin-review/recovery/`.

- [الرحلة النهائية من الواجهات](../.masari-local-run/phase2-current/journey-after.json)، [تطابق PostgreSQL](../.masari-local-run/phase2-current/journey-after-db.jsonl)، [التقرير في لوحة المدير](../.masari-local-run/phase2-current/journey-after-report.png).
- [حركة التتبع في الواجهات الثلاث](../.masari-local-run/phase2-current/tracking-three-ui.json)، [التتبع المحاكى النهائي](../.masari-local-run/phase2-current/api-proximity-final.jsonl)، [القياس الذي كشف الخلل المتري](../.masari-local-run/phase2-current/api-resilience-after.jsonl)، [مقارنة تكرار التنبيه قبل](../.masari-local-run/phase2-current/proximity-before.jsonl) و[بعد](../.masari-local-run/phase2-current/proximity-after.jsonl).
- [خط الأساس](../.masari-local-run/phase2-current/before-backend.log)، [اختبارات الخادم النهائية](../.masari-local-run/phase2-current/final-backend-all.log)، [Flutter الراكب](../.masari-local-run/phase2-current/final-passenger-test.log)، [Flutter السائق](../.masari-local-run/phase2-current/after-masari_driver-test.log).
- [بحث جغرافي بعد الإصلاح](../.masari-local-run/phase2-current/geo-after.jsonl)، [الخريطة عند فشل البلاطات](../.masari-local-run/phase2-current/journey-driver-error.png).
- تقرير `docs/MASARI_COMPREHENSIVE_SYSTEM_AUDIT.txt` و`documentation/MASARI_ADMIN_INTEGRATION_RECOVERY_AR.md` وتقارير `documentation/phase1/01_ANDROID_SETUP_AR.md` و`02_MAPS_RECOVERY_AR.md` مرجع تاريخي لاستعادة التكامل والخرائط وAndroid. تمت مراجعة التقارير والسجلات ذات الصلة، واستخرجت 34 صفحة من وثيقة التخرج لمطابقة متطلبات التسعير والتتبع.





أُغلقت خوادم وواجهات الاختبار المعزولة بعد حفظ السجلات، وتحققنا من عدم بقائها على منافذ 5521–5527. احتُفظ بقواعد الاختبار والملفات كأدلة. تشغيل مساري المحلي السابق على 5510–5512 بقي متاحًا، ولم تُعدّل قاعدة `masari_db` أثناء اختبارات المرحلة. تحققت روابط الأدلة الـ15 في هذا الملف، ونجح `git diff --check` دون مخالفات مسافات (تحذيرات تحويل CRLF فقط).
