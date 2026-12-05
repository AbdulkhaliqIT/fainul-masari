const db = require('../config/db');
const AppError = require('../utils/AppError');
const { calculateHaversineDistanceKm, estimateDurationMinutes } = require('../utils/geo');
const { logAdminAction } = require('./audit.service');

const formatCategoryRow = (row) => {
  const maxCap = Number(row.max_capacity);
  const formatted = {
    category_id: Number(row.category_id),
    category_code: row.category_code,
    category_name: row.category_name,
    description: row.description || null,
    max_capacity: maxCap,
    seat_capacity: maxCap,
    is_active: Boolean(row.is_active),
    created_at: row.created_at
  };

  if (row.active_vehicles_count !== undefined) {
    formatted.active_vehicles_count = Number(row.active_vehicles_count);
  }

  if (row.pricing_id) {
    const pricingId = Number(row.pricing_id);
    const surge = Number(row.surge_multiplier ?? 1);
    formatted.active_pricing = {
      pricing_id: pricingId,
      base_fare: Number(row.base_fare),
      price_per_km: Number(row.price_per_km),
      price_per_minute: Number(row.price_per_minute),
      minimum_fare: Number(row.minimum_fare),
      surge_multiplier: surge,
      currency: row.currency ? row.currency.trim() : 'YER',
      effective_from: row.effective_from
    };
  } else if (row.pricing_id === null) {
    formatted.active_pricing = null;
  }

  return formatted;
};

const formatPricingRuleRow = (row) => {
  const pricingId = Number(row.pricing_id);
  const surge = Number(row.surge_multiplier ?? 1);
  return {
    pricing_id: pricingId,
    category_id: Number(row.category_id),
    category_code: row.category_code || undefined,
    category_name: row.category_name || undefined,
    base_fare: Number(row.base_fare),
    price_per_km: Number(row.price_per_km),
    price_per_minute: Number(row.price_per_minute),
    minimum_fare: Number(row.minimum_fare),
    surge_multiplier: surge,
    currency: row.currency ? row.currency.trim() : 'YER',
    effective_from: row.effective_from,
    effective_to: row.effective_to || null,
    is_active: Boolean(row.is_active),
    created_by: row.created_by ? Number(row.created_by) : null,
    created_at: row.created_at
  };
};

const formatLocationRow = (row, distanceKm = undefined) => {
  const formatted = {
    location_id: Number(row.location_id),
    title: row.title,
    name: row.title,
    address_text: row.address_text,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    city: row.city,
    is_active: Boolean(row.is_active),
    created_at: row.created_at
  };

  if (distanceKm !== undefined) {
    formatted.distance_km = distanceKm;
  }

  return formatted;
};

/**
 * 1. عرض فئات المركبات مع قاعدة التسعير النشطة وعدد المركبات النشطة
 */
const listVehicleCategories = async ({ includeInactive = false } = {}) => {
  const whereClause = includeInactive ? '' : 'WHERE vc.is_active = TRUE';
  const { rows } = await db.query(
    `SELECT
       vc.*,
       pr.pricing_id,
       pr.base_fare,
       pr.price_per_km,
       pr.price_per_minute,
        pr.minimum_fare,
        pr.surge_multiplier,
        pr.currency,
       pr.effective_from,
       (
         SELECT COUNT(*)::int
         FROM vehicles v
         WHERE v.category_id = vc.category_id
           AND v.status = 'active'
       ) AS active_vehicles_count
     FROM vehicle_categories vc
     LEFT JOIN pricing_rules pr
       ON pr.category_id = vc.category_id
      AND pr.is_active = TRUE
     ${whereClause}
     ORDER BY vc.category_id ASC`
  );

  return rows.map(formatCategoryRow);
};

/**
 * 2. جلب فئة مركبة محددة مع سجل قواعد تسعيرها
 */
