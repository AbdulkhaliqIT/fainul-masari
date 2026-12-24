# تقنيات قاعدة بيانات مساري وسلامة المعاملات

[الفهرس](README.md) · 24 ديسمبر 2026 · المخطط `public` في قاعدة التطوير المحلية

## 1. ما ثبت بالقراءة

الخادم PostgreSQL **18.3**. بدأ الاتصال من إعداد التطوير المحلي فقط، بفحص نوع البيئة والمضيف، ثم استُخدم `BEGIN READ ONLY` مع ضبط الجلسة للقراءة وظهر `transaction_read_only = on`. اقتصرت الاستعلامات على كتالوجات النظام وخصائص الأعمدة وتعريفات الدوال والقيود، ثم نُفّذ ROLLBACK. لم تُقرأ صفوف مستخدمين أو قيم تشغيل أو محتويات مرفقات. الإثبات A لبنية هذه القاعدة وقت الفحص. لا يحدد ذلك إصدار أي خادم آخر.

| المقياس | أساس schema.sql | المتوقع بعد الترحيلات | المشاهد | طريقة العد |
|---|---|---|---|---|
| الجداول | 26 | 30 | 30 | BASE TABLE في information_schema.tables فقط |
| العروض | 2 | 2 | 2 | VIEW في المخطط العام |
| مفاتيح أساسية | 26 | 30 | 30 | pg_constraint من النوع p ولو كان المفتاح مركبًا |
| مفاتيح خارجية وعلاقات مصرح بها | 45 | 56 | 56 | النوع f لكل قيد، بما في ذلك علاقة مركبة واحدة بكامل أعمدتها |
| فهارس مسمّاة صراحة | 29 | 32 | 32 | CREATE INDEX وCREATE UNIQUE INDEX، عدا ما يدعم PK وUNIQUE |
| جميع الفهارس | لا يُستنتج من عدد CREATE INDEX وحده | 32 + 30 + 13 | 75 | pg_indexes وpg_index وربط conindid بنوعي p وu |
| أنواع ENUM | 16 | 16 | 16 | pg_type.typtype = e |
| دوال التطبيق | 15 | 16 | 16 | استبدال الأجرة يترك اسمًا واحدًا وإضافة حارس للتسعير |
| محفزات المستخدم | 26 | 27 | 27 | pg_trigger مع استبعاد tgisinternal، منها 11 للتوقيت |
| ترحيلات | خارج الملف | 4 ملفات | آثارها موجودة | لم يُستنتج سجل تنفيذ أو ترتيب زمني من وجود الأثر |

في `pg_constraint` لعلاقات public ظهرت **380** خانة قيد، منها 209 من نوع NOT NULL و68 فحص CHECK و56 مرجعًا و30 مفتاحًا أساسيًا و13 UNIQUE و4 قيود محفز مؤجل. عند استبعاد NOT NULL تبقى 171، وعند عد الأنواع الأربعة المعتادة فقط تبقى 167. القيود المؤجلة الأربعة لها محفزات ضمن الـ27، فلا تجمع الرقمين. يعرض `pg_proc` عدد 53 مدخل دالة منها 37 تابعة لامتداد pgcrypto وفق pg_depend، والباقي 16 للتطبيق. الامتدادان المثبتان هما plpgsql وpgcrypto. **لا يظهر PostGIS** في pg_extension. وجود pgcrypto لا يثبت تشفير محتوى الأعمدة.

## 2. إعادة بناء الفروق من الملفات

