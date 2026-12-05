
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const db = require('../src/config/db');

describe('Batch 5: Pricing Engine (fn_calculate_fare), Vehicle Categories & Ibb Locations Integration Tests', () => {
  let server;
  let baseUrl;

  let adminToken;
  let passengerToken;
  let driverToken;
  let reportsToken;

  const createdCategoryIds = [];
  const createdPricingIds = [];
  const createdLocationIds = [];

  const apiRequest = async (method, path, { token, body } = {}) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });

    const json = await res.json();
    return { status: res.status, body: json };
  };

  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;

    const loginUser = async (identifier) => {
      const res = await apiRequest('POST', '/api/v1/auth/login', {
        body: { identifier, password: 'Password@123' }
      });
      assert.equal(res.status, 200);
      return res.body.data.tokens.access_token;
    };

    adminToken = await loginUser('admin@masari.ye');
    passengerToken = await loginUser('sara@example.com');
    driverToken = await loginUser('driver1@masari.ye');
    reportsToken = await loginUser('reports@masari.ye');
  });

  after(async () => {
    try {
      await db.withTransaction(async (client) => {
        await client.query("SET LOCAL session_replication_role = 'replica'");

        if (createdPricingIds.length > 0) {
          await client.query(
            'DELETE FROM admin_audit_logs WHERE target_table = $1 AND target_id = ANY($2::bigint[])',
            ['pricing_rules', createdPricingIds]
          );
          await client.query(
            'DELETE FROM pricing_rules WHERE pricing_id = ANY($1::bigint[])',
            [createdPricingIds]
          );
        }

        if (createdCategoryIds.length > 0) {
          await client.query(
            'DELETE FROM admin_audit_logs WHERE target_table = $1 AND target_id = ANY($2::bigint[])',
            ['vehicle_categories', createdCategoryIds]
          );
          await client.query(
            'DELETE FROM vehicle_categories WHERE category_id = ANY($1::bigint[])',
            [createdCategoryIds]
          );
        }

        if (createdLocationIds.length > 0) {
          await client.query(
            'DELETE FROM admin_audit_logs WHERE target_table = $1 AND target_id = ANY($2::bigint[])',
            ['locations', createdLocationIds]
          );
          await client.query(
            'DELETE FROM locations WHERE location_id = ANY($1::bigint[])',
            [createdLocationIds]
          );
        }
      });

      await db.query(
        "SELECT setval(pg_get_serial_sequence('vehicle_categories', 'category_id'), COALESCE((SELECT MAX(category_id) FROM vehicle_categories), 1))"
      );
      await db.query(
        "SELECT setval(pg_get_serial_sequence('pricing_rules', 'pricing_id'), COALESCE((SELECT MAX(pricing_id) FROM pricing_rules), 1))"
      );
      await db.query(
        "SELECT setval(pg_get_serial_sequence('locations', 'location_id'), COALESCE((SELECT MAX(location_id) FROM locations), 1))"
      );
      await db.query(
        "SELECT setval(pg_get_serial_sequence('admin_audit_logs', 'log_id'), COALESCE((SELECT MAX(log_id) FROM admin_audit_logs), 1))"
      );
    } finally {
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }
      await db.pool.end();
    }
  });

  it('1. Catalog & Reference Locations: should return 3 foundational vehicle categories with active pricing and support location search & proximity sorting', async () => {
    // 1) GET /api/v1/vehicle-categories
    const catRes = await apiRequest('GET', '/api/v1/vehicle-categories');
    assert.equal(catRes.status, 200);
    assert.equal(catRes.body.success, true);
    assert.equal(catRes.body.data.length, 3);

    const economy = catRes.body.data.find((c) => c.category_code === 'economy');
    const comfort = catRes.body.data.find((c) => c.category_code === 'comfort');
    const family = catRes.body.data.find((c) => c.category_code === 'family');

    assert.ok(economy);
    assert.equal(economy.max_capacity, 4);
    assert.equal(economy.seat_capacity, 4);
    assert.equal(economy.active_pricing.base_fare, 500);
    assert.equal(economy.active_pricing.price_per_km, 200);
    assert.equal(economy.active_pricing.price_per_minute, 20);
    assert.equal(economy.active_pricing.minimum_fare, 700);
    assert.equal(economy.active_pricing.currency, 'YER');

    assert.ok(comfort);
    assert.equal(comfort.active_pricing.base_fare, 800);
    assert.equal(comfort.active_pricing.minimum_fare, 1000);

    assert.ok(family);
    assert.equal(family.max_capacity, 7);
    assert.equal(family.active_pricing.base_fare, 1200);
    assert.equal(family.active_pricing.minimum_fare, 1500);

    // 2) GET /api/v1/locations (قائمة معالم محافظة إب)
    const locRes = await apiRequest('GET', '/api/v1/locations');
    assert.equal(locRes.status, 200);
    assert.equal(locRes.body.data.length, 4);
    assert.equal(locRes.body.meta.pagination.total, 4);

    // 3) البحث النصي في المعالم المرجعية
    const searchRes = await apiRequest('GET', `/api/v1/locations?search=${encodeURIComponent('جامعة')}`);
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.data.length, 1);
    assert.equal(searchRes.body.data[0].title, 'جامعة إب');

    // 4) الترتيب حسب القرب الجغرافي من موقع قرب جامعة إب (13.9895, 44.1704)
    const nearRes = await apiRequest('GET', '/api/v1/locations?lat=13.9890&lng=44.1705');
    assert.equal(nearRes.status, 200);
    assert.equal(nearRes.body.data[0].title, 'جامعة إب');
    assert.ok(typeof nearRes.body.data[0].distance_km === 'number');
    assert.ok(nearRes.body.data[0].distance_km < nearRes.body.data[1].distance_km);

    // 5) تفاصيل معلم مرجعي محدد + 404 لمعلم غير موجود
    const detailRes = await apiRequest('GET', '/api/v1/locations/1');
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data.title, 'جولة العدين');

    const notFoundLoc = await apiRequest('GET', '/api/v1/locations/99999');
    assert.equal(notFoundLoc.status, 404);
    assert.equal(notFoundLoc.body.error.code, 'LOCATION_NOT_FOUND');
  });

  it('2. Fare Estimator & fn_calculate_fare: should calculate deterministic fares for coordinates, location IDs, and enforce minimum_fare', async () => {
    // 1) رفض الطلب غير المصادق عليه
    const unauthRes = await apiRequest('POST', '/api/v1/pricing/estimate', {
      body: {
        pickup_lat: 13.9895,
        pickup_lng: 44.1704,
        dropoff_lat: 13.9782,
        dropoff_lng: 44.1842
      }
    });
    assert.equal(unauthRes.status, 401);

    // 2) حساب الأجرة بإحداثيات مباشرة (من جامعة إب إلى جولة العدين)
    const coordRes = await apiRequest('POST', '/api/v1/pricing/estimate', {
      token: passengerToken,
      body: {
        pickup_lat: 13.9895,
        pickup_lng: 44.1704,
        dropoff_lat: 13.9782,
        dropoff_lng: 44.1842
      }
    });
    assert.equal(coordRes.status, 200);
    const estData = coordRes.body.data;
    assert.ok(estData.estimated_distance_km > 1.5 && estData.estimated_distance_km < 2.5);
    assert.ok(estData.estimated_duration_min >= 3);
    assert.equal(estData.short_line.length, 2);
    assert.deepEqual(estData.short_line[0], [13.9895, 44.1704]);
    assert.deepEqual(estData.short_line[1], [13.9782, 44.1842]);
    assert.equal(estData.estimates.length, 3);

    // التحقق من تطابق الناتج مع معادلة fn_calculate_fare في PostgreSQL لكل فئة
    for (const item of estData.estimates) {
      const expectedFormula = Math.max(
        item.minimum_fare,
        Number(
          (
            item.base_fare +
            item.price_per_km * estData.estimated_distance_km +
            item.price_per_minute * estData.estimated_duration_min
          ).toFixed(2)
        )
      );
      assert.equal(item.estimated_fare, expectedFormula);
    }

    // 3) حساب الأجرة باستخدام معرفات المعالم المرجعية (pickup_location_id & dropoff_location_id) + فلترة بفئة محددة
    const locEstRes = await apiRequest('POST', '/api/v1/pricing/estimate', {
      token: passengerToken,
      body: {
        pickup_location_id: 2, // جامعة إب
        dropoff_location_id: 1, // جولة العدين
        category_code: 'economy'
      }
    });
    assert.equal(locEstRes.status, 200);
    assert.equal(locEstRes.body.data.estimates.length, 1);
    assert.equal(locEstRes.body.data.estimates[0].category_code, 'economy');
    assert.equal(
      locEstRes.body.data.estimates[0].estimated_fare,
      estData.estimates.find((e) => e.category_code === 'economy').estimated_fare
    );

    // 4) التحقق من تطبيق الحد الأدنى للأجرة (minimum_fare) عند إرسال نقطتين متطابقتين (0.1 كم، دقيقة واحدة)
    const minFareRes = await apiRequest('POST', '/api/v1/pricing/estimate', {
      token: passengerToken,
      body: {
        pickup_lat: 13.9782,
        pickup_lng: 44.1842,
        dropoff_lat: 13.9782,
        dropoff_lng: 44.1842
      }
    });
    assert.equal(minFareRes.status, 200);
    assert.equal(minFareRes.body.data.estimated_distance_km, 0.1);
    const econMin = minFareRes.body.data.estimates.find((e) => e.category_code === 'economy');
    const comfMin = minFareRes.body.data.estimates.find((e) => e.category_code === 'comfort');
    const famMin = minFareRes.body.data.estimates.find((e) => e.category_code === 'family');
    // economy: 500 + 200*0.1 + 20*1 = 540 < 700 -> يجب أن تعيد 700 (minimum_fare)
    assert.equal(econMin.estimated_fare, 700);
    assert.equal(comfMin.estimated_fare, 1000);
    assert.equal(famMin.estimated_fare, 1500);

    // 5) رفض الإحداثيات غير الصالحة (400) أو المعلم غير الموجود (404)
    const badCoordRes = await apiRequest('POST', '/api/v1/pricing/estimate', {
      token: passengerToken,
      body: {
        pickup_lat: 150,
        pickup_lng: 44.18,
        dropoff_lat: 13.97,
        dropoff_lng: 44.18
      }
    });
    assert.equal(badCoordRes.status, 400);
    assert.equal(badCoordRes.body.error.code, 'VALIDATION_ERROR');

    const badLocRes = await apiRequest('POST', '/api/v1/pricing/estimate', {
      token: passengerToken,
      body: {
        pickup_location_id: 99999,
        dropoff_location_id: 1
      }
    });
    assert.equal(badLocRes.status, 404);
    assert.equal(badLocRes.body.error.code, 'LOCATION_NOT_FOUND');
  });

  it('3. Admin Operations, RBAC Guards, Constraints & Audit Logging: should manage categories, pricing rules, and locations with full audit trail', async () => {
    // 1) منع الراكب والسائق ومدير التقارير من إنشاء أو تعديل فئات المركبات أو التسعير أو المعالم (403)
    for (const token of [passengerToken, driverToken, reportsToken]) {
      const forbiddenCat = await apiRequest('POST', '/api/v1/admin/vehicle-categories', {
        token,
        body: {
          category_code: 'vip_test',
          category_name: 'فئة رجال الأعمال',
          max_capacity: 4
        }
      });
      assert.equal(forbiddenCat.status, 403);
      assert.equal(forbiddenCat.body.error.code, 'INSUFFICIENT_PERMISSIONS');

      const forbiddenRule = await apiRequest('POST', '/api/v1/admin/pricing-rules', {
        token,
        body: {
          category_id: 1,
          base_fare: 600,
          price_per_km: 250,
          price_per_minute: 25,
          minimum_fare: 800
        }
      });
      assert.equal(forbiddenRule.status, 403);

      const forbiddenLoc = await apiRequest('POST', '/api/v1/admin/locations', {
        token,
        body: {
          title: 'منتزه مشورة',
          address_text: 'إب - جبل مشورة',
          latitude: 13.991,
          longitude: 44.162
        }
      });
      assert.equal(forbiddenLoc.status, 403);
    }

    // 2) نجاح المدير العام في إنشاء فئة مركبة جديدة + منع تكرار الكود + تحديث الفئة
    const createCatRes = await apiRequest('POST', '/api/v1/admin/vehicle-categories', {
      token: adminToken,
      body: {
        category_code: 'vip_business',
        category_name: 'درجة الأعمال VIP',
        description: 'سيارات فاخرة ومكيفة لرجال الأعمال',
        seat_capacity: 4
      }
    });
    assert.equal(createCatRes.status, 201);
    const newCategoryId = createCatRes.body.data.category_id;
    createdCategoryIds.push(newCategoryId);
    assert.equal(createCatRes.body.data.category_code, 'vip_business');

    // منع تكرار الكود (409 DUPLICATE_ENTRY)
    const dupCatRes = await apiRequest('POST', '/api/v1/admin/vehicle-categories', {
      token: adminToken,
      body: {
        category_code: 'vip_business',
        category_name: 'تكرار',
        seat_capacity: 4
      }
    });
    assert.equal(dupCatRes.status, 409);
    assert.equal(dupCatRes.body.error.code, 'DUPLICATE_ENTRY');

    // تحديث فئة المركبة
    const updateCatRes = await apiRequest(
      'PATCH',
      `/api/v1/admin/vehicle-categories/${newCategoryId}`,
      {
        token: adminToken,
        body: {
          category_name: 'درجة الأعمال الممتازة VIP+',
          max_capacity: 5
        }
      }
    );
    assert.equal(updateCatRes.status, 200);
    assert.equal(updateCatRes.body.data.category_name, 'درجة الأعمال الممتازة VIP+');
    assert.equal(updateCatRes.body.data.max_capacity, 5);

    // 3) رفض قيم التسعير المخالفة للقيود (سالب أو minimum_fare < base_fare)
    const invalidPricingRes = await apiRequest('POST', '/api/v1/admin/pricing-rules', {
      token: adminToken,
      body: {
        category_id: newCategoryId,
        base_fare: 1500,
        price_per_km: 400,
        price_per_minute: 35,
        minimum_fare: 1200 // أقل من base_fare!
      }
    });
    assert.equal(invalidPricingRes.status, 400);
    assert.equal(invalidPricingRes.body.error.code, 'VALIDATION_ERROR');

    // 4) إنشاء قاعدة تسعير أولى للفئة الجديدة ثم قاعدة ثانية نشطة والتأكد من تعطيل الأولى تلقائياً (ux_pricing_one_active_per_category)
    const rule1Res = await apiRequest('POST', '/api/v1/admin/pricing-rules', {
      token: adminToken,
      body: {
        category_id: newCategoryId,
        base_fare: 1500,
        price_per_km: 400,
        price_per_minute: 35,
        minimum_fare: 2000,
        is_active: true
      }
    });
    assert.equal(rule1Res.status, 201);
    const rule1Id = rule1Res.body.data.pricing_id;
    createdPricingIds.push(rule1Id);
    assert.equal(rule1Res.body.data.is_active, true);

    const rule2Res = await apiRequest('POST', '/api/v1/admin/pricing-rules', {
      token: adminToken,
      body: {
        category_id: newCategoryId,
        base_fare: 1600,
        price_per_km: 450,
        price_per_minute: 40,
        minimum_fare: 2200,
        is_active: true
      }
    });
    assert.equal(rule2Res.status, 201);
    const rule2Id = rule2Res.body.data.pricing_id;
    createdPricingIds.push(rule2Id);
    assert.equal(rule2Res.body.data.is_active, true);

    // التحقق من أن القاعدة الأولى أصبحت غير نشطة تلقائياً
    const listRulesRes = await apiRequest(
      'GET',
      `/api/v1/admin/pricing-rules?category_id=${newCategoryId}`,
      { token: adminToken }
    );
    assert.equal(listRulesRes.status, 200);
    const r1 = listRulesRes.body.data.find((r) => r.pricing_id === rule1Id);
    const r2 = listRulesRes.body.data.find((r) => r.pricing_id === rule2Id);
    assert.equal(r1.is_active, false);
    assert.equal(r2.is_active, true);

    // تحديث قاعدة التسعير الثانية
    const updateRuleRes = await apiRequest('PATCH', `/api/v1/admin/pricing-rules/${rule2Id}`, {
      token: adminToken,
      body: {
        minimum_fare: 2500,
        surge_multiplier: 1.25
      }
    });
    assert.equal(updateRuleRes.status, 200);
    assert.equal(updateRuleRes.body.data.minimum_fare, 2500);
    assert.equal(updateRuleRes.body.data.surge_multiplier, 1.25);
    // The multiplier survives a fresh service module, and SQL agrees with the estimator.
    const persisted = await db.query('SELECT surge_multiplier, fn_calculate_fare(pricing_id, 0.1, 1) AS fare FROM pricing_rules WHERE pricing_id=$1', [rule2Id]);
    assert.equal(Number(persisted.rows[0].surge_multiplier), 1.25);
    assert.equal(Number(persisted.rows[0].fare), 3125);
    delete require.cache[require.resolve('../src/services/pricing.service')];
    const freshService = require('../src/services/pricing.service');
    const freshEstimate = await freshService.estimateRideFare({category_id:newCategoryId,
      pickup_lat:13.97, pickup_lng:44.18, dropoff_lat:13.97, dropoff_lng:44.18});
    assert.equal(freshEstimate.estimates[0].estimated_fare, 3125);

    // 5) إضافة وتحديث معلم مرجعي جديد في محافظة إب
    const createLocRes = await apiRequest('POST', '/api/v1/admin/locations', {
      token: adminToken,
      body: {
        title: 'منتزه مشورة السياحي',
        address_text: 'إب - المرتفعات الغربية - جبل مشورة',
        latitude: 13.9912,
        longitude: 44.1625
      }
    });
    assert.equal(createLocRes.status, 201);
    const newLocationId = createLocRes.body.data.location_id;
    createdLocationIds.push(newLocationId);

    const updateLocRes = await apiRequest('PATCH', `/api/v1/admin/locations/${newLocationId}`, {
      token: adminToken,
      body: {
        address_text: 'إب - قمة جبل مشورة السياحي',
        is_active: false
      }
    });
    assert.equal(updateLocRes.status, 200);
    assert.equal(updateLocRes.body.data.address_text, 'إب - قمة جبل مشورة السياحي');
    assert.equal(updateLocRes.body.data.is_active, false);

    // 6) التحقق من تسجيل كافة العمليات الست في جدول admin_audit_logs بالبيانات القديمة والجديدة
    const auditRes = await apiRequest('GET', '/api/v1/admin/audit-logs?limit=20', {
      token: adminToken
    });
    assert.equal(auditRes.status, 200);
    const logs = auditRes.body.data;

    const expectedActions = [
      { action: 'CREATE_VEHICLE_CATEGORY', table: 'vehicle_categories', id: newCategoryId },
      { action: 'UPDATE_VEHICLE_CATEGORY', table: 'vehicle_categories', id: newCategoryId },
      { action: 'CREATE_PRICING_RULE', table: 'pricing_rules', id: rule1Id },
      { action: 'CREATE_PRICING_RULE', table: 'pricing_rules', id: rule2Id },
      { action: 'UPDATE_PRICING_RULE', table: 'pricing_rules', id: rule2Id },
      { action: 'CREATE_LOCATION', table: 'locations', id: newLocationId },
      { action: 'UPDATE_LOCATION', table: 'locations', id: newLocationId }
    ];

    for (const exp of expectedActions) {
      const found = logs.find(
        (l) =>
          l.action_type === exp.action &&
          l.target_table === exp.table &&
          Number(l.target_id) === exp.id
      );
      assert.ok(found, `Missing audit log for ${exp.action} on ${exp.table}#${exp.id}`);
      assert.ok(found.new_data);
      if (exp.action.startsWith('UPDATE_')) {
        assert.ok(found.old_data);
      }
    }
  });
  it('4. Historical price integrity: used coefficients cannot change while a successor applies only to new requests', async () => {
    const before = await db.query('SELECT fn_calculate_fare(1,5,15) AS fare');
    const response = await apiRequest('PATCH','/api/v1/admin/pricing-rules/1',{
      token:adminToken,body:{price_per_km:999}
    });
    assert.equal(response.status,409);
    assert.equal(response.body.error.code,'PRICING_RULE_IN_USE');
    assert.equal(Number((await db.query('SELECT fn_calculate_fare(1,5,15) AS fare')).rows[0].fare),Number(before.rows[0].fare));
  });
});