const getVehicleCategoryById = async (categoryId) => {
  const { rows } = await db.query(
    `SELECT
       vc.*,
       pr.pricing_id,
       pr.base_fare,
       pr.price_per_km,
       pr.price_per_minute,
        pr.minimum_fare,
        pr.surge_multiplier,
        pr.currency,
       pr.effective_from
     FROM vehicle_categories vc
     LEFT JOIN pricing_rules pr
       ON pr.category_id = vc.category_id
      AND pr.is_active = TRUE
     WHERE vc.category_id = $1`,
    [categoryId]
  );

  if (rows.length === 0) {
    throw new AppError('فئة المركبة غير موجودة', 404, 'CATEGORY_NOT_FOUND');
  }

  const rulesRes = await db.query(
    `SELECT * FROM pricing_rules WHERE category_id = $1 ORDER BY is_active DESC, pricing_id DESC`,
    [categoryId]
  );

  const category = formatCategoryRow(rows[0]);
  category.pricing_rules = rulesRes.rows.map(formatPricingRuleRow);
  return category;
};

/**
 * 3. إنشاء فئة مركبة جديدة من الإدارة + توثيق في سجل التدقيق
 */
const createVehicleCategory = async (adminId, payload, req) => {
  const categoryCode = payload.category_code.trim().toLowerCase();
  const categoryName = payload.category_name.trim();
  const description =
    payload.description !== undefined && payload.description !== null
      ? payload.description.trim()
      : null;
  const maxCapacity = Number(payload.max_capacity ?? payload.seat_capacity ?? 4);
  const isActive = payload.is_active !== undefined ? Boolean(payload.is_active) : true;

  return db.withTransaction(async (client) => {
    let insertedRow;
    try {
      const { rows } = await client.query(
        `INSERT INTO vehicle_categories (category_code, category_name, description, max_capacity, is_active)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [categoryCode, categoryName, description, maxCapacity, isActive]
      );
      insertedRow = rows[0];
    } catch (err) {
      if (err.code === '23505') {
        throw new AppError('كود فئة المركبة مسجل مسبقاً في النظام', 409, 'DUPLICATE_ENTRY', {
          field: 'category_code'
        });
      }
      throw err;
    }

    const formatted = formatCategoryRow(insertedRow);

    await logAdminAction(
      {
        adminId,
        actionType: 'CREATE_VEHICLE_CATEGORY',
        targetTable: 'vehicle_categories',
        targetId: formatted.category_id,
        oldData: null,
        newData: formatted,
        req
      },
      client
    );

    return formatted;
  });
};

/**
 * 4. تحديث فئة مركبة من الإدارة + توثيق في سجل التدقيق
 */
const updateVehicleCategory = async (adminId, categoryId, payload, req) => {
  return db.withTransaction(async (client) => {
    const existingRes = await client.query(
      'SELECT * FROM vehicle_categories WHERE category_id = $1 FOR UPDATE',
      [categoryId]
    );
    if (existingRes.rows.length === 0) {
      throw new AppError('فئة المركبة غير موجودة', 404, 'CATEGORY_NOT_FOUND');
    }

    const oldRow = existingRes.rows[0];
    const nextCode =
      payload.category_code !== undefined
        ? payload.category_code.trim().toLowerCase()
        : oldRow.category_code;
    const nextName =
      payload.category_name !== undefined ? payload.category_name.trim() : oldRow.category_name;
    const nextDescription =
      payload.description !== undefined
        ? payload.description === null
          ? null
          : payload.description.trim()
        : oldRow.description;
    const rawCapacity =
      payload.max_capacity !== undefined ? payload.max_capacity : payload.seat_capacity;
    const nextCapacity = rawCapacity !== undefined ? Number(rawCapacity) : Number(oldRow.max_capacity);
    const nextActive =
      payload.is_active !== undefined ? Boolean(payload.is_active) : Boolean(oldRow.is_active);

    let updatedRow;
    try {
      const { rows } = await client.query(
        `UPDATE vehicle_categories
         SET category_code = $1,
             category_name = $2,
             description = $3,
             max_capacity = $4,
             is_active = $5
         WHERE category_id = $6
         RETURNING *`,
        [nextCode, nextName, nextDescription, nextCapacity, nextActive, categoryId]
      );
      updatedRow = rows[0];
    } catch (err) {
      if (err.code === '23505') {
        throw new AppError('كود فئة المركبة مستخدم لفئة أخرى', 409, 'DUPLICATE_ENTRY', {
          field: 'category_code'
        });
      }
      throw err;
    }

    const oldData = formatCategoryRow(oldRow);
    const newData = formatCategoryRow(updatedRow);

    await logAdminAction(
      {
        adminId,
        actionType: 'UPDATE_VEHICLE_CATEGORY',
        targetTable: 'vehicle_categories',
        targetId: Number(categoryId),
        oldData,
        newData,
        req
      },
      client
    );

    return newData;
  });
};

/**
 * 5. حاسبة الأجرة المسبقة (POST /api/v1/pricing/estimate) بالاعتماد المباشر على fn_calculate_fare
 */
const estimateRideFare = async (payload) => {
  let pickupLat =
    payload.pickup_lat !== undefined ? Number(payload.pickup_lat) : Number(payload.pickup_latitude);
  let pickupLng =
    payload.pickup_lng !== undefined ? Number(payload.pickup_lng) : Number(payload.pickup_longitude);
  let pickupTitle = payload.pickup_address || null;
  let pickupLocationId = payload.pickup_location_id ? Number(payload.pickup_location_id) : null;

  if (pickupLocationId) {
    const locRes = await db.query(
      'SELECT * FROM locations WHERE location_id = $1 AND is_active = TRUE',
      [pickupLocationId]
    );
    if (locRes.rows.length === 0) {
      throw new AppError('معلم الانطلاق المرجعي غير موجود أو غير مفعّل', 404, 'LOCATION_NOT_FOUND');
    }
    const loc = locRes.rows[0];
    if (!Number.isFinite(pickupLat) || !Number.isFinite(pickupLng)) {
      pickupLat = Number(loc.latitude);
      pickupLng = Number(loc.longitude);
    }
    pickupTitle = pickupTitle || `${loc.title} - ${loc.address_text}`;
  }

  let dropoffLat =
    payload.dropoff_lat !== undefined
      ? Number(payload.dropoff_lat)
      : Number(payload.dropoff_latitude);
  let dropoffLng =
    payload.dropoff_lng !== undefined
      ? Number(payload.dropoff_lng)
      : Number(payload.dropoff_longitude);
  let dropoffTitle = payload.dropoff_address || null;
  let dropoffLocationId = payload.dropoff_location_id ? Number(payload.dropoff_location_id) : null;

  if (dropoffLocationId) {
    const locRes = await db.query(
      'SELECT * FROM locations WHERE location_id = $1 AND is_active = TRUE',
      [dropoffLocationId]
    );
    if (locRes.rows.length === 0) {
      throw new AppError('معلم الوصول المرجعي غير موجود أو غير مفعّل', 404, 'LOCATION_NOT_FOUND');
    }
    const loc = locRes.rows[0];
    if (!Number.isFinite(dropoffLat) || !Number.isFinite(dropoffLng)) {
      dropoffLat = Number(loc.latitude);
      dropoffLng = Number(loc.longitude);
    }
    dropoffTitle = dropoffTitle || `${loc.title} - ${loc.address_text}`;
  }

  const distanceKm = calculateHaversineDistanceKm(pickupLat, pickupLng, dropoffLat, dropoffLng);
  const durationMin = estimateDurationMinutes(distanceKm);
  const shortLine = [
    [pickupLat, pickupLng],
    [dropoffLat, dropoffLng]
  ];

  const params = [distanceKm, durationMin];
  const conditions = ['vc.is_active = TRUE', 'pr.is_active = TRUE'];

  if (payload.category_id !== undefined && payload.category_id !== null) {
    params.push(Number(payload.category_id));
    conditions.push(`vc.category_id = $${params.length}`);
  }

  if (payload.category_code !== undefined && payload.category_code !== null) {
    params.push(payload.category_code.trim().toLowerCase());
    conditions.push(`vc.category_code = $${params.length}`);
  }

  const { rows } = await db.query(
    `SELECT
       pr.pricing_id,
       vc.category_id,
       vc.category_code,
       vc.category_name,
       vc.description AS category_description,
       vc.max_capacity,
       pr.base_fare,
       pr.price_per_km,
       pr.price_per_minute,
        pr.minimum_fare,
        pr.surge_multiplier,
        pr.currency,
       fn_calculate_fare(pr.pricing_id, $1::numeric, $2::int) AS estimated_fare
     FROM vehicle_categories vc
     JOIN pricing_rules pr
       ON pr.category_id = vc.category_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY vc.category_id ASC`,
    params
  );

  if (rows.length === 0) {
    throw new AppError(
      'لا توجد فئة مركبة نشطة أو تسعيرة فعّالة مطابقة للطلب',
      404,
      'PRICING_NOT_FOUND'
    );
  }

  const estimates = rows.map((row) => {
    const pricingId = Number(row.pricing_id);
    const maxCap = Number(row.max_capacity);
    const surge = Number(row.surge_multiplier ?? 1);
    const finalEstimatedFare = Number(row.estimated_fare);

    return {
      pricing_id: pricingId,
      category_id: Number(row.category_id),
      category_code: row.category_code,
      category_name: row.category_name,
      category_description: row.category_description || null,
      max_capacity: maxCap,
      seat_capacity: maxCap,
      base_fare: Number(row.base_fare),
      price_per_km: Number(row.price_per_km),
      price_per_minute: Number(row.price_per_minute),
      minimum_fare: Number(row.minimum_fare),
      surge_multiplier: surge,
      estimated_distance_km: distanceKm,
      estimated_duration_min: durationMin,
      estimated_duration_minutes: durationMin,
      estimated_fare: finalEstimatedFare,
      short_line: shortLine,
      currency: row.currency ? row.currency.trim() : 'YER'
    };
  });

  return {
    pickup: {
      location_id: pickupLocationId,
      address: pickupTitle,
      latitude: pickupLat,
      longitude: pickupLng
    },
    dropoff: {
      location_id: dropoffLocationId,
      address: dropoffTitle,
      latitude: dropoffLat,
      longitude: dropoffLng
    },
    estimated_distance_km: distanceKm,
    estimated_duration_min: durationMin,
    estimated_duration_minutes: durationMin,
    short_line: shortLine,
    currency: 'YER',
    estimates
  };
};

/**
 * 6. استعراض قواعد التسعير للإدارة
 */
const listPricingRules = async ({ category_id, is_active } = {}) => {
  const params = [];
  const conditions = [];

  if (category_id !== undefined) {
    params.push(Number(category_id));
    conditions.push(`pr.category_id = $${params.length}`);
  }

  if (is_active !== undefined) {
    const activeBool =
      typeof is_active === 'boolean' ? is_active : String(is_active).toLowerCase() === 'true';
    params.push(activeBool);
    conditions.push(`pr.is_active = $${params.length}`);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const { rows } = await db.query(
    `SELECT
       pr.*,
       vc.category_code,
       vc.category_name
     FROM pricing_rules pr
     JOIN vehicle_categories vc ON vc.category_id = pr.category_id
     ${whereSql}
     ORDER BY pr.category_id ASC, pr.is_active DESC, pr.pricing_id DESC`,
    params
  );

  return rows.map(formatPricingRuleRow);
};

/**
 * 7. إنشاء قاعدة تسعير جديدة من الإدارة (مع تعطيل القاعدة النشطة السابقة لنفس الفئة تلقائياً)
 */
const createPricingRule = async (adminId, payload, req) => {
  const categoryId = Number(payload.category_id);
  const baseFare = Number(payload.base_fare);
  const pricePerKm = Number(payload.price_per_km);
  const pricePerMinute =
    payload.price_per_minute !== undefined ? Number(payload.price_per_minute) : 0;
  const minimumFare = Number(payload.minimum_fare);
  const isActive = payload.is_active !== undefined ? Boolean(payload.is_active) : true;
  const surgeMultiplier =
    payload.surge_multiplier !== undefined ? Number(payload.surge_multiplier) : 1.0;

  return db.withTransaction(async (client) => {
    const catRes = await client.query(
      'SELECT * FROM vehicle_categories WHERE category_id = $1 FOR UPDATE',
      [categoryId]
    );
    if (catRes.rows.length === 0) {
      throw new AppError('فئة المركبة المحددة غير موجودة', 404, 'CATEGORY_NOT_FOUND');
    }

    if (isActive) {
      await client.query(
        `UPDATE pricing_rules
         SET is_active = FALSE,
             effective_to = COALESCE(effective_to, now())
         WHERE category_id = $1 AND is_active = TRUE`,
        [categoryId]
      );
    }

    const { rows } = await client.query(
      `INSERT INTO pricing_rules (
         category_id, base_fare, price_per_km, price_per_minute, minimum_fare, is_active, created_by, surge_multiplier
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [categoryId, baseFare, pricePerKm, pricePerMinute, minimumFare, isActive, adminId, surgeMultiplier]
    );

    const newRow = rows[0];
    const pricingId = Number(newRow.pricing_id);

    const formatted = formatPricingRuleRow({
      ...newRow,
      category_code: catRes.rows[0].category_code,
      category_name: catRes.rows[0].category_name
    });

    await logAdminAction(
      {
        adminId,
        actionType: 'CREATE_PRICING_RULE',
        targetTable: 'pricing_rules',
        targetId: pricingId,
        oldData: null,
        newData: formatted,
        req
      },
      client
    );

    return formatted;
  });
};

/**
 * 8. تحديث قاعدة تسعير من الإدارة
 */
const updatePricingRule = async (adminId, pricingId, payload, req) => {
  return db.withTransaction(async (client) => {
    const existingRes = await client.query(
      `SELECT pr.*, vc.category_code, vc.category_name
       FROM pricing_rules pr
       JOIN vehicle_categories vc ON vc.category_id = pr.category_id
       WHERE pr.pricing_id = $1
       FOR UPDATE OF pr`,
      [pricingId]
    );

    if (existingRes.rows.length === 0) {
      throw new AppError('قاعدة التسعير غير موجودة', 404, 'PRICING_RULE_NOT_FOUND');
    }

    const oldRow = existingRes.rows[0];
    const oldData = formatPricingRuleRow(oldRow);
    const financialKeys = ['base_fare', 'price_per_km', 'price_per_minute', 'minimum_fare', 'surge_multiplier'];
    const changesPrice = financialKeys.some(key => payload[key] !== undefined &&
      Number(payload[key]) !== Number(oldRow[key]));
    if (changesPrice) {
      const used = await client.query('SELECT 1 FROM ride_requests WHERE pricing_id = $1 LIMIT 1', [pricingId]);
      if (used.rows.length) {
        throw new AppError('هذه القاعدة مرتبطة بطلب سابق؛ أنشئ قاعدة جديدة لحماية سعر الطلبات السابقة',
          409, 'PRICING_RULE_IN_USE');
      }
    }

    const nextBaseFare =
      payload.base_fare !== undefined ? Number(payload.base_fare) : Number(oldRow.base_fare);
    const nextPricePerKm =
      payload.price_per_km !== undefined
        ? Number(payload.price_per_km)
        : Number(oldRow.price_per_km);
    const nextPricePerMinute =
      payload.price_per_minute !== undefined
        ? Number(payload.price_per_minute)
        : Number(oldRow.price_per_minute);
    const nextMinimumFare =
      payload.minimum_fare !== undefined
        ? Number(payload.minimum_fare)
        : Number(oldRow.minimum_fare);
    const nextIsActive =
      payload.is_active !== undefined ? Boolean(payload.is_active) : Boolean(oldRow.is_active);

    if (nextMinimumFare < nextBaseFare) {
      throw new AppError(
        'الحد الأدنى للأجرة (minimum_fare) يجب أن يكون أكبر من أو يساوي فتحة العداد (base_fare)',
        400,
        'VALIDATION_ERROR',
        [{ field: 'minimum_fare', message: 'minimum_fare must be >= base_fare' }]
      );
    }

    if (nextIsActive && !oldRow.is_active) {
      await client.query(
        `UPDATE pricing_rules
         SET is_active = FALSE,
             effective_to = COALESCE(effective_to, now())
         WHERE category_id = $1 AND is_active = TRUE AND pricing_id <> $2`,
        [oldRow.category_id, pricingId]
      );
    }

    const nextEffectiveTo =
      !nextIsActive && oldRow.is_active
        ? new Date().toISOString()
        : nextIsActive
          ? null
          : oldRow.effective_to;

    const { rows } = await client.query(
      `UPDATE pricing_rules
       SET base_fare = $1,
           price_per_km = $2,
           price_per_minute = $3,
           minimum_fare = $4,
           is_active = $5,
            effective_to = $6,
            surge_multiplier = $8
       WHERE pricing_id = $7
       RETURNING *`,
      [
        nextBaseFare,
        nextPricePerKm,
        nextPricePerMinute,
        nextMinimumFare,
        nextIsActive,
        nextEffectiveTo,
        pricingId,
        payload.surge_multiplier !== undefined ? Number(payload.surge_multiplier) : Number(oldRow.surge_multiplier)
      ]
    );

    const newData = formatPricingRuleRow({
      ...rows[0],
      category_code: oldRow.category_code,
      category_name: oldRow.category_name
    });

    await logAdminAction(
      {
        adminId,
        actionType: 'UPDATE_PRICING_RULE',
        targetTable: 'pricing_rules',
        targetId: Number(pricingId),
        oldData,
        newData,
        req
      },
      client
    );

    return newData;
  });
};

/**
 * 9. استعراض المعالم المرجعية في محافظة إب مع البحث والترتيب حسب القرب الجغرافي
 */
const listLocations = async ({
  page = 1,
  limit = 50,
  search,
  activeOnly = true,
  userLat,
  userLng
} = {}) => {
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 50));

  const params = [];
  const conditions = [];

  if (activeOnly) {
    conditions.push('is_active = TRUE');
  }

  if (search && String(search).trim().length > 0) {
    params.push(`%${String(search).trim()}%`);
    conditions.push(`(title ILIKE $${params.length} OR address_text ILIKE $${params.length})`);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const { rows } = await db.query(
    `SELECT * FROM locations ${whereSql} ORDER BY location_id ASC`,
    params
  );

  const hasUserCoords =
    userLat !== undefined &&
    userLng !== undefined &&
    userLat !== null &&
    userLng !== null &&
    Number.isFinite(Number(userLat)) &&
    Number.isFinite(Number(userLng));

  let formattedItems = rows.map((row) => {
    if (hasUserCoords) {
      const dist = calculateHaversineDistanceKm(
        Number(userLat),
        Number(userLng),
        Number(row.latitude),
        Number(row.longitude)
      );
      return formatLocationRow(row, dist);
    }
    return formatLocationRow(row);
  });

  if (hasUserCoords) {
    formattedItems.sort((a, b) => a.distance_km - b.distance_km || a.location_id - b.location_id);
  }

  const total = formattedItems.length;
  const offset = (pageNum - 1) * limitNum;
  const paginatedItems = formattedItems.slice(offset, offset + limitNum);

  return {
    items: paginatedItems,
    total,
    page: pageNum,
    limit: limitNum
  };
};

/**
 * 10. جلب تفاصيل معلم مرجعي محدد
 */
const getLocationById = async (locationId) => {
  const { rows } = await db.query('SELECT * FROM locations WHERE location_id = $1', [locationId]);
  if (rows.length === 0) {
    throw new AppError('المعلم المرجعي غير موجود', 404, 'LOCATION_NOT_FOUND');
  }
  return formatLocationRow(rows[0]);
};

/**
 * 11. إضافة معلم مرجعي جديد في إب + توثيق في سجل التدقيق
 */
const createLocation = async (adminId, payload, req) => {
  const title = (payload.title !== undefined ? payload.title : payload.name).trim();
  const addressText = (
    payload.address_text !== undefined
      ? payload.address_text
      : payload.description !== undefined
        ? payload.description
        : payload.address
  ).trim();
  const latitude = Number(payload.latitude);
  const longitude = Number(payload.longitude);
  const city = payload.city ? payload.city.trim() : 'Ibb';
  const isActive = payload.is_active !== undefined ? Boolean(payload.is_active) : true;

  return db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO locations (title, address_text, latitude, longitude, city, is_active)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [title, addressText, latitude, longitude, city, isActive]
    );

    const formatted = formatLocationRow(rows[0]);

    await logAdminAction(
      {
        adminId,
        actionType: 'CREATE_LOCATION',
        targetTable: 'locations',
        targetId: formatted.location_id,
        oldData: null,
        newData: formatted,
        req
      },
      client
    );

    return formatted;
  });
};

