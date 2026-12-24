# الخرائط وتحديد الموقع والاتصال اللحظي في مساري

[الفهرس](README.md) · 24 ديسمبر 2026 · [مخططات الاتصال ومسارات HTTP](MASARI_SOFTWARE_ARCHITECTURE_AR.md)

**النتيجة القابلة للدفاع عنها** يرسم الهاتفان خريطة وعلامات، ويحسب الخادم مسافة جغرافية مباشرة بين نقطتين. لا يظهر محرك ملاحة على شبكة طرق أو نموذج تعلم للوقت. قد تنجح العلامات والتتبّع وتفشل صورة الخلفية في الجلسة نفسها.

## 1. فصل المكتبات والبيانات والخدمات

| المكوّن ونوعه | ماذا يفعل وأين؟ | الاتصال والمفتاح في المسار المفحوص | الحالة والدليل |
|---|---|---|---|
| flutter_map 8.4.0 وlatlong2 0.10.1 · مكتبتان محليتان | تحويل LatLng إلى نقاط لطبقات TileLayer وMarker وPolyline، وتفاعل النقر والسحب. | الرسم محلي، خلفية الشبكة منفصلة. لا مفتاح للمكتبة. | A للواجهة [الراكب:575](../../masari_passenger/lib/modules/home/widgets/ibb_interactive_map.dart#L575) و[السائق:555](../../masari_driver/lib/modules/home/widgets/ibb_interactive_map.dart#L555) |
| Leaflet 1.9.4 · مكتبة ويب | ينشئ L.map خريطة المدير ويحدّث العلامات والخط، ويستجيب لتغير المقاس وأخطاء البلاطات. | ملفات مجمعة محليًا، لا مفتاح للمكتبة. | A للعرض [maps.jsx:16](../../admin_dashboard/src/maps.jsx#L16) و[build.mjs:10](../../admin_dashboard/build.mjs#L10) |
| OpenStreetMap · بيانات وبلاطات شوارع | العنوان الافتراضي https://tile.openstreetmap.org/{z}/{x}/{y}.png مع إسناد المصدر. يمكن تغيير العنوان. | HTTPS عام، لا مفتاح مرسل في القالب. يلزم اتصال عند الجلب. | B للطلب، G لنجاح الشبكة الحالية · [ibb_interactive_map.dart:83](../../masari_passenger/lib/modules/home/widgets/ibb_interactive_map.dart#L83)، [ibb_interactive_map.dart:132](../../masari_driver/lib/modules/home/widgets/ibb_interactive_map.dart#L132)، [maps.jsx:4](../../admin_dashboard/src/maps.jsx#L4) |
| خلفية بديلة · إعداد | تمكين عرض طبقة الأقمار مشروط بعنوان وإسناد غير فارغين. | يتوقف المفتاح والترخيص على مزود لم يثبت. | C · [ibb_interactive_map.dart:134](../../masari_driver/lib/modules/home/widgets/ibb_interactive_map.dart#L134) و[ibb_interactive_map.dart:85](../../masari_passenger/lib/modules/home/widgets/ibb_interactive_map.dart#L85) |
| Geolocator 14.1.2 · واجهة نظام | يفحص الخدمة والإذن ثم يطلب موقعًا أو يشترك في تحديثاته. قد يدمج النظام عدة مصادر. | لا مفتاح في الاستدعاء. لا يحتاج حساب النقطة محليًا إلى خادم مساري، والنشر يحتاج اتصالًا. | B لرصد الجهاز، G للدقة الميدانية · [driver_home_controller.dart:278](../../masari_driver/lib/modules/home/driver_home_controller.dart#L278) و[passenger_ride_controller.dart:430](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L430) |
| Nominatim · خدمة ترميز | https://nominatim.openstreetmap.org/search وhttps://nominatim.openstreetmap.org/reverse للبحث ووصف النقطة. | HTTPS من الخادم، بلا مفتاح ظاهر. | B · [geo.routes.js:227](../../backend/src/routes/geo.routes.js#L227) و310، تعذر إثبات رد ناجح حالي |
| Photon · خدمة ترميز | https://photon.komoot.io/api/ وhttps://photon.komoot.io/reverse، بحث مرجّح نحو إب ووصف عكسي. | HTTPS من الخادم، بلا مفتاح ظاهر. | B · [geo.routes.js:228](../../backend/src/routes/geo.routes.js#L228) و311، الدليل الشبكي محدود |
| معالم مساري · بديل محلي | locations في PostgreSQL وقوائم مسماة في التطبيق والخادم. | الوصول إلى القاعدة عبر الخادم، والقاموس المضمّن محلي. | A للبحث البديل [geo.routes.js:325](../../backend/src/routes/geo.routes.js#L325) و[passenger_ride_controller.dart:299](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L299) |
| Haversine وETA · حساب | دوال عددية في JavaScript ونظير لعرض السائق في Dart. | لا شبكة أو مفتاح للحساب نفسه. | A [geo.js:17](../../backend/src/utils/geo.js#L17) و[ride_controller.dart:389](../../masari_driver/lib/modules/rides/ride_controller.dart#L389) |
| Socket.IO · نقل أحداث | الخادم 4.8.4، عميل Dart 3.1.6 وعميل المتصفح من الخادم. | اتصال بخادم المشروع ورمز جلسة. لا مفتاح خرائط. | A للتبادل السابق [tracking.socket.js:319](../../backend/src/sockets/tracking.socket.js#L319) و[socket_service.dart:81](../../masari_passenger/lib/core/network/socket_service.dart#L81) |

دليل A التاريخي للواجهة والتكامل هو [تجربة Flutter Web وChrome في 18 ديسمبر 2026:99](../../documentation/MASARI_PHASE2_POST_MERGE_INTEGRATION_AR.md#L99) و[تجربة الويب في 22 ديسمبر:23](../../documentation/MASARI_PHASE3_DRIVER_ONBOARDING_AR.md#L23). سجّلت [تجربة الشبكة:88](../../documentation/MASARI_PHASE2_POST_MERGE_INTEGRATION_AR.md#L88) انتهاء المهلة بلا استجابة HTTP صالحة للمزوّدين، وظهرت خلفية رمادية على محاكي Android في [MASARI_PHASE3_DRIVER_ONBOARDING_AR.md:174](../../documentation/MASARI_PHASE3_DRIVER_ONBOARDING_AR.md#L174). لا يمكن تعميم ذلك على كل الشبكات أو استنتاج توقف المزود. لم تُرسل أثناء التدقيق إحداثيات إلى أي خدمة.

## 2. اختيار المكان والبحث ووصف النقطة

- **الراكب.** يبدأ [detectCurrentLocationAsPickup:417](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L417) بفحص الإذن ويحدد مهلة أربع ثوانٍ للقراءة. عند الفشل يطلب تأكيدًا يدويًا بدل اعتماد مركز إب كنقطة فعلية. يُمنع الإرسال مع pickupNeedsConfirmation في السطر 674. يحمي عدّاد المراجعة الاختيار اليدوي من إجابة قديمة. يدعم [passenger_home_screen.dart:274](../../masari_passenger/lib/modules/home/screens/passenger_home_screen.dart#L274) النقر والتبديل والبحث، ويتولى [passenger_ride_controller.dart:325](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L325) عكس النقطتين.
- **البحث الأمامي.** يتجاهل [GET /geo/search:301](../../backend/src/routes/geo.routes.js#L301) النص دون حرفين. يطلب Nominatim وPhoton وSQL بالتوازي. يأخذ حتى خمسة معالم نشطة ببحث ILIKE، ويقدّم المعالم المحلية وقاموس المناطق قبل النتائج الخارجية. يعتمد مفتاح إزالة التكرار على العنوان والإحداثيين المقربين لثلاث منازل. حدود 12–19.5 و41.5–54.5 في السطر 195 مستطيل تقريبي لليمن، لا مضلع حدود محافظة إب. يطلب الراكب البحث في [reverse_geocoding_service.dart:193](../../masari_passenger/lib/core/services/reverse_geocoding_service.dart#L193). تعريف geoSearch عند السائق وحده لا يثبت واجهة بحث.
- **العكس.** يتولى [GET /geo/reverse:202](../../backend/src/routes/geo.routes.js#L202) جلب وصف بالتوازي بمهلة افتراضية 4500 مللي ثانية لكل طلب. الأولوية لمعلم مفيد من Nominatim ثم Photon ثم عنوان غير مبهم. عند الفشل تُفحص معالم ضمن نافذة 0.002 درجة ويُقبل أقربها حتى 0.1 كم، ثم أقرب منطقة محلية حتى 2 كم وإلا الإحداثيات نفسها. مثال النقطة على بعد 80 مترًا من معلم مطابق في النافذة تصلح بديلًا، والنقطة على بعد 150 مترًا تنتقل إلى بديل المنطقة.
- **المخابئ.** مفتاح العكس في الخادم بخمس منازل، وحدّه 500 مدخل لمدة ساعة مع حذف أول مفتاح عند الامتلاء. يخزّن عميل السائق النتائج الخارجية أو المعادة من الذاكرة حتى 128 في [reverse_geocoding_service.dart:40](../../masari_driver/lib/core/services/reverse_geocoding_service.dart#L40)، ويُظهر الراكب خريطة ذاكرة للعناوين في [reverse_geocoding_service.dart:163](../../masari_passenger/lib/core/services/reverse_geocoding_service.dart#L163). يوجد CachedOsmTileProvider مع طبقة قرص مؤقتة في [cached_tile_provider.dart:50](../../masari_driver/lib/core/network/cached_tile_provider.dart#L50) و[tile_disk_cache_io.dart:12](../../masari_driver/lib/core/network/tile_disk_cache_io.dart#L12). لم يظهر تمريره إلى TileLayer النشطة في [ibb_interactive_map.dart:577](../../masari_driver/lib/modules/home/widgets/ibb_interactive_map.dart#L577). تعذر التحقق من الاستخدام الفعلي لتخزين بلاطات مخصص أو خرائط كاملة بلا اتصال. لا ينفي ذلك تخزين المكتبة أو المتصفح الافتراضي.
- **الخصوصية.** طلب العكس يرسل إحداثيات إلى مزوّدين خارجيين، والبحث ينقل العبارة، وقد تكشف أرقام البلاطات نطاق المشاهدة. يُستحسن توضيح الغرض وتقليل دقة الإرسال حيث تسمح الوظيفة ومراجعة شروط المزود. لا تعني مجانية الوصول صلاحية كل نمط تحميل.

## 3. المسافة والاتجاه والأجرة

### 3.1 المسافة المباشرة

تحوّل [calculateRawHaversineDistanceKm:17](../../backend/src/utils/geo.js#L17) الإحداثيات إلى أرقام وتستخدم زوايا بالراديان ونصف قطر 6371 كم. إذا كان φ خط العرض وλ خط الطول فإن

```text
a = sin²(Δφ/2) + cos(φ1) × cos(φ2) × sin²(Δλ/2)
d = 2 × 6371 × atan2(√a, √(1−a))
d_quote = max(0.1, round(d × 100) / 100)
minutes = max(1, ceil(60 × d_quote / 30))
```

الناتج قوس أقصر على نموذج كروي. تستخدم [geo.js:39](../../backend/src/utils/geo.js#L39) نقطة حد أدنى 100 متر للتسعير، فيما تبقى المسافة الخام للتنبيه. تطابق النقطتين يعطي صفرًا خامًا و0.1 كم ودقيقة في دالتي التقدير قبل تحقق أي قواعد إضافية. تعني 3 كم عند 30 كم/س ست دقائق. يقبل التتبع سرعة صالحة لا تقل عن 5 كم/س وإلا يعتمد 30. عند بقاء 0.6 كم وسرعة 12 كم/س يكون التقدير 3 دقائق. لا تدخل المنعطفات أو الازدحام أو تضاريس إب في هذه الصيغة.

تحتوي [short_line:472](../../backend/src/services/ride.service.js#L472) على زوجَي إحداثيات فقط. ترسم [ibb_interactive_map.dart:394](../../masari_passenger/lib/modules/home/widgets/ibb_interactive_map.dart#L394) خطوط السائق والوجهة أو الانطلاق والوجهة أو السائق والانطلاق، ويصل [ibb_interactive_map.dart:354](../../masari_driver/lib/modules/home/widgets/ibb_interactive_map.dart#L354) نقطتين، ويحدّث [maps.jsx:70](../../admin_dashboard/src/maps.jsx#L70) خط الإدارة من قائمة نقاطه. حتى وصل عينات تاريخية متعددة لا يساوي احتساب أفضل طريق. لم يظهر استدعاء توجيه OSRM أو OpenRouteService أو Google Directions أو Mapbox أو MapLibre. google_maps_flutter تبعية D في تطبيق السائق. لا دليل على PostGIS في الامتدادات المقروءة.

عندما يغيب اتجاه صالح من الجهاز، يقدّر [_calculateBearing:407](../../masari_driver/lib/modules/home/driver_home_controller.dart#L407) الاتجاه الابتدائي بين الرصدين عبر atan2 وتطبيع الدرجات إلى المجال من صفر حتى أقل من 360. مثال الانتقال شمالًا على خط طول ثابت ينتج قرب صفر. التقلب بين عينات قريبة قد يؤثر في السهم. تُحوّل السرعة من م/ث إلى كم/س بضربها في 3.6 عند السطر 324.

### 3.2 الأجرة وثبات السعر

تقرأ [pricing.service.js:335](../../backend/src/services/pricing.service.js#L335) المسافة والمدة وتستدعي [fn_calculate_fare:670](../../database/schema.sql#L670) مثل [ride.service.js:365](../../backend/src/services/ride.service.js#L365). المعادلة الدقيقة هي

```text
fare = NUMERIC(10,2) of [ max(minimum, base + km × rate_km + minutes × rate_min) × surge ]
```

معامل الذروة يطبق **بعد** الحد الأدنى. وفق مثال economy في [schema.sql:1137](../../database/schema.sql#L1137)، الأساس 500 وسعر الكيلومتر 200 والدقيقة 20 والحد 700. عند 2.97 كم وست دقائق ومعامل 1 تكون 500 + 594 + 120 = **1214 ريالًا**. إن اكتملت بدقيقة ومسافة 2.97 كانت الأجرة 1114. تتسق الأرقام مع أول سجل في [أثر اختباري مؤرخ 22 ديسمبر:1](../../documentation/phase3_1/phase31_net.json#L1)، ولا تُعامل كسعر حي أو زمن قيادة ميداني. إذا كان المجموع 600 والحد 700 والمعامل المفترض 1.2 فالنتيجة 840.

يختار [estimateFare:615](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L615) الفئة المطابقة ويرفض جوابًا قديمًا أو سالبًا. يتحقق الخادم مجددًا عند الطلب. يمنع [20261125_pricing_integrity.sql:15](../../database/migrations/20261125_pricing_integrity.sql#L15) تغيير معاملات قاعدة مرتبطة بطلب. يتيح تعديل الوجهة للطرف إعادة حساب التقدير بالقيد نفسه ما دامت الرحلة نشطة، ويمنع تعديل نقطة الانطلاق أثناء السير في [ride.service.js:1144](../../backend/src/services/ride.service.js#L1144). لا تعني حماية المعاملات ثبات القيمة النهائية. يرسل [ride_controller.dart:323](../../masari_driver/lib/modules/rides/ride_controller.dart#L323) الحالة دون مسافة عداد، فيعود [ride.service.js:837](../../backend/src/services/ride.service.js#L837) إلى المسافة المقدرة، وتستكمل قاعدة البيانات الزمن من الطوابع عند غيابه. لا يوجد في هذا المسار جمع أطوال عينات GPS لتسوية التكلفة.

### 3.3 المطابقة والأهلية

| المسار | المدخلات والخطوات والمخرج | مثال وحدّ الاستنتاج |
|---|---|---|
| دفع الطلب · [ride.service.js:421](../../backend/src/services/ride.service.js#L421) | حساب نشط، اعتماد approved، توفر online، مركبة active من الفئة. ربط أيسر بآخر رصد. ترتيب المسافة ثم معرّف السائق. يبث للمرشحين. | الإعداد الافتراضي 5 كم و5 دقائق عند غياب القيمة، حسب السطرين 379–380. يمر رصد مجهول المسافة ويُرتب متأخرًا، ولا يطبّق الاستعلام نفسه حدّ الدقيقة. |
| سحب العروض · [ride.service.js:598](../../backend/src/services/ride.service.js#L598) | تنتهي صلاحية الطلبات القديمة، ثم فحص الاعتماد والتوفر والفئات. يقيد radius_km النتائج عند تقديم قيمة موجبة وموقع صالح. | تطلب شاشة السائق القائمة في [ride_controller.dart:207](../../masari_driver/lib/modules/rides/ride_controller.dart#L207) دون نصف قطر صريح. قد يختلف السحب عن الدفع. |
| إبراز القريب · [ride_controller.dart:424](../../masari_driver/lib/modules/rides/ride_controller.dart#L424) | يحسب السائق المسافة بالمتر ويرتب تصاعديًا ويبرز ما يقع حتى 15000 متر وفق السطر 32. | سائق على بعد 7 كم قد يرى الطلب عبر السحب ويصنفه قريبًا رغم تجاوزه 5 كم في الدفع الافتراضي. |
| الإسناد · [ride.service.js:706](../../backend/src/services/ride.service.js#L706) | قفل الطلب ثم التحقق من ملكية المركبة المختارة أو أخذ أول مركبة نشطة مطابقة بترتيب المعرّف، ثم إدراج رحلة تخضع للمحفز. | عرض الطلب على عدة مرشحين لا يسند الرحلة للأقرب تلقائيًا. أول قبول صالح يثبت بالمعاملة. |

لا توجد دالة هدف لتحسين أسطول كامل أو تدريب تنبؤي.

## 4. عمر الموقع وفقد الاتصال

| المرحلة | السلوك الدقيق | الدليل |
|---|---|---|
| جمع القراءة | تدفق السائق بمرشح مسافة 5 م، وفحص القيم والحدود ورفض (0،0) ونافذة ±60 ثانية. يتاح تثبيت يدوي بطابع لحظة الاختيار. | [driver_home_controller.dart:46](../../masari_driver/lib/modules/home/driver_home_controller.dart#L46) و91 و295 |
| النشر | محاولة كل 10 ثوانٍ في المنزل وكل 3 ثوانٍ للرحلة. يُرفض التكرار أو غياب رصد جديد، وتفصل ثانية على الأقل بين المحاولات الآلية. لا يَعِد المؤقت بعينة جديدة. | [driver_home_controller.dart:173](../../masari_driver/lib/modules/home/driver_home_controller.dart#L173) و243، [ride_controller.dart:585](../../masari_driver/lib/modules/rides/ride_controller.dart#L585) |
| تأكيد التسلم | يبعث تلقائيًا مع ACK وينتظر حتى 4 ثوانٍ. عند غياب نجاح مؤكد أو الإرسال اليدوي يستخدم PUT /drivers/me/location. تتضمن الحمولة البديلة الإحداثيات والاتجاه ووقت الرصد. | [socket_service.dart:216](../../masari_driver/lib/core/network/socket_service.dart#L216)، [driver_home_controller.dart:200](../../masari_driver/lib/modules/home/driver_home_controller.dart#L200) |
| الخادم | يرفض الرصد القديم والمتقدم أكثر من دقيقة عند تزويد الوقت، ويشترط في تحديث الصف أن يصبح الوقت أحدث. قد يرفض تكرارًا بعد ضياع ACK رغم نجاح الكتابة الأولى. | [tracking.socket.js:157](../../backend/src/sockets/tracking.socket.js#L157) و262، [driver.validator.js:363](../../backend/src/validators/driver.validator.js#L363) و[driver.service.js:784](../../backend/src/services/driver.service.js#L784) |
| التاريخ | يحد Socket.IO إدراج عينات ride_tracking بحسب آخر مزامنة للسائق والرحلة كل 3000 مللي ثانية في الذاكرة. مسار REST له إدراج منفصل في الرحلة الجارية. | [tracking.socket.js:276](../../backend/src/sockets/tracking.socket.js#L276) و[driver.service.js:843](../../backend/src/services/driver.service.js#L843) |
| الراكب | مطابقة معرّفي السائق والرحلة والزمن الأحدث وانتهاء صلاحية العرض بعد دقيقة. يجلب المتاحين كل 12 ثانية ويصالح الحالة بعد الاتصال. | [passenger_ride_controller.dart:984](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L984) و200 و263 |
| التقريب والإدارة | قائمة المتاحين للحسابات المصادقة تقرب الإحداثيات لمنزلتين وتحذف الهوية وتحد النتائج بمئة ورصد حديث. استعلام المدير يعرض آخر رصد وقد يكون قديمًا. تميّز اللوحة الدقيقة وتعيد القراءة كل 15 ثانية. | [driverExtras.service.js:355](../../backend/src/services/driverExtras.service.js#L355)، [driver.service.js:888](../../backend/src/services/driver.service.js#L888)، [dashboard.jsx:26](../../admin_dashboard/src/dashboard.jsx#L26) و90 |

مثال عملي لرصدين يفصل بينهما 70 ثانية. إذا عاد الرصد الأول بعد الثاني فهو أقدم ويُرفض، ويمكن أن يبقى السائق online دون علامة حديثة. `location_update_seconds` في بيانات التأسيس لا ينسخ تلقائيًا إلى ثوابت الهاتف. التتبع في خلفية النظام أو بعد إغلاق التطبيق تعذر التحقق من الاستخدام الفعلي له.

## 5. الأحداث والغرف

يفحص [وسيط المصافحة:54](../../backend/src/sockets/index.js#L54) JWT ونشاط الحساب ويقرأ الأدوار والصلاحيات. عند الاتصال تنضم الجلسة إلى user:{id} وتُمنح admin:sos أو admin:drivers أو admin:live-map بحسب sos.manage وdrivers.view وrides.track. تتحقق [ride.socket.js:13](../../backend/src/sockets/ride.socket.js#L13) من approved وonline لغرفة drivers:online. يفحص [tracking.socket.js:51](../../backend/src/sockets/tracking.socket.js#L51) طرف الرحلة أو التفويض وحالتها قبل إدخال الغرفتين ride:{id} وride_{id}. فيما يأتي تعني «الرحلة» الغرفتين إلا حيث حُددت واحدة.

| الحدث البرمجي | المرسل ← الوجهة المقصودة | الحمولة والمستهلك المثبت | الدليل |
|---|---|---|---|
| driver:availability:join وdriver:availability:leave | السائق إلى الخادم | اشتراك أو مغادرة مع ACK، منفصل عن PATCH التوفر. | [ride.socket.js:52](../../backend/src/sockets/ride.socket.js#L52) و88 |
| driver:availability:sync | عميل إلى الخادم | availability_status لتسوية العضوية، لم يثبت إرسال العميل الحالي. | [ride.socket.js:106](../../backend/src/sockets/ride.socket.js#L106) |
| ride:join وride:leave | الطرف إلى الخادم | معرّف الرحلة، تحقق ثم انضمام أو مغادرة الاسمين. | [tracking.socket.js:51](../../backend/src/sockets/tracking.socket.js#L51) و111 |
| driver:location_update وdriver:location:send | السائق إلى الخادم | أسماء بديلة للمعالج نفسه، الأول في Dart. الموقع والاتجاه والسرعة والوقت ورقم الرحلة عند وجودها. | [tracking.socket.js:334](../../backend/src/sockets/tracking.socket.js#L334) و[socket_service.dart:216](../../masari_driver/lib/core/network/socket_service.dart#L216) |
| passenger:location:send ثم passenger:location:update | الراكب إلى الخادم ثم ride:{id} | نقطة قبل الانطلاق لراكب الرحلة. توجد دالة إرسال، ولم يظهر استدعاء متصل بالشاشة أو مستمع سائق لهذا الحدث. | [tracking.socket.js:338](../../backend/src/sockets/tracking.socket.js#L338) و[socket_service.dart:134](../../masari_passenger/lib/core/network/socket_service.dart#L134) |
| ride:request:created وride:request:new | الخادم إلى admin:live-map، والثاني أيضًا إلى user:{id} للمرشحين | الطلب والتقدير والنقطتان. يستقبل السائق new. وصول حدث للغرفة لا يعني أن اللوحة تعرضه. | [ride.service.js:485](../../backend/src/services/ride.service.js#L485) و[socket_service.dart:93](../../masari_driver/lib/core/network/socket_service.dart#L93) |
| ride:request:taken وride:request:cancelled | الخادم إلى drivers:online والإلغاء أيضًا إلى admin:live-map | مرجع الطلب لإزالته من العروض. | [ride.service.js:763](../../backend/src/services/ride.service.js#L763) و588 |
| ride:accepted | الخادم إلى الراكب والرحلة وadmin:live-map | بيانات الرحلة والسائق للانتقال من الانتظار إلى التتبع. | [ride.service.js:758](../../backend/src/services/ride.service.js#L758) و[passenger_ride_controller.dart:934](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L934) |
| ride:status:updated وride_updated وride_cancelled | الخادم إلى الطرفين والإدارة، وحسب العملية إلى الرحلة | الأول للتحول، الثاني لتعديل الوجهة، والثالث إلغاء إضافي. تُغلق عضوية الغرف عند النهاية. | [ride.service.js:1006](../../backend/src/services/ride.service.js#L1006) و1081 و1247 |
| driver:availability:update وdriver:location:update | الخادم إلى خريطة الإدارة، والتوفر أيضًا إلى admin:drivers | حالة أو قراءة مركبة، وتحوّلها اللوحة إلى أحداث DOM. | [driver.controller.js:77](../../backend/src/controllers/driver.controller.js#L77) و87، [connection.jsx:31](../../admin_dashboard/src/connection.jsx#L31) |
| driver_location_changed وride:location:update | الخادم إلى الرحلة والراكب وخريطة الإدارة | معرّفات وموضع وزمن ومسافة وETA. يستمع الراكب واللوحة إلى الثاني. | [tracking.socket.js:293](../../backend/src/sockets/tracking.socket.js#L293) و319، [driver.service.js:869](../../backend/src/services/driver.service.js#L869) |
| driver_near_pickup وdriver_near_dropoff | الخادم إلى الرحلة والطرفين وخريطة الإدارة | نوع الهدف والمسافة والوقت والرسالة حسب المرحلة. | [proximity.service.js:75](../../backend/src/services/proximity.service.js#L75) و120 |
| driver_arrived_nearby | الخادم إلى الرحلة والراكب | تنبيه حافة الوصول، مع ETA صفري في هذه الحمولة فقط. | [proximity.service.js:131](../../backend/src/services/proximity.service.js#L131) |
| notification:new | الخادم إلى المستخدم أو admin:drivers لمراجعات الملف | إشعار أو بيانات استكمال. يرشح السائق النوع driver_onboarding. صندوق الراكب يُقرأ عبر HTTP. | [system.service.js:573](../../backend/src/services/system.service.js#L573)، [driver.service.js:28](../../backend/src/services/driver.service.js#L28)، [socket_service.dart:140](../../masari_driver/lib/core/network/socket_service.dart#L140) |
| sos:alert:new وsos:alert:updated | الخادم إلى admin:sos وصاحب البلاغ | إنشاء البلاغ وتغير القرار، مع مستمع لوحة الإدارة. | [safety.service.js:7](../../backend/src/services/safety.service.js#L7) و627 و760، [connection.jsx:36](../../admin_dashboard/src/connection.jsx#L36) |

تحدد [socket_service.dart:42](../../masari_passenger/lib/core/network/socket_service.dart#L42) و[socket_service.dart:62](../../masari_driver/lib/core/network/socket_service.dart#L62) websocket وpolling وتفعّلان عشر محاولات إعادة اتصال مع تأخير ابتدائي 2000 مللي ثانية وإعادة الاشتراك في الرحلة. لا يثبت الإعداد أن كل وسيلة نقل تفاوضت بنجاح على كل منصة. تعيد [connection.jsx:21](../../admin_dashboard/src/connection.jsx#L21) ربط المقبس عند تحديث الرمز.

## 6. تنبيهات الاقتراب

تحدد [evaluateRideProximity:47](../../backend/src/services/proximity.service.js#L47) الانطلاق هدفًا في accepted وarriving والوجهة في in_progress. تحوّل المسافة الخام إلى أمتار مقربة، وتطلق تنبيه 200 م في accepted أو in_progress فقط، وتنبيه 50 م في مرحلتي ما قبل الانطلاق. قراءة 45 م في accepted قد تستحق الحدثين، وفي arriving تستحق حدث الوصول فقط. يقفل [saveAlertOnce:10](../../backend/src/services/proximity.service.js#L10) الرحلة، يطابق الحالة ويبحث عن مفتاح الحدث في بيانات الإشعارات قبل الإدراج ثم البث. يحتفظ السائق أيضًا بإشارات محلية مرتبطة بالمرحلة في [ride_controller.dart:398](../../masari_driver/lib/modules/rides/ride_controller.dart#L398). لا يحوّل التنبيه تلقائيًا حالة الرحلة. الاختبار المرجعي [proximity.test.js:1](../../backend/tests/proximity.test.js#L1)، وحالة استقرار السجل موثقة في [MASARI_PHASE2_POST_MERGE_INTEGRATION_AR.md:65](../../documentation/MASARI_PHASE2_POST_MERGE_INTEGRATION_AR.md#L65). لا يساوي ذلك ضمان تسليم مرة واحدة لكل جهاز.