| المصدر | الأثر القابل للمطابقة |
|---|---|
| [schema.sql:80](../../database/schema.sql#L80) | المخطط المرجعي مع بيانات تأسيس داخل الملف، وعرضَي الصلاحيات والمؤشرات. لا مجلد seeds منفصل. |
| [20261122_admin_operations.sql:3](../../database/migrations/20261122_admin_operations.sql#L3) | ثلاثة جداول للخطوط والمخالفات والعقوبات، وتسعة مراجع خارجية. |
| [20261125_pricing_integrity.sql:4](../../database/migrations/20261125_pricing_integrity.sql#L4) | إضافة مشروطة لمعامل الذروة الموجود في الأساس الحالي، واستبدال حساب الأجرة وإضافة دالة ومحفز حماية. |
| [20261202_driver_document_attachments.sql:3](../../database/migrations/20261202_driver_document_attachments.sql#L3) | جدول ثنائي جديد مرتبط بالوثيقة بمفتاح واحد أساسي وخارجي. |
| [20261213_emergency_contact_ownership.sql:4](../../database/migrations/20261213_emergency_contact_ownership.sql#L4) | مرجع مالك وأعلام العلاقة والأولوية والعمومية. إزالة قيد تفرّد عام وإضافة ثلاثة فهارس جزئية. |
| [setup_postgres.ps1:35](../../scripts/setup_postgres.ps1#L35) | يشير إلى masari_postgres_schema_and_seed.sql. النسخة الموازية ذات 26 جدولًا لا تكفي منفردة لتمثيل المخطط المقروء. راجع أيضًا الاستدعاء في السطر 67. |
| [masari_db_schema_and_seed.sql:1](../../database/masari_db_schema_and_seed.sql#L1) | مسار MySQL تاريخي مع 01_server_user_and_grants و02_verification_queries و03_optional_spatial_indexes وconfig/my.ini.masari. لا يشكّل طبقة اتصال الخادم الحالي. |
| [queries.sql:1](../../database/queries.sql#L1) و[masari_postgres_queries.sql:1](../../database/masari_postgres_queries.sql#L1) | ملفات استعلام منفصلة عن الخدمات. لا دليل على تحميلها كطبقة ORM أو ترحيلات. |

تفسر المعادلتان 26 + 3 + 1 و45 + 9 + 1 + 1 الفرق في الجداول والعلاقات. يعرّف [schema.sql:581](../../database/schema.sql#L581) المحفزات الزمنية بحلقة تنشئ أحد عشر اسمًا. احتساب ظهور عبارة CREATE TRIGGER حرفيًا يخطئ هنا. يتفق هذا التسلسل مع [تجربة 18 ديسمبر:38](../../documentation/MASARI_PHASE2_POST_MERGE_INTEGRATION_AR.md#L38) على PostgreSQL معزولة. لا يثبت التطابق العددي تطابق كل تعبير في كل بيئة.

## 3. قاموس الجداول والعلاقات

كل سطر يبيّن المفتاح الأساسي والمراجع **الصادرة** كاملة كما عُرّفت في pg_constraint. رابط الاسم يقود إلى DDL، والرابط الأخير إلى مثال وصول من الخادم حيث وجد. الأرقام تشير إلى أسطر نسخة العمل.

| الجدول | المجال | الوظيفة | PK | FK من العمود إلى المرجع | المستهلك ومثال الوصول |
|---|---|---|---|---|---|
| [admin_audit_logs:515](../../database/schema.sql#L515) | الإدارة | أثر إجراءات المدير وتغييرات القيم | `(log_id)` | `admin_id → users(user_id)` | الإدارة والتدقيق · [audit.service.js:62](../../backend/src/services/audit.service.js#L62) |
| [bus_routes:3](../../database/migrations/20261122_admin_operations.sql#L3) | التشغيل | رمز الخط ومحطاته وحالة تفعيله | `(route_id)` | `updated_by → users(user_id)` | لوحة العمليات · [adminOperations.routes.js:38](../../backend/src/routes/adminOperations.routes.js#L38) |
| [complaints:400](../../database/schema.sql#L400) | السلامة | شكوى صاحب الحساب ورد المعالج | `(complaint_id)` | `ride_id → rides(ride_id)`، `user_id → users(user_id)`، `handled_by → users(user_id)` | التطبيقان ولوحة السلامة · [adminOperations.routes.js:94](../../backend/src/routes/adminOperations.routes.js#L94) |
| [driver_document_attachments:3](../../database/migrations/20261202_driver_document_attachments.sql#L3) | الأسطول | محتوى الوثيقة الثنائي ونوعها | `(document_id)` | `document_id → driver_documents(document_id)` | رفع السائق وقراءة المدير · [driver.service.js:588](../../backend/src/services/driver.service.js#L588) |
| [driver_documents:208](../../database/schema.sql#L208) | الأسطول | نسخ وثائق السائق والمركبة ومراجعتها | `(document_id)` | `driver_id → drivers(user_id)`، `verified_by → users(user_id)`، `vehicle_id, driver_id → vehicles(vehicle_id, driver_id)` | السائق والإدارة · [driver.service.js:58](../../backend/src/services/driver.service.js#L58) |
| [driver_penalties:27](../../database/migrations/20261122_admin_operations.sql#L27) | الرقابة | قرار عقوبة لمخالفة | `(penalty_id)` | `violation_id → driver_violations(violation_id)`، `driver_id → drivers(user_id)`، `issued_by → users(user_id)` | لوحة العمليات · [adminOperations.routes.js:79](../../backend/src/routes/adminOperations.routes.js#L79) |
| [driver_realtime_locations:372](../../database/schema.sql#L372) | الموقع | أحدث رصد لكل سائق | `(driver_id)` | `driver_id → drivers(user_id)` | التطبيقان واللوحة · [driver.service.js:121](../../backend/src/services/driver.service.js#L121) |
| [driver_violations:13](../../database/migrations/20261122_admin_operations.sql#L13) | الرقابة | المخالفة ومرجعها ومراجعها | `(violation_id)` | `driver_id → drivers(user_id)`، `ride_id → rides(ride_id)`، `complaint_id → complaints(complaint_id)`، `recorded_by → users(user_id)`، `reviewed_by → users(user_id)` | لوحة العمليات · [adminOperations.routes.js:77](../../backend/src/routes/adminOperations.routes.js#L77) |
| [drivers:152](../../database/schema.sql#L152) | الأسطول | رخصة واعتماد وتوفر وتقييم السائق | `(user_id)` | `user_id → users(user_id)`، `approved_by → users(user_id)` | الحساب والرحلة والإدارة · [adminOperations.routes.js:89](../../backend/src/routes/adminOperations.routes.js#L89) |
| [emergency_contacts:448](../../database/schema.sql#L448) | السلامة | دليل عام وجهات خاصة بالمالك | `(contact_id)` | `owner_user_id → users(user_id)` | الراكب وواجهات السلامة · [safety.service.js:770](../../backend/src/services/safety.service.js#L770) |
| [locations:257](../../database/schema.sql#L257) | الموقع | معالم مسماة بإحداثيات | `(location_id)` | لا مفتاح صادر | البحث والتسعير والإدارة · [geo.routes.js:256](../../backend/src/routes/geo.routes.js#L256) |
| [lost_items:418](../../database/schema.sql#L418) | السلامة | بلاغ المفقود وتتبّع حالته | `(lost_item_id)` | `ride_id → rides(ride_id)`، `reported_by → users(user_id)`، `handled_by → users(user_id)` | الراكب والإدارة · [safety.service.js:441](../../backend/src/services/safety.service.js#L441) |
| [loyalty_rewards:463](../../database/schema.sql#L463) | الولاء | مكافآت وتكلفتها بالنقاط | `(reward_id)` | لا مفتاح صادر | الراكب والإدارة · [driverExtras.service.js:420](../../backend/src/services/driverExtras.service.js#L420) |
| [loyalty_transactions:475](../../database/schema.sql#L475) | الولاء | حركة النقاط والرصيد الناتج | `(transaction_id)` | `passenger_id → passengers(user_id)`، `ride_id → rides(ride_id)`، `reward_id → loyalty_rewards(reward_id)`، `created_by → users(user_id)` | الرحلات والراكب والإدارة · [driverExtras.service.js:410](../../backend/src/services/driverExtras.service.js#L410) |
| [notifications:500](../../database/schema.sql#L500) | الاتصال | رسالة وحالة قراءة وبيانات إضافية | `(notification_id)` | `user_id → users(user_id)`، `ride_id → rides(ride_id)` | التطبيقان والإدارة · [driver.service.js:20](../../backend/src/services/driver.service.js#L20) |
| [passengers:141](../../database/schema.sql#L141) | الهوية | بيانات الراكب ورصيده وإجمالياته | `(user_id)` | `user_id → users(user_id)` | الراكب والرحلات والإدارة · [auth.service.js:107](../../backend/src/services/auth.service.js#L107) |
| [permissions:111](../../database/schema.sql#L111) | الهوية | قاموس صلاحيات | `(permission_id)` | لا مفتاح صادر | الخادم وإدارة الأدوار · [user.service.js:398](../../backend/src/services/user.service.js#L398) |
| [pricing_rules:235](../../database/schema.sql#L235) | التسعير | معاملات الأجرة حسب الفئة | `(pricing_id)` | `category_id → vehicle_categories(category_id)`، `created_by → users(user_id)` | التقدير والرحلات والإدارة · [pricing.service.js:108](../../backend/src/services/pricing.service.js#L108) |
| [ratings:386](../../database/schema.sql#L386) | الجودة | تقييم من طرف لآخر | `(rating_id)` | `ride_id → rides(ride_id)`، `rater_id → users(user_id)`، `rated_user_id → users(user_id)` | الرحلات والتقارير · [report.routes.js:80](../../backend/src/routes/report.routes.js#L80) |
| [ride_requests:275](../../database/schema.sql#L275) | الرحلة | النقطتان والفئة والتقدير ومهلة الطلب | `(request_id)` | `passenger_id → passengers(user_id)`، `category_id → vehicle_categories(category_id)`، `pickup_location_id → locations(location_id)`، `dropoff_location_id → locations(location_id)`، `pricing_id, category_id → pricing_rules(pricing_id, category_id)` | التطبيقان واللوحة · [driver.service.js:829](../../backend/src/services/driver.service.js#L829) |
| [ride_tracking:361](../../database/schema.sql#L361) | الموقع | عينات زمنية للرحلة | `(tracking_id)` | `ride_id → rides(ride_id)` | التتبع وتفاصيل الرحلة · [driver.service.js:843](../../backend/src/services/driver.service.js#L843) |
| [rides:306](../../database/schema.sql#L306) | الرحلة | القبول والأطراف والحالة والأجرة النهائية | `(ride_id)` | `driver_id → drivers(user_id)`، `request_id, passenger_id → ride_requests(request_id, passenger_id)`، `vehicle_id, driver_id → vehicles(vehicle_id, driver_id)` | الجميع والتقارير · [adminOperations.routes.js:91](../../backend/src/routes/adminOperations.routes.js#L91) |
| [role_permissions:124](../../database/schema.sql#L124) | الهوية | ربط الدور بالصلاحية | `(role_id, permission_id)` | `role_id → roles(role_id)`، `permission_id → permissions(permission_id)` | تفويض الخادم وإدارة الأدوار · [user.service.js:397](../../backend/src/services/user.service.js#L397) |
| [roles:100](../../database/schema.sql#L100) | الهوية | تعريف الأدوار | `(role_id)` | لا مفتاح صادر | التسجيل وإدارة الحسابات · [auth.middleware.js:52](../../backend/src/middlewares/auth.middleware.js#L52) |
| [sos_alerts:433](../../database/schema.sql#L433) | السلامة | الاستغاثة ومكانها والاستجابة | `(sos_id)` | `ride_id → rides(ride_id)`، `triggered_by → users(user_id)`، `handled_by → users(user_id)` | الراكب ولوحة الطوارئ · [safety.service.js:619](../../backend/src/services/safety.service.js#L619) |
| [system_settings:529](../../database/schema.sql#L529) | الإدارة | قيم ضبط التشغيل والتسعير المساند والولاء | `(setting_key)` | `updated_by → users(user_id)` | الخدمات والإدارة · [driverExtras.service.js:16](../../backend/src/services/driverExtras.service.js#L16) |
| [user_roles:132](../../database/schema.sql#L132) | الهوية | إسناد دور إلى حساب | `(user_id, role_id)` | `user_id → users(user_id)`، `role_id → roles(role_id)`، `assigned_by → users(user_id)` | المصادقة وإدارة الحسابات · [auth.middleware.js:51](../../backend/src/middlewares/auth.middleware.js#L51) |
| [users:80](../../database/schema.sql#L80) | الهوية | الحساب والتجزئة وحالة الدخول | `(user_id)` | لا مفتاح صادر | كل الواجهات عبر الخادم · [auth.middleware.js:62](../../backend/src/middlewares/auth.middleware.js#L62) |
| [vehicle_categories:178](../../database/schema.sql#L178) | الأسطول | فئة المركبة والسعة | `(category_id)` | لا مفتاح صادر | التطبيقان والتسعير والإدارة · [driver.service.js:150](../../backend/src/services/driver.service.js#L150) |
| [vehicles:189](../../database/schema.sql#L189) | الأسطول | مركبة السائق وفئتها وحالتها | `(vehicle_id)` | `driver_id → drivers(user_id)`، `category_id → vehicle_categories(category_id)` | السائق والقبول والإدارة · [report.routes.js:54](../../backend/src/routes/report.routes.js#L54) |

العرض [vw_user_permissions:977](../../database/schema.sql#L977) يفرد صلاحيات العضوية، ويقرأه وسيط الدخول. العرض [vw_admin_dashboard_kpis:984](../../database/schema.sql#L984) يدعم الصحة والمؤشرات، وتضيف [system.service.js:603](../../backend/src/services/system.service.js#L603) تحليلات مجمعة. لا يُعامل أي منهما كجدول أساسي.

## 4. الدوال والمحـفزات المسجّلة

| التعريف | اللغة | الأثر | المحفز والجدول في القاعدة |
|---|---|---|---|
| [fn_set_updated_at:571](../../database/schema.sql#L571) | plpgsql | ختم وقت تعديل الصف | `trg_users_updated_at` ← users، `trg_passengers_updated_at` ← passengers، `trg_drivers_updated_at` ← drivers، `trg_vehicles_updated_at` ← vehicles، `trg_driver_documents_updated_at` ← driver_documents، `trg_ride_requests_updated_at` ← ride_requests، `trg_rides_updated_at` ← rides، `trg_complaints_updated_at` ← complaints، `trg_lost_items_updated_at` ← lost_items، `trg_sos_alerts_updated_at` ← sos_alerts، `trg_loyalty_rewards_updated_at` ← loyalty_rewards |
| [fn_user_has_permission:592](../../database/schema.sql#L592) | sql | اختبار صلاحية المستخدم | دالة عادية |
| [fn_user_has_role:606](../../database/schema.sql#L606) | sql | اختبار عضوية الدور | دالة عادية |
| [fn_calculate_fare:670](../../database/schema.sql#L670) | sql | إرجاع الأجرة بمعامل الذروة | دالة عادية |
| [trg_fn_preserve_booked_pricing:15](../../database/migrations/20261125_pricing_integrity.sql#L15) | plpgsql | حماية معاملات قاعدة مستخدمة في طلب | `trg_preserve_booked_pricing` ← pricing_rules |
| [trg_fn_check_user_profile:644](../../database/schema.sql#L644) | plpgsql | استدعاء التحقق المؤجل من الملف | `trg_users_profile_check` ← users، `trg_user_roles_profile_check` ← user_roles، `trg_passengers_profile_check` ← passengers، `trg_drivers_profile_check` ← drivers |
| [trg_fn_rides_after_status_change:798](../../database/schema.sql#L798) | plpgsql | رصيد الولاء والعدادات والتوفر | `trg_rides_after_status_change` ← rides |
| [trg_fn_block_update:872](../../database/schema.sql#L872) | plpgsql | منع UPDATE على التقييم أو سجل التدقيق | `trg_ratings_block_update` ← ratings، `trg_audit_block_update` ← admin_audit_logs |
| [fn_check_user_profile:619](../../database/schema.sql#L619) | plpgsql | اتساق الأدوار وملفات المستخدم | دالة عادية |
| [trg_fn_rides_before_insert:681](../../database/schema.sql#L681) | plpgsql | شروط القبول والقفل وإسناد الراكب | `trg_rides_before_insert` ← rides |
| [trg_fn_rides_after_insert:729](../../database/schema.sql#L729) | plpgsql | تحديث الطلب والسائق بعد القبول | `trg_rides_after_insert` ← rides |
| [trg_fn_rides_before_update:745](../../database/schema.sql#L745) | plpgsql | حراسة الانتقال وتسجيل الوقت والتكلفة | `trg_rides_before_update` ← rides |
| [trg_fn_ratings_before_insert:846](../../database/schema.sql#L846) | plpgsql | شرعية التقييم وطرفا الرحلة | `trg_ratings_before_insert` ← ratings |
| [trg_fn_refresh_driver_rating:884](../../database/schema.sql#L884) | plpgsql | تحديث متوسط تقييم السائق | `trg_ratings_refresh_driver` ← ratings |
| [trg_fn_require_ride_party:911](../../database/schema.sql#L911) | plpgsql | تحقق الطرف عند ربط البلاغ بالرحلة | `trg_complaints_party` ← complaints، `trg_lost_items_party` ← lost_items، `trg_sos_party` ← sos_alerts |
| [fn_redeem_reward:941](../../database/schema.sql#L941) | plpgsql | قفل الرصيد والتحقق والخصم وتدوين الحركة | دالة عادية |

أنواع التعداد المسجلة هي `account_status_enum`، `driver_approval_enum`، `driver_availability_enum`، `vehicle_status_enum`، `document_type_enum`، `document_status_enum`، `ride_request_status_enum`، `ride_status_enum`، `ride_party_enum`، `cancellation_party_enum`، `complaint_status_enum`، `lost_item_status_enum`، `sos_status_enum`، `loyalty_transaction_enum`، `notification_type_enum`، `permission_scope_enum`. تُستخدم لحصر القيم المقبولة، ويضاف إليها CHECK لمجالات الحقول مثل حدود الإحداثيات وشروط نهاية الرحلة. حارس التحديث لا يثبت حماية مطلقة من كل عمليات الإدارة أو وجود نسخة احتياطية.

## 5. الفهارس وخطط الوصول

| الجدول | الفهارس المستقلة | وظيفة البنية |
|---|---|---|
| admin_audit_logs | `idx_audit_admin_time`، `idx_audit_target` | دعم البحث أو الترتيب حسب مفاتيح الفهرس |
| complaints | `idx_complaints_open` (جزئي)، `idx_complaints_ride` | دعم البحث أو الترتيب حسب مفاتيح الفهرس |
| driver_documents | `idx_documents_driver`، `idx_documents_pending` (جزئي) | دعم البحث أو الترتيب حسب مفاتيح الفهرس |
| drivers | `idx_drivers_online` (جزئي)، `idx_drivers_pending_approval` (جزئي) | دعم البحث أو الترتيب حسب مفاتيح الفهرس |
| emergency_contacts | `ux_emergency_public_name` (جزئي)، `ux_emergency_personal_name` (جزئي)، `ux_emergency_primary_per_owner` (جزئي) | تفرّد مشروط أو تعبيري حيث يحدد التعريف، ودعم الاسترجاع |
| lost_items | `idx_lost_items_ride` | دعم البحث أو الترتيب حسب مفاتيح الفهرس |
| loyalty_transactions | `ux_loyalty_one_earn_per_ride` (جزئي)، `idx_loyalty_passenger_time` | تفرّد مشروط أو تعبيري حيث يحدد التعريف، ودعم الاسترجاع |
| notifications | `idx_notifications_user_unread` (جزئي) | دعم البحث أو الترتيب حسب مفاتيح الفهرس |
| pricing_rules | `ux_pricing_one_active_per_category` (جزئي) | تفرّد مشروط أو تعبيري حيث يحدد التعريف، ودعم الاسترجاع |
| ratings | `idx_ratings_rated_user` | دعم البحث أو الترتيب حسب مفاتيح الفهرس |
| ride_requests | `ux_requests_one_pending_per_passenger` (جزئي)، `idx_requests_passenger_time`، `idx_requests_pending` (جزئي) | تفرّد مشروط أو تعبيري حيث يحدد التعريف، ودعم الاسترجاع |
| ride_tracking | `idx_tracking_ride_time` | دعم البحث أو الترتيب حسب مفاتيح الفهرس |
| rides | `ux_rides_one_active_per_driver` (جزئي)، `ux_rides_one_active_per_passenger` (جزئي)، `idx_rides_passenger_time`، `idx_rides_driver_time`، `idx_rides_status` | تفرّد مشروط أو تعبيري حيث يحدد التعريف، ودعم الاسترجاع |
| role_permissions | `idx_role_permissions_perm` | دعم البحث أو الترتيب حسب مفاتيح الفهرس |
| sos_alerts | `idx_sos_active` (جزئي)، `idx_sos_ride` | دعم البحث أو الترتيب حسب مفاتيح الفهرس |
| user_roles | `idx_user_roles_role` | دعم البحث أو الترتيب حسب مفاتيح الفهرس |
| users | `ux_users_email_lower` | تفرّد مشروط أو تعبيري حيث يحدد التعريف، ودعم الاسترجاع |
| vehicles | `idx_vehicles_driver` | دعم البحث أو الترتيب حسب مفاتيح الفهرس |

هذه قراءة للتعريفات. لم تُقَس أزمنة الاستعلام أو تكاليف خطة التنفيذ.

## 6. ما يحدث داخل المعاملة

1. يستعير [withTransaction:61](../../backend/src/config/db.js#L61) عميلًا واحدًا من Pool، ثم ينفّذ BEGIN والاستدعاء وCOMMIT، ويتراجع عند الخطأ ويحرر العميل. لا يظهر تغيير صريح لمستوى العزل في هذا الغلاف. تغطي سلامة العمل قيود ومفاتيح وأقفال صفوف، ولا يصح تسميته تشغيلًا عامًا عند Serializable.
2. في [createRideRequest:202](../../backend/src/services/ride.service.js#L202) يقفل الخادم ملف الراكب، ينهي المعلّق منتهي الصلاحية، ويرفض طلبًا معلّقًا ثانيًا أو رحلة جارية. يسانده فهرس جزئي في [schema.sql:357](../../database/schema.sql#L357). عند القبول يقفل [ride.service.js:709](../../backend/src/services/ride.service.js#L709) الطلب ويتحقق المحفز من صلاحيته والسائق والمركبة ويقفل السائق. تفرّد request_id في [schema.sql:308](../../database/schema.sql#L308) والفهرسان 351 و354 يحصران الإسناد النشط.
3. تعرض [schema.sql:329](../../database/schema.sql#L329) تطابق الطلب مع راكبه والمركبة مع سائقها. يغيّر محفز الإدراج حالة الطلب وتوفر السائق. تمنع دالة ما قبل التعديل تبديل أطراف الرحلة وتفرض الانتقالات. يحسب الاكتمال الأجرة ثم النقاط داخل المعاملة، وتمنع [schema.sql:496](../../database/schema.sql#L496) تكرار الاكتساب لنفس الرحلة.
4. تسجّل [audit.service.js:1](../../backend/src/services/audit.service.js#L1) إجراءات إدارية مع هوية الفاعل والهدف والتغير. تُعامل مراجعة الوثائق بمعاملة تقفل السائق والوثيقة وتردّ النسخة المتجاوزة بحالة 409 في [driver.service.js:1265](../../backend/src/services/driver.service.js#L1265). تخزين ملف في BYTEA منفصل عن مسار أو رابط في بيانات الوثيقة. لا يثبت وجود كل ملف خارجي أو آلية تشفيره.
5. يُحفظ آخر موقع مستقلًا عن سلسلة العينات، وتستخدم أعمدة الإحداثيات NUMERIC(10,7) وفق [schema.sql:261](../../database/schema.sql#L261) و282 و364 و374 وكتالوج الأعمدة. شرط UPSERT يقبل الأحدث. الإبقاء على تاريخ رحلة يختلف عن إظهار آخر رصد إداري.

## 7. الأجرة والولاء والحدود المحاسبية

تطبّق [fn_calculate_fare:670](../../database/schema.sql#L670) الأكبر بين الحد الأدنى ومجموع الأساس وتكلفتَي المسافة والزمن، ثم تضرب بمعامل الذروة وتحوّل إلى NUMERIC(10,2). عند الانتهاء تستخدم الدالة المسبقة مدة فعلية إن وُجدت وإلا سقف الفارق بالدقائق. إن لم تصل مسافة فعلية يستخدم الخادم المسافة المقدّرة. راجع [المعادلات والأمثلة](MASARI_MAPS_GPS_REALTIME_AR.md).

في [schema.sql:813](../../database/schema.sql#L813) النقاط تساوي الجزء الصحيح الأدنى من الأجرة النهائية مقسومة على 100 ومضروبة بالمعدل. عند معدل واحد وأجرة 1114 تكون 11 نقطة. يجري الاستبدال في [schema.sql:941](../../database/schema.sql#L941) بقفل ملف الراكب والتحقق من المكافأة والرصيد ثم تحديثه وتسجيل الحركة. لا يُستنتج معدل حي من بيانات التأسيس.

قيد [schema.sql:321](../../database/schema.sql#L321) يحصر الدفع في cash. تعرض [driverExtras.service.js:430](../../backend/src/services/driverExtras.service.js#L430) رصيدًا مشتقًا من النقاط مضروبة في عشرة، وتحفظ [driverExtras.service.js:182](../../backend/src/services/driverExtras.service.js#L182) الفكة داخل Map في عملية الخادم. لا توجد في الثلاثين جداول تسوية مدفوعات أو محافظ مستقلة. تُفصل هذه الدلالات عن الولاء الدائم في البحث.