/**
 * 12. تحديث معلم مرجعي من الإدارة + توثيق في سجل التدقيق
 */
const updateLocation = async (adminId, locationId, payload, req) => {
  return db.withTransaction(async (client) => {
    const existingRes = await client.query(
      'SELECT * FROM locations WHERE location_id = $1 FOR UPDATE',
      [locationId]
    );
    if (existingRes.rows.length === 0) {
      throw new AppError('المعلم المرجعي غير موجود', 404, 'LOCATION_NOT_FOUND');
    }

    const oldRow = existingRes.rows[0];
    const rawTitle = payload.title !== undefined ? payload.title : payload.name;
    const rawAddress =
      payload.address_text !== undefined
        ? payload.address_text
        : payload.description !== undefined
          ? payload.description
          : payload.address;

    const nextTitle = rawTitle !== undefined ? rawTitle.trim() : oldRow.title;
    const nextAddress = rawAddress !== undefined ? rawAddress.trim() : oldRow.address_text;
    const nextLat =
      payload.latitude !== undefined ? Number(payload.latitude) : Number(oldRow.latitude);
    const nextLng =
      payload.longitude !== undefined ? Number(payload.longitude) : Number(oldRow.longitude);
    const nextCity = payload.city !== undefined ? payload.city.trim() : oldRow.city;
    const nextActive =
      payload.is_active !== undefined ? Boolean(payload.is_active) : Boolean(oldRow.is_active);

    const { rows } = await client.query(
      `UPDATE locations
       SET title = $1,
           address_text = $2,
           latitude = $3,
           longitude = $4,
           city = $5,
           is_active = $6
       WHERE location_id = $7
       RETURNING *`,
      [nextTitle, nextAddress, nextLat, nextLng, nextCity, nextActive, locationId]
    );

    const oldData = formatLocationRow(oldRow);
    const newData = formatLocationRow(rows[0]);

    await logAdminAction(
      {
        adminId,
        actionType: 'UPDATE_LOCATION',
        targetTable: 'locations',
        targetId: Number(locationId),
        oldData,
        newData,
        req
      },
      client
    );

    return newData;
  });
};

module.exports = {
  listVehicleCategories,
  getVehicleCategoryById,
  createVehicleCategory,
  updateVehicleCategory,
  estimateRideFare,
  listPricingRules,
  createPricingRule,
  updatePricingRule,
  listLocations,
  getLocationById,
  createLocation,
  updateLocation
};
