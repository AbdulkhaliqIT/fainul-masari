# معمارية مساري وعقود التكامل

[الفهرس](README.md) · 24 ديسمبر 2026 · التقييم مبني على مسارات التشغيل في الجذر

## 1. وحدة التشغيل وحدود المسؤولية

النمط العام **عميل وخادم** بثلاث واجهات. أقرب وصف للخلفية **تطبيق أحادي معياري بطبقات** (Modular Monolith). يبدأ [server.js:12](../../backend/server.js#L12) مستمع HTTP واحدًا ويربط به Express وSocket.IO. يجمع [index.js:69](../../backend/src/routes/index.js#L69) مسارات المجالات، ويقدّم [app.js:49](../../backend/src/app.js#L49) ملفات الواجهة المجمّعة. تعتمد المجالات على تجمع اتصالات واحد في [db.js:29](../../backend/src/config/db.js#L29). لم تظهر حدود نشر مستقلة لكل مجال أو وسيط رسائل مستقل.

| الطبقة | مسؤوليتها وحدودها | دليل تطبيقي |
|---|---|---|
| العرض | شاشات Flutter وتفاعلات GetX، ومكوّنات React. تتلقى نماذج واستجابات وتعرضها. لا تصل مباشرة إلى PostgreSQL. | [passenger_home_screen.dart:274](../../masari_passenger/lib/modules/home/screens/passenger_home_screen.dart#L274)، [driver_home_screen.dart:341](../../masari_driver/lib/modules/home/screens/driver_home_screen.dart#L341)، [main.jsx:93](../../admin_dashboard/src/main.jsx#L93) |
| تنسيق التطبيق | متحكمات الهاتف تضبط مراحل الطلب والمزامنة. useResource يعيد التحميل ويعالج حالة الانتظار والفشل. | [passenger_ride_controller.dart:702](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L702)، [ride_controller.dart:239](../../masari_driver/lib/modules/rides/ride_controller.dart#L239)، [shared.jsx:26](../../admin_dashboard/src/shared.jsx#L26) |
| حدّ HTTP | التوجيه والتحقق من الهوية والحقول وتحويل طلب HTTP إلى استدعاء خدمة وإرجاع بنية مشتركة. | [ride.routes.js:25](../../backend/src/routes/ride.routes.js#L25) ← [ride.controller.js:8](../../backend/src/controllers/ride.controller.js#L8)، [apiResponse.js:15](../../backend/src/utils/apiResponse.js#L15) |
| قواعد المجال | الأهلية والتسعير والقرارات والبلاغات. ينقل بعضها إلى قيود ومحفزات تحفظ الاتساق داخل المعاملة. | [ride.service.js:202](../../backend/src/services/ride.service.js#L202)، [pricing.service.js:284](../../backend/src/services/pricing.service.js#L284)، [driver.service.js:1056](../../backend/src/services/driver.service.js#L1056) |
| الوصول إلى البيانات | استعلامات SQL أصلية عبر pg في الخدمات، وكذلك داخل مسارات التقارير والعمليات. لا مستودع Repository مستقل عام أو ORM ظاهر. | [db.js:61](../../backend/src/config/db.js#L61)، [report.routes.js:47](../../backend/src/routes/report.routes.js#L47)، [adminOperations.routes.js:47](../../backend/src/routes/adminOperations.routes.js#L47) |
| التخزين | جداول وأقفال وقيود ودوال وعروض PostgreSQL، وذاكرة محلية محدودة للجلسات والفكة. | [القاموس والقيود](MASARI_DATABASE_TECHNOLOGIES_AR.md)، [jwt.js:10](../../backend/src/utils/jwt.js#L10)، [driverExtras.service.js:6](../../backend/src/services/driverExtras.service.js#L6) |
| الأحداث | مصادقة المصافحة، إدارة الغرف ونشر حركة السائق والتحولات. يحتفظ REST بالاستعلام والتحكم والمصالحة. | [index.js:54](../../backend/src/sockets/index.js#L54)، [tracking.socket.js:51](../../backend/src/sockets/tracking.socket.js#L51)، [ride.socket.js:33](../../backend/src/sockets/ride.socket.js#L33) |
| التكامل الخارجي | تطلب الواجهات البلاطات مباشرة ويتوسط مسار geo في البحث والعناوين. لا يستدعي PostgreSQL مزود خرائط. | [geo.routes.js:227](../../backend/src/routes/geo.routes.js#L227)، [maps.jsx:4](../../admin_dashboard/src/maps.jsx#L4) |

توجد طبقة خدمات ونقاط تحكم وتوجيه تشبه أجزاء MVC. لا تظهر طبقة View خادمية شاملة أو فصل صارم للوصول إلى البيانات. [report.routes.js:41](../../backend/src/routes/report.routes.js#L41) مثال صريح لمسار يتضمن الاستعلام والتحويل إلى CSV معًا. تمثل مخططات العلاقات والتدفق أدناه أجزاء مختارة، ويعرض قاموس البيانات كل FK، بما في ذلك المركبة. خطوط الخدمات الخارجية تصف نية الاتصال المثبتة في الشيفرة.

## 2. المخططات

### 2.1 بنية النظام · System Architecture

```mermaid
flowchart LR
  P["masari_passenger"] --> H["backend/server.js"]
  D["masari_driver"] --> H
  A["admin_dashboard"] --> H
  H --> E["Express app.js"]
  H --> S["Socket.IO"]
  E --> X["routes and controllers"]
  X --> V["services"]
  S --> V
  V --> G["pg Pool"]
  S --> G
  X --> G
  G --> DB[("PostgreSQL")]
  E --> W["admin_dashboard/dist"]
```

### 2.2 حزمة التقنيات · Technology Stack

```mermaid
flowchart TB
  P["Flutter and Dart"] --> G["GetX"]
  P --> F["flutter_map and Geolocator"]
  P --> D["Dio and socket_io_client"]
  A["React and JSX"] --> B["esbuild and Tailwind CSS"]
  A --> L["Leaflet and Chart.js"]
  A --> C["Fetch and Socket.IO client"]
  D --> N["Node.js and Express and Socket.IO"]
  C --> N
  N --> R["pg"]
  R --> Q["SQL and PL/pgSQL"]
```

### 2.3 السياق والجهات الخارجية · System Context

```mermaid
flowchart LR
  P["الراكب"] <--> M["مساري"]
  D["السائق"] <--> M
  A["المدير"] <--> M
  O["خدمة الموقع في الجهاز"] --> M
  M --> T["OpenStreetMap tiles"]
  M --> N["Nominatim"]
  M --> F["Photon"]
```

### 2.4 تكامل الواجهات · Application Integration

```mermaid
flowchart TB
  P["Dio passenger"] --> R["API v1"]
  D["Dio driver"] --> R
  A["js/api.js"] --> R
  R --> S["ride.service.js"]
  S --> I["Socket.IO"]
  I --> U["user rooms"]
  I --> V["ride rooms"]
  I --> H["admin live map"]
  U --> X["socket_service.dart"]
  V --> X
  H --> Y["connection.jsx"]
```

### 2.5 تدفق البيانات · Data Flow

```mermaid
flowchart LR
  P["الراكب"] -->|coordinates| Q["pricing.service"]
  Q --> F["fn_calculate_fare"]
  F -->|quote| P
  P -->|confirm| R["ride.service"]
  R --> T[("ride_requests")]
  D["السائق"] -->|accept| R
  T -->|request_id| J[("rides")]
  R --> J
  J -->|trigger| K[("loyalty_transactions")]
  J -->|query| A["report.routes"]
  A -->|JSON or CSV| M["reports.jsx"]
```

### 2.6 تسلسل الرحلة · Ride Lifecycle

```mermaid
sequenceDiagram
  participant P as masari_passenger
  participant B as Express
  participant Q as PostgreSQL
  participant S as Socket.IO
  participant D as masari_driver
  participant A as admin_dashboard
  P->>B: POST /pricing/estimate
  B->>Q: fn_calculate_fare
  Q-->>B: estimated_fare
  B-->>P: quote
  P->>B: POST /ride-requests
  B->>Q: lock passenger and insert pending request
  Q-->>B: request_id
  B->>S: ride:request:new
  S-->>D: eligible driver room
  D->>B: POST /ride-requests/:id/accept
  B->>Q: lock request and insert accepted ride
  Q-->>B: ride_id
  B->>S: ride:accepted
  S-->>P: ride with driver
  loop arriving then in_progress then completed
    D->>B: PATCH /rides/:id/status
    B->>Q: validate transition and apply triggers
    Q-->>B: updated ride
    B->>S: ride:status:updated
    S-->>P: current state
  end
  A->>B: GET /admin/reports/rides
  B->>Q: select rides by creation date
  B-->>A: JSON or CSV
```

### 2.7 تتبّع الموقع · Real-Time Location Tracking

```mermaid
flowchart TD
  G["Geolocator"] --> H["DriverHomeController"]
  M["Manual pin"] --> H
  H -->|automatic| S["driver:location_update"]
  H -->|manual or no ACK| R["PUT /drivers/me/location"]
  S --> T["tracking.socket.js"]
  R --> V["driver.service.js"]
  T --> L[("driver_realtime_locations")]
  V --> L
  T --> Q["proximity.service.js"]
  V --> Q
  T --> K[("ride_tracking")]
  V --> K
  Q --> N[("notifications")]
  T --> Z["ride:location:update"]
  V --> Z
  Z --> P["PassengerRideController"]
  Z --> A["connection.jsx"]
```

### 2.8 المصادقة والتفويض · Authentication and Authorization

```mermaid
flowchart TD
  A["POST /auth/login"] --> B["IP rate limit and validation"]
  B --> C["auth.service and bcryptjs"]
  C --> D["jwt.js token pair"]
  D --> E["Bearer HTTP"]
  D --> F["Socket.IO handshake"]
  E --> G["auth.middleware"]
  F --> H["sockets/index.js"]
  G --> I["users and vw_user_permissions"]
  H --> I
  I --> J["role or permission"]
  J --> K["resource ownership"]
  K --> L["operation or room"]
  D --> M["refresh hash in process memory"]
  M --> N["POST /auth/refresh"]
  N --> D
```

### 2.9 علاقات المجالات · Database Domain Relationships

```mermaid
erDiagram
  users ||--o{ user_roles : holds
  roles ||--o{ user_roles : assigned
  roles ||--o{ role_permissions : grants
  permissions ||--o{ role_permissions : allows
  users ||--o| drivers : profile
  users ||--o| passengers : profile
  drivers ||--o{ vehicles : owns
  drivers ||--o{ driver_documents : submits
  driver_documents ||--o| driver_document_attachments : contains
  drivers ||--o| driver_realtime_locations : latest
  vehicle_categories ||--o{ vehicles : classifies
  vehicle_categories ||--o{ pricing_rules : prices
  passengers ||--o{ ride_requests : makes
  pricing_rules ||--o{ ride_requests : quotes
  ride_requests ||--o| rides : becomes
  vehicles ||--o{ rides : serves
  drivers ||--o{ rides : drives
  rides ||--o{ ride_tracking : records
  rides ||--o{ ratings : receives
  rides o|--o{ complaints : concerns
  rides ||--o{ lost_items : relates
  passengers ||--o{ loyalty_transactions : earns
  users ||--o{ notifications : receives
  users ||--o{ admin_audit_logs : acts
```

## 3. من تأكيد الطلب إلى تقرير المدير

1. يربط [passenger_home_screen.dart:800](../../masari_passenger/lib/modules/home/screens/passenger_home_screen.dart#L800) التأكيد بالسعر الحالي، ويجهز [passenger_ride_controller.dart:702](../../masari_passenger/lib/modules/rides/passenger_ride_controller.dart#L702) الفئة والإحداثيات والمعالم. يقرأ الخادم القاعدة الفعالة مجددًا ويحسب التقدير داخل إنشاء الطلب. لا يثق بمجرد رقم يظهر في الهاتف.
2. بعد قفل الراكب وحفظ الطلب وإتمام المعاملة، ينشر [ride.service.js:485](../../backend/src/services/ride.service.js#L485) إشعارًا للمتابعة وغرف المرشحين. يستطيع السائق أيضًا سحب القائمة. يتنافس القبول على صف الطلب، ثم يعيد الخادم رحلة بمعرّف مستقل. تميّز [ride_controller.dart:239](../../masari_driver/lib/modules/rides/ride_controller.dart#L239) بين رقم الطلب عند القبول ورقم الرحلة في السطر 329.
3. عند القبول ينضم الراكب إلى الغرفة، وتتجه قياسات السائق إلى التخزين والبث. تنفذ تغييرات الحالة بطلب PATCH، وتفحص الخدمة علاقة الفاعل وتسمح بتقدم المراحل للسائق أو مدير الرحلات المخوّل. يُسمح للطرف بالإلغاء وفق الحالة والسبب. راجع [ride.service.js:795](../../backend/src/services/ride.service.js#L795) و828.
4. يتحقق محرك البيانات من تسلسل الانتقالات ويشتق المدة والتكلفة والولاء. يرسل [ride.service.js:1006](../../backend/src/services/ride.service.js#L1006) الحالة للطرفين واللوحة ويُخرج المقابس من غرف الرحلة المنتهية. لا يعتمد التقرير على تلقي الحدث.
5. يرسل [reports.jsx:12](../../admin_dashboard/src/reports.jsx#L12) الفترة والحالة. يجمع [report.routes.js:41](../../backend/src/routes/report.routes.js#L41) الرحلات بحسب **وقت إنشاء الرحلة** ضمن حد بداية شامل وحد يوم تالٍ غير شامل، ويربط المستخدمين والمركبة ويحسب SUM OVER قبل الإرجاع. يرفض ما يتجاوز 5000 صف، ويتيح CSV بالمرشحات نفسها. يساند ذلك [اختبار الويب في 22 ديسمبر:36](../../documentation/MASARI_PHASE3_DRIVER_ONBOARDING_AR.md#L36) دون إثبات أداء عند 5000.

## 4. البروتوكول واستعادة الاتصال

يسبق المسارات أصل قابل للضبط في [api_endpoints.dart:7](../../masari_driver/lib/core/constants/api_endpoints.dart#L7). يستخدم الويب أصل الصفحة، وAndroid عنوان مضيف المحاكي الافتراضي، ثم تلحق بادئة API. ترسل Dio وFetch كائنات JSON، مع استثناءات HTML وCSV ومحتوى المرفق الثنائي. تستعمل المصادقة HTTP Bearer، وينقل Socket.IO الرمز في المصافحة وله بروتوكول أحداث فوق وسائل النقل المتاحة. لا تعادل إعادة قراءة REST كل عدة ثوانٍ نقل Engine.IO طويل الانتظار. راجع [أسماء الغرف والأحداث وفترات المزامنة](MASARI_MAPS_GPS_REALTIME_AR.md). لا يضمن ACK واحد وصول كل مستهلك. عند انقطاع الاتصال يتحقق العميل من الحالة المخزنة، ولا تظهر طوابير دائمة تكفل إعادة بث كل حدث.

## 5. قابلية التطوير والقيود

- يتيح فصل خدمات الرحلة والتسعير والتحقق اختبار القواعد مستقلة نسبيًا. يحد تكرار المسارات وتداخل SQL مع التوجيه من اتساق الصيانة. يمكن قياس الانحراف دوريًا بمقارنة الأزواج HTTP مع OpenAPI.
- يعتمد إبطال الرموز ومحدد الدخول وبعض المخابئ على Map داخل العملية. لا يظهر محوّل Socket.IO مشترك لعدة عمليات. قبل التوسع الأفقي يلزم حسم مشاركة الجلسات والغرف وإبطال الرموز بين النسخ، ثم قياس التسليم بعد إعادة الاتصال.
- تُجلب مجموعة مرشحين قبل حساب المسافات وفرزها في JavaScript. تكلفة المسح خطية والفرز في الحالة المعتادة من رتبة n log n. ينبغي قياس عدد الصفوف والمهلة وازدحام Pool وكلفة بث المواقع قبل إطلاق وصف قابلية التحمل. نتائج التكامل الوظيفي لا تُعد اختبار حمل.
- تُرسل المواقع بأزمنة رصد وتُفحص الملكية، لكن الاستعلام الإداري قد يعرض آخر رصد قديم مع عمره. ينبغي وضع سياسة احتفاظ ومراجعة صلاحيات التتبع وتوضيح أثر إرسال الإحداثيات إلى مزوّدي العناوين.

## 6. سجل HTTP المستخرج من التسجيل الفعلي للمسارات

**125 زوجًا من الطريقة والمسار تحت /api/v1**، إضافة إلى `GET /health` العام في [app.js:64](../../backend/src/app.js#L64) الذي يستخدم healthHandler نفسه، أي 126 زوجًا. لا يشمل العد الملفات الساكنة في /admin أو نقل Socket.IO أو HEAD وOPTIONS الضمنيين. الدليل B للتسجيل في الشيفرة، وA فقط للسيناريوهات التي يحددها التقرير الرئيسي. رُبطت بادئات [index.js:70](../../backend/src/routes/index.js#L70) بالتعريفات الفرعية، مع توحيد شكل معاملات المسار للمقارنة. تُسجّل مسارات active وhistory قبل المسار المتغير.

علامة † تعني غياب الزوج في قسم paths من [openapi.spec.js:150](../../backend/src/docs/openapi.spec.js#L150). يوجد 101 زوج موصوف مع مسار الصحة الجذري، و25 غير موصوفة. لا يشمل هذا الحكم مطابقة بنية كل استجابة. يذكر الوصف العام في السطر 155 عددًا قديمًا للجداول.

ر = الراكب، س = السائق، م = المدير، ه = الهاتفان، ك = الثلاثة، رم = الراكب والمدير، أ = متصفح التوثيق أو الفحص، غ = تعذر التحقق من الاستخدام الفعلي بواسطة عميل حالي. هذا عمود الاستهلاك المرصود في المصدر، وقد يتوافر مسار آخر للوظيفة. مثلًا تُقرأ وثائق السائق من /drivers/me في [profile_controller.dart:106](../../masari_driver/lib/modules/profile/profile_controller.dart#L106). «عام» بلا حارس دخول في المسار، وRefresh يتطلب رمز تحديث في الجسم، وكل دور أو صلاحية مسماة تفترض JWT وصول. يضاف تحقق الملكية والحالة داخل الخدمة حيث ينطبق. عمود الجداول يورد المحورية فقط، ويستثني استعلامات الجلسة والتدقيق العرضية وآثار المحفزات غير المباشرة.

| HTTP | المسار بعد البادئة | الغرض | الحارس | العميل | الخدمة أو المعالج | البيانات | التسجيل |
|---|---|---|---|---|---|---|---|
| GET | `/admin/bus-routes` | عرض الخطوط | bus_routes.manage | م | adminOperations.routes | bus_routes | [adminOperations:37](../../backend/src/routes/adminOperations.routes.js#L37) † |
| POST | `/admin/bus-routes` | إنشاء خط | bus_routes.manage | م | adminOperations.routes | bus_routes | [adminOperations:41](../../backend/src/routes/adminOperations.routes.js#L41) † |
| PATCH | `/admin/bus-routes/:id` | تعديل خط | bus_routes.manage | م | adminOperations.routes | bus_routes | [adminOperations:54](../../backend/src/routes/adminOperations.routes.js#L54) † |
| GET | `/admin/violations` | المخالفات والعقوبات | violations.manage | م | adminOperations.routes | driver_violations driver_penalties users | [adminOperations:74](../../backend/src/routes/adminOperations.routes.js#L74) † |
| POST | `/admin/violations` | تسجيل مخالفة | violations.manage | م | adminOperations.routes | driver_violations drivers rides complaints | [adminOperations:83](../../backend/src/routes/adminOperations.routes.js#L83) † |
| PATCH | `/admin/violations/:id` | مراجعة مخالفة | violations.manage | م | adminOperations.routes | driver_violations | [adminOperations:106](../../backend/src/routes/adminOperations.routes.js#L106) † |
| POST | `/admin/violations/:id/penalties` | فرض عقوبة | violations.manage | م | adminOperations.routes | driver_violations driver_penalties drivers | [adminOperations:124](../../backend/src/routes/adminOperations.routes.js#L124) † |
| POST | `/auth/register/passenger` | تسجيل راكب | عام | ر | [auth.registerPassenger:157](../../backend/src/services/auth.service.js#L157) | users user_roles passengers | [auth:22](../../backend/src/routes/auth.routes.js#L22) |
| POST | `/auth/register/driver` | تسجيل سائق | عام | س | [auth.registerDriver:203](../../backend/src/services/auth.service.js#L203) | users user_roles drivers | [auth:27](../../backend/src/routes/auth.routes.js#L27) |
| POST | `/auth/login` | دخول | عام | ك | [auth.login:249](../../backend/src/services/auth.service.js#L249) | users user_roles | [auth:32](../../backend/src/routes/auth.routes.js#L32) |
| POST | `/auth/refresh` | تدوير الرموز | Refresh | ك | [auth.refreshSession:291](../../backend/src/services/auth.service.js#L291) | users + ذاكرة | [auth:33](../../backend/src/routes/auth.routes.js#L33) |
| POST | `/auth/logout` | إنهاء الجلسة | JWT | ك | [auth.logout:315](../../backend/src/services/auth.service.js#L315) | ذاكرة الجلسات | [auth:34](../../backend/src/routes/auth.routes.js#L34) |
| GET | `/auth/me` | هوية وصلاحيات | JWT | ك | [auth.getMe:328](../../backend/src/services/auth.service.js#L328) | users vw_user_permissions | [auth:35](../../backend/src/routes/auth.routes.js#L35) |
| PATCH | `/auth/password` | تغيير كلمة المرور | JWT | رم | [auth.changePassword:335](../../backend/src/services/auth.service.js#L335) | users | [auth:36](../../backend/src/routes/auth.routes.js#L36) |
| GET | `/openapi.json` | وصف الواجهة | عام | أ | docs.routes | وصف ثابت | [docs:9](../../backend/src/routes/docs.routes.js#L9) |
| GET | `/docs` | Swagger UI | عام | أ | docs.routes | وصف ثابت | [docs:17](../../backend/src/routes/docs.routes.js#L17) |
| GET | `/drivers/me` | ملف السائق | driver | س | [driver.getMyDriverProfile:219](../../backend/src/services/driver.service.js#L219) | drivers users vehicles driver_documents | [driver:24](../../backend/src/routes/driver.routes.js#L24) |
| PATCH | `/drivers/me` | تعديل الرخصة | driver | س | [driver.updateMyDriverProfile:226](../../backend/src/services/driver.service.js#L226) | drivers | [driver:31](../../backend/src/routes/driver.routes.js#L31) |
| PATCH | `/drivers/me/availability` | ضبط التوفر | driver.availability.update | س | [driver.updateMyAvailability:684](../../backend/src/services/driver.service.js#L684) | drivers vehicles | [driver:39](../../backend/src/routes/driver.routes.js#L39) |
| PUT | `/drivers/me/location` | رصد موقع | driver.location.update | س | [driver.updateMyLocation:758](../../backend/src/services/driver.service.js#L758) | driver_realtime_locations rides ride_tracking | [driver:47](../../backend/src/routes/driver.routes.js#L47) |
| GET | `/drivers/me/vehicles` | مركباتي | driver | س | [driver.listMyVehicles:298](../../backend/src/services/driver.service.js#L298) | vehicles | [driver:55](../../backend/src/routes/driver.routes.js#L55) |
| POST | `/drivers/me/vehicles` | إضافة مركبة | driver.vehicles.manage | س | [driver.addMyVehicle:329](../../backend/src/services/driver.service.js#L329) | vehicles vehicle_categories | [driver:62](../../backend/src/routes/driver.routes.js#L62) |
| PATCH | `/drivers/me/vehicles/:id` | تعديل مركبة | driver.vehicles.manage | س | [driver.updateMyVehicle:410](../../backend/src/services/driver.service.js#L410) | vehicles vehicle_categories | [driver:70](../../backend/src/routes/driver.routes.js#L70) |
| GET | `/drivers/me/documents` | وثائقي | driver | غ | [driver.listMyDocuments:513](../../backend/src/services/driver.service.js#L513) | driver_documents | [driver:78](../../backend/src/routes/driver.routes.js#L78) |
| POST | `/drivers/me/documents` | رفع وثيقة | driver.documents.upload | س | [driver.uploadDriverDocument:546](../../backend/src/services/driver.service.js#L546) | driver_documents driver_document_attachments | [driver:85](../../backend/src/routes/driver.routes.js#L85) |
| GET | `/admin/live-locations` | آخر المواقع | rides.track | م | [driver.listLiveLocations:888](../../backend/src/services/driver.service.js#L888) | driver_realtime_locations vehicles rides | [driver:97](../../backend/src/routes/driver.routes.js#L97) † |
| GET | `/admin/drivers` | قائمة السائقين | drivers.view | م | [driver.listDrivers:922](../../backend/src/services/driver.service.js#L922) | drivers users | [driver:102](../../backend/src/routes/driver.routes.js#L102) |
| GET | `/admin/drivers/:id` | تفاصيل السائق | drivers.view | م | [driver.getDriverById:1038](../../backend/src/services/driver.service.js#L1038) | drivers users vehicles driver_documents | [driver:109](../../backend/src/routes/driver.routes.js#L109) |
| PATCH | `/admin/drivers/:id/approval` | قرار الحساب | drivers.approve / drivers.suspend | م | [driver.updateDriverApprovalStatus:1056](../../backend/src/services/driver.service.js#L1056) | drivers notifications | [driver:117](../../backend/src/routes/driver.routes.js#L117) |
| GET | `/admin/documents` | سجل الوثائق | documents.review | م | [driver.listDriverDocuments:1167](../../backend/src/services/driver.service.js#L1167) | driver_documents | [driver:133](../../backend/src/routes/driver.routes.js#L133) |
| PATCH | `/admin/documents/:id/review` | قرار الوثيقة | documents.review | م | [driver.reviewDriverDocument:1253](../../backend/src/services/driver.service.js#L1253) | driver_documents notifications | [driver:140](../../backend/src/routes/driver.routes.js#L140) |
| GET | `/admin/documents/:id/attachment` | قراءة المرفق | documents.review | م | [driver.getDocumentAttachment:672](../../backend/src/services/driver.service.js#L672) | driver_document_attachments | [driver:148](../../backend/src/routes/driver.routes.js#L148) |
| GET | `/admin/vehicles` | الأسطول | vehicles.manage | م | [driver.listAllVehicles:1369](../../backend/src/services/driver.service.js#L1369) | vehicles | [driver:156](../../backend/src/routes/driver.routes.js#L156) |
| PATCH | `/admin/vehicles/:id/status` | حالة مركبة | vehicles.manage | م | [driver.updateVehicleStatus:1467](../../backend/src/services/driver.service.js#L1467) | vehicles drivers | [driver:163](../../backend/src/routes/driver.routes.js#L163) |
| PATCH | `/admin/vehicles/:id` | تعديل إداري | vehicles.manage | م | [driver.updateVehicleAsAdmin:1566](../../backend/src/services/driver.service.js#L1566) | vehicles vehicle_categories | [driver:171](../../backend/src/routes/driver.routes.js#L171) † |
| GET | `/drivers/me/wallet` | صافي السائق | driver | س | [driverExtras.getDriverWalletSummary:11](../../backend/src/services/driverExtras.service.js#L11) | rides system_settings | [driverExtras:10](../../backend/src/routes/driverExtras.routes.js#L10) † |
| POST | `/drivers/me/wallet/transfer-change` | تسجيل فكة | driver | س | [driverExtras.transferChangeToPassengerWallet:144](../../backend/src/services/driverExtras.service.js#L144) | rides + ذاكرة | [driverExtras:17](../../backend/src/routes/driverExtras.routes.js#L17) † |
| GET | `/drivers/me/ratings` | تقييمات السائق | driver | س | [driverExtras.getDriverRatings:190](../../backend/src/services/driverExtras.service.js#L190) | ratings | [driverExtras:24](../../backend/src/routes/driverExtras.routes.js#L24) † |
| GET | `/drivers/online-locations` | مواقع تقريبية | JWT | ه | [driverExtras.listOnlineDriversLocations:355](../../backend/src/services/driverExtras.service.js#L355) | driver_realtime_locations drivers users | [driverExtras:31](../../backend/src/routes/driverExtras.routes.js#L31) † |
| GET | `/notifications` | صندوق التنبيهات | JWT | ه | [driverExtras.listUserNotifications:255](../../backend/src/services/driverExtras.service.js#L255) | notifications | [driverExtras:40](../../backend/src/routes/driverExtras.routes.js#L40) † |
| DELETE | `/notifications/:id` | حذف إشعار | JWT | ر | [driverExtras.deleteNotification:295](../../backend/src/services/driverExtras.service.js#L295) | notifications | [driverExtras:41](../../backend/src/routes/driverExtras.routes.js#L41) † |
| GET | `/complaints` | شكاواي | JWT | ه | [driverExtras.listUserComplaints:316](../../backend/src/services/driverExtras.service.js#L316) | complaints | [driverExtras:46](../../backend/src/routes/driverExtras.routes.js#L46) |
| GET | `/passengers/me/wallet` | ملخص الراكب | passenger | ر | [driverExtras.getPassengerWalletSummary:381](../../backend/src/services/driverExtras.service.js#L381) | passengers loyalty_transactions rides | [driverExtras:51](../../backend/src/routes/driverExtras.routes.js#L51) † |
| POST | `/passengers/me/rewards/:rewardId/redeem` | استبدال | passenger | ر | [driverExtras.redeemPassengerReward:492](../../backend/src/services/driverExtras.service.js#L492) | loyalty_rewards passengers loyalty_transactions | [driverExtras:58](../../backend/src/routes/driverExtras.routes.js#L58) † |
| GET | `/passengers/me/ratings` | تقييمات الراكب | passenger | ر | [driverExtras.getPassengerRatings:526](../../backend/src/services/driverExtras.service.js#L526) | ratings | [driverExtras:65](../../backend/src/routes/driverExtras.routes.js#L65) † |
| GET | `/geo/reverse` | إحداثيات إلى اسم | عام | ه | geo.routes | locations | [geo:202](../../backend/src/routes/geo.routes.js#L202) † |
| GET | `/geo/search` | بحث مكاني | عام | ر | geo.routes | locations | [geo:301](../../backend/src/routes/geo.routes.js#L301) † |
| GET | `/health` | فحص الخدمة | عام | أ | healthHandler | vw_admin_dashboard_kpis | [index:69](../../backend/src/routes/index.js#L69) |
| GET | `/vehicle-categories` | فئات نشطة | عام | ه | [pricing.listVehicleCategories:88](../../backend/src/services/pricing.service.js#L88) | vehicle_categories pricing_rules | [pricing:25](../../backend/src/routes/pricing.routes.js#L25) |
| GET | `/locations` | المعالم | عام | رم | [pricing.listLocations:663](../../backend/src/services/pricing.service.js#L663) | locations | [pricing:27](../../backend/src/routes/pricing.routes.js#L27) |
| GET | `/locations/:id` | تفاصيل معلم | عام | غ | [pricing.getLocationById:733](../../backend/src/services/pricing.service.js#L733) | locations | [pricing:33](../../backend/src/routes/pricing.routes.js#L33) |
| POST | `/pricing/estimate` | تقدير الأجرة | JWT | ر | [pricing.estimateRideFare:284](../../backend/src/services/pricing.service.js#L284) | vehicle_categories pricing_rules | [pricing:39](../../backend/src/routes/pricing.routes.js#L39) |
| GET | `/admin/vehicle-categories` | الفئات | pricing.manage | م | [pricing.listVehicleCategories:88](../../backend/src/services/pricing.service.js#L88) | vehicle_categories pricing_rules | [pricing:51](../../backend/src/routes/pricing.routes.js#L51) |
| POST | `/admin/vehicle-categories` | إضافة فئة | pricing.manage | م | [pricing.createVehicleCategory:158](../../backend/src/services/pricing.service.js#L158) | vehicle_categories | [pricing:57](../../backend/src/routes/pricing.routes.js#L57) |
| PATCH | `/admin/vehicle-categories/:id` | تعديل فئة | pricing.manage | م | [pricing.updateVehicleCategory:209](../../backend/src/services/pricing.service.js#L209) | vehicle_categories | [pricing:64](../../backend/src/routes/pricing.routes.js#L64) |
| GET | `/admin/pricing-rules` | قواعد الأجرة | pricing.manage | م | [pricing.listPricingRules:439](../../backend/src/services/pricing.service.js#L439) | pricing_rules | [pricing:71](../../backend/src/routes/pricing.routes.js#L71) |
| POST | `/admin/pricing-rules` | قاعدة جديدة | pricing.manage | م | [pricing.createPricingRule:475](../../backend/src/services/pricing.service.js#L475) | pricing_rules vehicle_categories | [pricing:77](../../backend/src/routes/pricing.routes.js#L77) |
| PATCH | `/admin/pricing-rules/:id` | تعديل قاعدة | pricing.manage | م | [pricing.updatePricingRule:543](../../backend/src/services/pricing.service.js#L543) | pricing_rules | [pricing:84](../../backend/src/routes/pricing.routes.js#L84) |
| POST | `/admin/locations` | إضافة معلم | pricing.manage | م | [pricing.createLocation:744](../../backend/src/services/pricing.service.js#L744) | locations | [pricing:91](../../backend/src/routes/pricing.routes.js#L91) |
| PATCH | `/admin/locations/:id` | تعديل معلم | pricing.manage | م | [pricing.updateLocation:788](../../backend/src/services/pricing.service.js#L788) | locations | [pricing:98](../../backend/src/routes/pricing.routes.js#L98) |
| GET | `/admin/reports/rides` | تقرير الرحلات وCSV | reports.view | م | report.routes | rides users vehicles | [report:41](../../backend/src/routes/report.routes.js#L41) † |
| GET | `/admin/reports/ratings` | تقرير التقييمات | reports.view | م | report.routes | ratings users | [report:75](../../backend/src/routes/report.routes.js#L75) † |
| POST | `/ride-requests` | طلب جديد | passenger.rides.request | ر | [ride.createRideRequest:202](../../backend/src/services/ride.service.js#L202) | ride_requests passengers pricing_rules drivers vehicles | [ride:25](../../backend/src/routes/ride.routes.js#L25) |
| GET | `/ride-requests/active` | الطلب المعلق | passenger | ر | [ride.getMyActiveRideRequest:497](../../backend/src/services/ride.service.js#L497) | ride_requests | [ride:34](../../backend/src/routes/ride.routes.js#L34) |
| PATCH | `/ride-requests/:id/cancel` | إلغاء الطلب | passenger.rides.cancel | ر | [ride.cancelRideRequest:540](../../backend/src/services/ride.service.js#L540) | ride_requests | [ride:42](../../backend/src/routes/ride.routes.js#L42) |
| GET | `/driver/ride-requests/available` | عروض للسائق | driver.rides.accept | غ | [ride.listAvailableRideRequestsForDriver:598](../../backend/src/services/ride.service.js#L598) | ride_requests vehicles drivers | [ride:51](../../backend/src/routes/ride.routes.js#L51) |
| POST | `/driver/ride-requests/:id/accept` | قبول الطلب | driver.rides.accept | غ | [ride.acceptRideRequest:706](../../backend/src/services/ride.service.js#L706) | ride_requests rides vehicles drivers | [ride:59](../../backend/src/routes/ride.routes.js#L59) |
| GET | `/rides/my` | رحلاتي | JWT | غ | [ride.listMyRides:904](../../backend/src/services/ride.service.js#L904) | rides ride_requests | [ride:68](../../backend/src/routes/ride.routes.js#L68) |
| GET | `/rides/:id` | تفاصيل رحلة | JWT | ك | [ride.getRideById:874](../../backend/src/services/ride.service.js#L874) | rides ride_requests ride_tracking | [ride:76](../../backend/src/routes/ride.routes.js#L76) |
| PATCH | `/rides/:id/status` | انتقال الحالة | JWT | س | [ride.updateRideStatus:776](../../backend/src/services/ride.service.js#L776) | rides ride_requests loyalty_transactions | [ride:84](../../backend/src/routes/ride.routes.js#L84) |
| PUT | `/rides/:id/cancel` | إلغاء الرحلة | JWT | ر | [ride.cancelActiveRide:1069](../../backend/src/services/ride.service.js#L1069) | rides drivers | [ride:92](../../backend/src/routes/ride.routes.js#L92) † |
| PUT | `/rides/:id/update-destination` | تحديث الوجهة | JWT | ر | [ride.updateRideDestination:1097](../../backend/src/services/ride.service.js#L1097) | rides ride_requests pricing_rules | [ride:100](../../backend/src/routes/ride.routes.js#L100) † |
| GET | `/admin/rides` | رحلات الإدارة | rides.view | م | [ride.listAdminRides:945](../../backend/src/services/ride.service.js#L945) | rides ride_requests | [ride:112](../../backend/src/routes/ride.routes.js#L112) |
| PATCH | `/admin/rides/:id/cancel` | إلغاء إداري | rides.manage | م | [ride.adminForceCancelRide:1019](../../backend/src/services/ride.service.js#L1019) | rides admin_audit_logs | [ride:119](../../backend/src/routes/ride.routes.js#L119) |
| GET | `/ride-requests/available` | العروض للمحمول | driver.rides.accept | س | [ride.listAvailableRideRequestsForDriver:598](../../backend/src/services/ride.service.js#L598) | ride_requests vehicles drivers | [rideMobile:13](../../backend/src/routes/rideMobile.routes.js#L13) |
| GET | `/ride-requests/scheduled` | قائمة بوقت الانتهاء | driver.rides.accept | س | [rideMobile.listScheduledRideRequests:197](../../backend/src/services/rideMobile.service.js#L197) | ride_requests vehicles | [rideMobile:20](../../backend/src/routes/rideMobile.routes.js#L20) † |
| POST | `/ride-requests/:id/accept` | قبول للمحمول | driver.rides.accept | س | [ride.acceptRideRequest:706](../../backend/src/services/ride.service.js#L706) | ride_requests rides vehicles drivers | [rideMobile:27](../../backend/src/routes/rideMobile.routes.js#L27) |
| POST | `/rides` | طلب باسم بديل | passenger.rides.request | غ | [ride.createRideRequest:202](../../backend/src/services/ride.service.js#L202) | ride_requests passengers pricing_rules | [rideMobile:39](../../backend/src/routes/rideMobile.routes.js#L39) |
| GET | `/rides/active` | الرحلة النشطة | JWT | ه | [rideMobile.getActiveRideForUser:151](../../backend/src/services/rideMobile.service.js#L151) | rides ride_requests | [rideMobile:47](../../backend/src/routes/rideMobile.routes.js#L47) |
| GET | `/rides/history` | سجل الرحلات | JWT | ه | [rideMobile.listRideHistoryForUser:170](../../backend/src/services/rideMobile.service.js#L170) | rides ride_requests | [rideMobile:48](../../backend/src/routes/rideMobile.routes.js#L48) |
| POST | `/ratings` | تقييم | JWT | غ | [safety.createRideRating:104](../../backend/src/services/safety.service.js#L104) | ratings rides | [safety:30](../../backend/src/routes/safety.routes.js#L30) |
| POST | `/rides/:rideId/ratings` | تقييم رحلة | JWT | ر | [safety.createRideRating:104](../../backend/src/services/safety.service.js#L104) | ratings rides | [safety:37](../../backend/src/routes/safety.routes.js#L37) |
| GET | `/ratings/my` | تقييماتي | JWT | غ | [safety.listMyRatings:200](../../backend/src/services/safety.service.js#L200) | ratings | [safety:44](../../backend/src/routes/safety.routes.js#L44) |
| GET | `/rides/:rideId/ratings` | تقييمات رحلة | JWT | غ | [safety.listRideRatings:161](../../backend/src/services/safety.service.js#L161) | ratings rides | [safety:46](../../backend/src/routes/safety.routes.js#L46) |
| POST | `/complaints` | إنشاء شكوى | JWT | ه | [safety.createComplaint:239](../../backend/src/services/safety.service.js#L239) | complaints | [safety:54](../../backend/src/routes/safety.routes.js#L54) |
| GET | `/complaints/my` | شكاوى المستخدم | JWT | غ | [safety.listMyComplaints:263](../../backend/src/services/safety.service.js#L263) | complaints | [safety:61](../../backend/src/routes/safety.routes.js#L61) |
| GET | `/lost-items` | قائمة المفقودات | JWT | ر | [safety.listMyLostItems:451](../../backend/src/services/safety.service.js#L451) | lost_items | [safety:69](../../backend/src/routes/safety.routes.js#L69) |
| POST | `/lost-items` | إبلاغ عن مفقود | JWT | ر | [safety.reportLostItem:413](../../backend/src/services/safety.service.js#L413) | lost_items rides | [safety:71](../../backend/src/routes/safety.routes.js#L71) |
| GET | `/lost-items/my` | مفقوداتي | JWT | غ | [safety.listMyLostItems:451](../../backend/src/services/safety.service.js#L451) | lost_items | [safety:78](../../backend/src/routes/safety.routes.js#L78) |
| POST | `/sos` | استغاثة | JWT | ر | [safety.triggerSosAlert:601](../../backend/src/services/safety.service.js#L601) | sos_alerts rides | [safety:86](../../backend/src/routes/safety.routes.js#L86) |
| GET | `/sos/my` | بلاغاتي | JWT | غ | [safety.listMySosAlerts:631](../../backend/src/services/safety.service.js#L631) | sos_alerts | [safety:93](../../backend/src/routes/safety.routes.js#L93) |
| GET | `/emergency-contacts` | دليل الطوارئ | JWT | ر | [safety.listEmergencyContacts:768](../../backend/src/services/safety.service.js#L768) | emergency_contacts | [safety:96](../../backend/src/routes/safety.routes.js#L96) |
| POST | `/emergency-contacts` | إضافة جهة | JWT | غ | [safety.addEmergencyContact:782](../../backend/src/services/safety.service.js#L782) | emergency_contacts | [safety:98](../../backend/src/routes/safety.routes.js#L98) |
| PATCH | `/emergency-contacts/:id` | تعديل جهة | JWT | غ | [safety.updateEmergencyContact:803](../../backend/src/services/safety.service.js#L803) | emergency_contacts | [safety:105](../../backend/src/routes/safety.routes.js#L105) |
| DELETE | `/emergency-contacts/:id` | حذف جهة | JWT | غ | [safety.deleteEmergencyContact:831](../../backend/src/services/safety.service.js#L831) | emergency_contacts | [safety:112](../../backend/src/routes/safety.routes.js#L112) |
| GET | `/admin/complaints` | قائمة الشكاوى | complaints.manage | م | [safety.listAllComplaints:298](../../backend/src/services/safety.service.js#L298) | complaints | [safety:124](../../backend/src/routes/safety.routes.js#L124) |
| PATCH | `/admin/complaints/:id` | قرار الشكوى | complaints.manage | م | [safety.resolveComplaint:346](../../backend/src/services/safety.service.js#L346) | complaints | [safety:131](../../backend/src/routes/safety.routes.js#L131) |
| GET | `/admin/lost-items` | سجل المفقودات | lost_items.manage | م | [safety.listAllLostItems:491](../../backend/src/services/safety.service.js#L491) | lost_items | [safety:138](../../backend/src/routes/safety.routes.js#L138) |
| PATCH | `/admin/lost-items/:id` | حالة المفقود | lost_items.manage | م | [safety.updateLostItemStatus:537](../../backend/src/services/safety.service.js#L537) | lost_items | [safety:145](../../backend/src/routes/safety.routes.js#L145) |
| GET | `/admin/sos` | الاستغاثات | sos.manage | م | [safety.listAllSosAlerts:643](../../backend/src/services/safety.service.js#L643) | sos_alerts | [safety:152](../../backend/src/routes/safety.routes.js#L152) |
| PATCH | `/admin/sos/:id` | قرار الاستغاثة | sos.manage | م | [safety.updateSosAlertStatus:691](../../backend/src/services/safety.service.js#L691) | sos_alerts | [safety:159](../../backend/src/routes/safety.routes.js#L159) |
| GET | `/loyalty/rewards` | المكافآت | JWT | غ | [system.listActiveLoyaltyRewards:96](../../backend/src/services/system.service.js#L96) | loyalty_rewards | [system:27](../../backend/src/routes/system.routes.js#L27) |
| GET | `/loyalty/my` | رصيد وحركات | passenger | غ | [system.getMyLoyaltySummaryAndHistory:120](../../backend/src/services/system.service.js#L120) | passengers loyalty_transactions | [system:29](../../backend/src/routes/system.routes.js#L29) |
| POST | `/loyalty/redeem/:rewardId` | استبدال | passenger.loyalty.redeem | غ | [system.redeemLoyaltyReward:182](../../backend/src/services/system.service.js#L182) | loyalty_rewards passengers loyalty_transactions | [system:37](../../backend/src/routes/system.routes.js#L37) |
| GET | `/notifications/my` | إشعاراتي | JWT | غ | [system.listMyNotifications:423](../../backend/src/services/system.service.js#L423) | notifications | [system:45](../../backend/src/routes/system.routes.js#L45) |
| PATCH | `/notifications/read-all` | قراءة الكل | JWT | ه | [system.markAllMyNotificationsAsRead:486](../../backend/src/services/system.service.js#L486) | notifications | [system:52](../../backend/src/routes/system.routes.js#L52) |
| PATCH | `/notifications/:id/read` | قراءة إشعار | JWT | ه | [system.markNotificationAsRead:468](../../backend/src/services/system.service.js#L468) | notifications | [system:54](../../backend/src/routes/system.routes.js#L54) |
| GET | `/settings` | إعدادات عامة | JWT | غ | [system.listPublicSettings:688](../../backend/src/services/system.service.js#L688) | system_settings | [system:61](../../backend/src/routes/system.routes.js#L61) |
| GET | `/admin/loyalty-rewards` | إدارة المكافآت | loyalty.manage | م | [system.listAllLoyaltyRewardsAdmin:238](../../backend/src/services/system.service.js#L238) | loyalty_rewards | [system:68](../../backend/src/routes/system.routes.js#L68) |
| POST | `/admin/loyalty-rewards` | إنشاء مكافأة | loyalty.manage | م | [system.createLoyaltyReward:262](../../backend/src/services/system.service.js#L262) | loyalty_rewards | [system:74](../../backend/src/routes/system.routes.js#L74) |
| PATCH | `/admin/loyalty-rewards/:id` | تعديل مكافأة | loyalty.manage | م | [system.updateLoyaltyReward:305](../../backend/src/services/system.service.js#L305) | loyalty_rewards | [system:81](../../backend/src/routes/system.routes.js#L81) |
| GET | `/admin/loyalty-transactions` | حركات الولاء | loyalty.manage | م | [system.listAllLoyaltyTransactionsAdmin:375](../../backend/src/services/system.service.js#L375) | loyalty_transactions | [system:88](../../backend/src/routes/system.routes.js#L88) |
| POST | `/admin/notifications` | إرسال تنبيه | notifications.send | م | [system.sendAdminNotification:499](../../backend/src/services/system.service.js#L499) | notifications users | [system:95](../../backend/src/routes/system.routes.js#L95) |
| GET | `/admin/dashboard/kpis` | مؤشرات | reports.view | م | [system.getAdminDashboardKpisAndAnalytics:587](../../backend/src/services/system.service.js#L587) | vw_admin_dashboard_kpis rides | [system:102](../../backend/src/routes/system.routes.js#L102) |
| GET | `/admin/settings` | إعدادات النظام | settings.manage | م | [system.listAllSystemSettingsAdmin:699](../../backend/src/services/system.service.js#L699) | system_settings | [system:108](../../backend/src/routes/system.routes.js#L108) |
| PATCH | `/admin/settings/:key` | تعديل إعداد | settings.manage | م | [system.updateSystemSetting:704](../../backend/src/services/system.service.js#L704) | system_settings | [system:114](../../backend/src/routes/system.routes.js#L114) |
| GET | `/users/profile` | ملفي | JWT | غ | [user.getUserById:222](../../backend/src/services/user.service.js#L222) | users | [user:19](../../backend/src/routes/user.routes.js#L19) |
| PATCH | `/users/profile` | تعديل ملف | JWT | ه | [user.updateMyProfile:13](../../backend/src/services/user.service.js#L13) | users passengers | [user:20](../../backend/src/routes/user.routes.js#L20) |
| GET | `/admin/users` | قائمة الحسابات | users.view | م | [user.listUsers:112](../../backend/src/services/user.service.js#L112) | users | [user:30](../../backend/src/routes/user.routes.js#L30) |
| GET | `/admin/users/:id` | بيانات حساب | users.view | م | [user.getUserById:222](../../backend/src/services/user.service.js#L222) | users user_roles | [user:37](../../backend/src/routes/user.routes.js#L37) |
| POST | `/admin/users` | إنشاء حساب إداري | users.create | م | [user.createAdminUser:229](../../backend/src/services/user.service.js#L229) | users user_roles | [user:45](../../backend/src/routes/user.routes.js#L45) |
| PATCH | `/admin/users/:id/status` | حالة حساب | users.suspend | م | [user.updateUserStatus:323](../../backend/src/services/user.service.js#L323) | users | [user:53](../../backend/src/routes/user.routes.js#L53) |
| GET | `/admin/roles` | الأدوار والصلاحيات | roles.manage | م | [user.listRolesAndPermissions:380](../../backend/src/services/user.service.js#L380) | roles permissions role_permissions | [user:61](../../backend/src/routes/user.routes.js#L61) |
| PUT | `/admin/users/:id/roles` | تحديث الأدوار | roles.manage | م | [user.updateUserRoles:442](../../backend/src/services/user.service.js#L442) | user_roles roles | [user:68](../../backend/src/routes/user.routes.js#L68) |
| GET | `/admin/audit-logs` | سجل التدقيق | audit_logs.view | م | [audit.listAuditLogs:115](../../backend/src/services/audit.service.js#L115) | admin_audit_logs | [user:76](../../backend/src/routes/user.routes.js#L76) |
