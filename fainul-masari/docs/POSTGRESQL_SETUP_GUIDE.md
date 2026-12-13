# دليل قاعدة بيانات «مساري» المركزية — PostgreSQL 18
### نظام النقل التشاركي الذكي (Masari Smart Ride-Sharing System) — محافظة إب

تم تصميم وبناء قاعدة البيانات المركزية لمشروع التخرج وفق أعلى المعايير الهندسية لأنظمة النقل التشاركي، مع تطبيق مبادئ التطبيع (Normalization 3NF) ونظام التحكم في الوصول المستند إلى الأدوار (**RBAC**).

---

## 1. البنية المعمارية للنظام (5 نطاقات رئيسية)

| النطاق الوظيفي | الجداول | الوظيفة الهندسية |
| :--- | :--- | :--- |
| **1. الهوية والصلاحيات (RBAC)** | `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `passengers`, `drivers` | إدارة الحسابات، تشفير Bcrypt، فصل صلاحيات المديرين، وضمان اتساق ملفات الركاب والسائقين. |
| **2. الأسطول والوثائق** | `vehicle_categories`, `vehicles`, `driver_documents` | تصنيف الخدمات (اقتصادي، مريح، عائلي)، تسجيل المركبات بقيد تطابق مع السائق، وإدارة الوثائق. |
| **3. العمليات والرحلات والتتبع** | `pricing_rules`, `locations`, `ride_requests`, `rides`, `ride_tracking`, `driver_realtime_locations` | التسعير المؤرخ، طلبات الركاب، آلة حالات الرحلة (State Machine)، مسار GPS، وموقع السائق اللحظي. |
| **4. الجودة والسلامة والرقابة** | `ratings`, `complaints`, `lost_items`, `sos_alerts`, `emergency_contacts`, `admin_audit_logs` | تقييمات ثنائية الاتجاه، شكاوى، مفقودات، استغاثة طوارئ، سجل عمليات إدارية، مع حماية تاريخية `RESTRICT`. |
| **5. الولاء والإشعارات والإعدادات**| `loyalty_rewards`, `loyalty_transactions`, `notifications`, `system_settings` | دليل المكافآت، احتساب واستهلاك النقاط آلياً، إشعارات التطبيق، ومعايير النظام التشغيلية. |

---

## 2. القيود الهندسية المتقدمة المنفذة

1. **تطابق المركبة مع السائق (Composite Foreign Key):**
   * القيد: `FOREIGN KEY (vehicle_id, driver_id) REFERENCES vehicles (vehicle_id, driver_id)`.
   * الهدف: يمنع إسناد مركبة لرحلة ما لم تكن مسجلة رسمياً للسائق المنفذ لنفس الرحلة.
2. **منع تعدد الرحلات النشطة (Partial Unique Indexes):**
   * الفهرس: `ux_rides_one_active_per_driver` على `(driver_id)` للحالات `accepted`, `arriving`, `in_progress`.
   * الفهرس: `ux_rides_one_active_per_passenger` على `(passenger_id)` لنفس الحالات.
   * الهدف: منع السائق أو الراكب من فتح أكثر من رحلة نشطة في الوقت ذاته.
3. **حماية أطراف التقييم (Rating Integrity Trigger):**
   * التحقق من اكتمال الرحلة قبل التقييم.
   * التأكد من أن المقيّم هو أحد طرفي الرحلة والطرف الآخر هو المتلقي تلقائياً.
   * منع تعديل التقييم بعد إرساله لضمان المصداقية.
4. **حفظ السجلات التاريخية من الحذف العرضي:**
   * فرض `ON DELETE RESTRICT` على الشكاوى والاستغاثات والمفقودات والتقييمات لضمان عدم ضياعها.
5. **اتساق الأدوار مع الملفات الشخصية (Constraint Trigger):**
   * التحقق عند `COMMIT` من امتلاك كل راكب سجلاً في `passengers` وكل سائق سجلاً في `drivers`.

---

## 3. المشغلات التلقائية (Triggers & Logic)

* **`trg_rides_before_insert` & `trg_rides_after_insert`:** قفل الطلب لمنع قبوله مرتين، وتحديث حالة السائق إلى `on_trip`.
* **`trg_rides_before_update`:** تطبيق آلة حالات الرحلة (`accepted` → `arriving` → `in_progress` → `completed` أو `cancelled`) وحساب الأجرة تلقائياً من التسعيرة.
* **`trg_rides_after_status_change`:** احتساب نقاط الولاء للراكب تلقائياً عند إنهاء الرحلة، وإعادة السائق إلى حالة `online`.
* **`trg_ratings_refresh_driver`:** تحديث متوسط تقييم السائق وعدد تقييماته تلقائياً عند إضافة أو حذف أي تقييم.
* **`fn_redeem_reward`:** دالة ذرية لاستبدال نقاط الولاء بخصومات مع قفل الرصيد لمنع التكرار المتزامن.

---

## 4. نتائج التحقق والاختبار الفعلي (Verification Output)

عند تشغيل `scripts\verify_postgres.ps1`، أظهر النظام النتائج التالية:

```text
==========================================================
   Masari Smart Ride-Sharing System - PostgreSQL Verify   
==========================================================

[1] Checking Tables Count (public schema):
    Total Tables Created: 26 (Expected: 21 base tables + lookup/junctions)

[2] Operational Dashboard KPIs (vw_admin_dashboard_kpis):
 total_passengers | approved_drivers | pending_drivers | online_drivers | active_rides | completed_rides | total_fares_yer | open_complaints | open_lost_items | active_sos 
------------------+------------------+-----------------+----------------+--------------+-----------------+-----------------+-----------------+-----------------+------------
                2 |                2 |               0 |              1 |            1 |               1 |         1720.00 |               0 |               1 |          1

[3] RBAC Permission Check (drivers.approve for admin@masari.ye):
 can_approve_drivers: t (صلاحية معتمدة بنجاح للمدير)

[4] Passenger Loyalty Balance Check (Sara):
 سارة إبراهيم القاضي | رصيد النقاط: 7 | إجمالي الرحلات: 1
 (اكتسبت 17 نقطة من رحلتها الأولى واستبدلت 10 نقاط بخصم 100 ريال)

[5] Active Rides and Driver/Vehicle Verification:
 Ride 1 (completed)   : سارة إبراهيم القاضي مع السائق محمد السريحي (مركبة إب-12-45890)
 Ride 2 (in_progress) : خالد منصور البرح مع السائق طارق الغرباني (مركبة إب-12-98432)

[OK] All verification checks completed successfully!
```

---

## 5. أوامر التشغيل السريعة

```powershell
# استيراد وإعادة بناء المخطط والبيانات التأسيسية
powershell -ExecutionPolicy Bypass -File scripts\setup_postgres.ps1

# فحص وتشغيل استعلامات التحقق ولوحة الـ KPIs
powershell -ExecutionPolicy Bypass -File scripts\verify_postgres.ps1
```
