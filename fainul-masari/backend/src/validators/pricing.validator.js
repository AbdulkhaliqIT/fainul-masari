const { isNonEmptyString } = require('./auth.validator');

const POSITIVE_INT_REGEX = /^[1-9]\d*$/;
const CATEGORY_CODE_REGEX = /^[a-zA-Z0-9_-]{2,30}$/;

const isPositiveInt = (val) => {
  if (typeof val === 'number') {
    return Number.isInteger(val) && val > 0;
  }
  if (typeof val === 'string') {
    return POSITIVE_INT_REGEX.test(val.trim());
  }
  return false;
};

const isFiniteNumber = (val) => {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') {
    return false;
  }
  const num = Number(val);
  return Number.isFinite(num);
};

const isValidLat = (val) => isFiniteNumber(val) && Number(val) >= -90 && Number(val) <= 90;
const isValidLng = (val) => isFiniteNumber(val) && Number(val) >= -180 && Number(val) <= 180;

/**
 * التحقق من معرف المسار :id
 */
const validateIdParam = (req) => {
  const id = req.params?.id;
  if (!isPositiveInt(id)) {
    return [
      {
        field: 'id',
        message: 'المعرّف في المسار يجب أن يكون رقماً صحيحاً موجباً'
      }
    ];
  }
  return [];
};

/**
 * التحقق من مدخلات حساب الأجرة المسبقة (POST /api/v1/pricing/estimate)
 */
const validateFareEstimate = (req) => {
  const body = req.body || {};
  const errors = [];

  const pickupLocationId = body.pickup_location_id;
  const dropoffLocationId = body.dropoff_location_id;

  const pickupLat =
    body.pickup_lat !== undefined ? body.pickup_lat : body.pickup_latitude;
  const pickupLng =
    body.pickup_lng !== undefined ? body.pickup_lng : body.pickup_longitude;

  const dropoffLat =
    body.dropoff_lat !== undefined ? body.dropoff_lat : body.dropoff_latitude;
  const dropoffLng =
    body.dropoff_lng !== undefined ? body.dropoff_lng : body.dropoff_longitude;

  const hasPickupLocId = pickupLocationId !== undefined && pickupLocationId !== null;
  const hasPickupCoords = pickupLat !== undefined || pickupLng !== undefined;

  if (!hasPickupLocId && !hasPickupCoords) {
    errors.push({
      field: 'pickup',
      message:
        'يجب تحديد نقطة الانطلاق إما عبر معرف معلم مرجعي (pickup_location_id) أو عبر الإحداثيات (pickup_lat و pickup_lng)'
    });
  } else {
    if (hasPickupLocId && !isPositiveInt(pickupLocationId)) {
      errors.push({
        field: 'pickup_location_id',
        message: 'معرف موقع الانطلاق (pickup_location_id) يجب أن يكون رقماً صحيحاً موجباً'
      });
    }
    if (hasPickupCoords) {
      if (!isValidLat(pickupLat)) {
        errors.push({
          field: 'pickup_lat',
          message: 'خط عرض الانطلاق (pickup_lat) يجب أن يكون رقماً صالحاً بين -90 و 90'
        });
      }
      if (!isValidLng(pickupLng)) {
        errors.push({
          field: 'pickup_lng',
          message: 'خط طول الانطلاق (pickup_lng) يجب أن يكون رقماً صالحاً بين -180 و 180'
        });
      }
    }
  }

  const hasDropoffLocId = dropoffLocationId !== undefined && dropoffLocationId !== null;
  const hasDropoffCoords = dropoffLat !== undefined || dropoffLng !== undefined;

  if (!hasDropoffLocId && !hasDropoffCoords) {
    errors.push({
      field: 'dropoff',
      message:
        'يجب تحديد نقطة الوصول إما عبر معرف معلم مرجعي (dropoff_location_id) أو عبر الإحداثيات (dropoff_lat و dropoff_lng)'
    });
  } else {
    if (hasDropoffLocId && !isPositiveInt(dropoffLocationId)) {
      errors.push({
        field: 'dropoff_location_id',
        message: 'معرف موقع الوصول (dropoff_location_id) يجب أن يكون رقماً صحيحاً موجباً'
      });
    }
    if (hasDropoffCoords) {
      if (!isValidLat(dropoffLat)) {
        errors.push({
          field: 'dropoff_lat',
          message: 'خط عرض الوصول (dropoff_lat) يجب أن يكون رقماً صالحاً بين -90 و 90'
        });
      }
      if (!isValidLng(dropoffLng)) {
        errors.push({
          field: 'dropoff_lng',
          message: 'خط طول الوصول (dropoff_lng) يجب أن يكون رقماً صالحاً بين -180 و 180'
        });
      }
    }
  }

  if (body.category_id !== undefined && body.category_id !== null) {
    if (!isPositiveInt(body.category_id)) {
      errors.push({
        field: 'category_id',
        message: 'معرف فئة المركبة (category_id) يجب أن يكون رقماً صحيحاً موجباً'
      });
    }
  }

  if (body.category_code !== undefined && body.category_code !== null) {
    if (!isNonEmptyString(body.category_code) || !CATEGORY_CODE_REGEX.test(body.category_code.trim())) {
      errors.push({
        field: 'category_code',
        message: 'كود فئة المركبة (category_code) غير صالح'
      });
    }
  }

  return errors;
};

/**
 * التحقق من إنشاء فئة مركبة جديدة (POST /api/v1/admin/vehicle-categories)
 */
const validateCreateVehicleCategory = (req) => {
  const body = req.body || {};
  const errors = [];

  if (!isNonEmptyString(body.category_code) || !CATEGORY_CODE_REGEX.test(body.category_code.trim())) {
    errors.push({
      field: 'category_code',
      message: 'كود فئة المركبة (category_code) مطلوب ويجب أن يتكون من 2 إلى 30 محرفاً إنجليزياً أو رقمياً'
    });
  }

  if (
    !isNonEmptyString(body.category_name) ||
    body.category_name.trim().length < 2 ||
    body.category_name.trim().length > 100
  ) {
    errors.push({
      field: 'category_name',
      message: 'اسم فئة المركبة (category_name) مطلوب ويجب أن يكون بين 2 و 100 محرف'
    });
  }

  if (body.description !== undefined && body.description !== null) {
    if (typeof body.description !== 'string' || body.description.trim().length > 500) {
      errors.push({
        field: 'description',
        message: 'وصف الفئة يجب أن يكون نصاً لا يتجاوز 500 محرف'
      });
    }
  }

  const rawCapacity =
    body.max_capacity !== undefined ? body.max_capacity : body.seat_capacity;

  if (rawCapacity !== undefined) {
    const cap = Number(rawCapacity);
    if (!Number.isInteger(cap) || cap < 1 || cap > 20) {
      errors.push({
        field: body.max_capacity !== undefined ? 'max_capacity' : 'seat_capacity',
        message: 'سعة المقاعد يجب أن تكون عدداً صحيحاً بين 1 و 20'
      });
    }
  }

  if (body.is_active !== undefined && typeof body.is_active !== 'boolean') {
    errors.push({
      field: 'is_active',
      message: 'حقل التفعيل (is_active) يجب أن يكون قيمة منطقية (true أو false)'
    });
  }

  return errors;
};

/**
 * التحقق من تحديث فئة مركبة (PATCH /api/v1/admin/vehicle-categories/:id)
 */
const validateUpdateVehicleCategory = (req) => {
  const errors = validateIdParam(req);
  const body = req.body || {};

  const allowedKeys = [
    'category_code',
    'category_name',
    'description',
    'max_capacity',
    'seat_capacity',
    'is_active'
  ];
  const hasAnyField = allowedKeys.some((k) => Object.prototype.hasOwnProperty.call(body, k));
  if (!hasAnyField) {
    errors.push({
      field: 'body',
      message: 'يجب إرسال حقل واحد على الأقل لتحديث فئة المركبة'
    });
    return errors;
  }

  if (body.category_code !== undefined) {
    if (!isNonEmptyString(body.category_code) || !CATEGORY_CODE_REGEX.test(body.category_code.trim())) {
      errors.push({
        field: 'category_code',
        message: 'كود فئة المركبة (category_code) يجب أن يتكون من 2 إلى 30 محرفاً إنجليزياً أو رقمياً'
      });
    }
  }

  if (body.category_name !== undefined) {
    if (
      !isNonEmptyString(body.category_name) ||
      body.category_name.trim().length < 2 ||
      body.category_name.trim().length > 100
    ) {
      errors.push({
        field: 'category_name',
        message: 'اسم فئة المركبة (category_name) يجب أن يكون بين 2 و 100 محرف'
      });
    }
  }

  if (body.description !== undefined && body.description !== null) {
    if (typeof body.description !== 'string' || body.description.trim().length > 500) {
      errors.push({
        field: 'description',
        message: 'وصف الفئة يجب أن يكون نصاً لا يتجاوز 500 محرف'
      });
    }
  }

  const rawCapacity =
    body.max_capacity !== undefined ? body.max_capacity : body.seat_capacity;
  if (rawCapacity !== undefined) {
    const cap = Number(rawCapacity);
    if (!Number.isInteger(cap) || cap < 1 || cap > 20) {
      errors.push({
        field: body.max_capacity !== undefined ? 'max_capacity' : 'seat_capacity',
        message: 'سعة المقاعد يجب أن تكون عدداً صحيحاً بين 1 و 20'
      });
    }
  }

  if (body.is_active !== undefined && typeof body.is_active !== 'boolean') {
    errors.push({
      field: 'is_active',
      message: 'حقل التفعيل (is_active) يجب أن يكون قيمة منطقية (true أو false)'
    });
  }

  return errors;
};

/**
 * التحقق من إنشاء قاعدة تسعير جديدة (POST /api/v1/admin/pricing-rules)
 */
const validateCreatePricingRule = (req) => {
  const body = req.body || {};
  const errors = [];

  if (!isPositiveInt(body.category_id)) {
    errors.push({
      field: 'category_id',
      message: 'معرف فئة المركبة (category_id) مطلوب ويجب أن يكون رقماً صحيحاً موجباً'
    });
  }

  if (!isFiniteNumber(body.base_fare) || Number(body.base_fare) < 0) {
    errors.push({
      field: 'base_fare',
      message: 'فتحة العداد (base_fare) مطلوبة ويجب أن تكون رقماً غير سالب (>= 0)'
    });
  }

  if (!isFiniteNumber(body.price_per_km) || Number(body.price_per_km) < 0) {
    errors.push({
      field: 'price_per_km',
      message: 'سعر الكيلومتر (price_per_km) مطلوب ويجب أن يكون رقماً غير سالب (>= 0)'
    });
  }

  if (body.price_per_minute !== undefined) {
    if (!isFiniteNumber(body.price_per_minute) || Number(body.price_per_minute) < 0) {
      errors.push({
        field: 'price_per_minute',
        message: 'سعر الدقيقة (price_per_minute) يجب أن يكون رقماً غير سالب (>= 0)'
      });
    }
  }

  if (!isFiniteNumber(body.minimum_fare) || Number(body.minimum_fare) < 0) {
    errors.push({
      field: 'minimum_fare',
      message: 'الحد الأدنى للأجرة (minimum_fare) مطلوب ويجب أن يكون رقماً غير سالب (>= 0)'
    });
  } else if (isFiniteNumber(body.base_fare) && Number(body.minimum_fare) < Number(body.base_fare)) {
    errors.push({
      field: 'minimum_fare',
      message: 'الحد الأدنى للأجرة (minimum_fare) يجب أن يكون أكبر من أو يساوي فتحة العداد (base_fare)'
    });
  }

  if (body.surge_multiplier !== undefined) {
    if (!isFiniteNumber(body.surge_multiplier) || Number(body.surge_multiplier) < 1) {
      errors.push({
        field: 'surge_multiplier',
        message: 'معامل الذروة (surge_multiplier) يجب أن يكون رقماً أكبر من أو يساوي 1.00'
      });
    }
  }

  if (body.is_active !== undefined && typeof body.is_active !== 'boolean') {
    errors.push({
      field: 'is_active',
      message: 'حالة تفعيل التسعيرة (is_active) يجب أن تكون قيمة منطقية (true أو false)'
    });
  }

  return errors;
};

/**
 * التحقق من تحديث قاعدة تسعير (PATCH /api/v1/admin/pricing-rules/:id)
 */
const validateUpdatePricingRule = (req) => {
  const errors = validateIdParam(req);
  const body = req.body || {};

  const allowedKeys = [
    'base_fare',
    'price_per_km',
    'price_per_minute',
    'minimum_fare',
    'surge_multiplier',
    'is_active',
    'effective_to'
  ];
  const hasAnyField = allowedKeys.some((k) => Object.prototype.hasOwnProperty.call(body, k));
  if (!hasAnyField) {
    errors.push({
      field: 'body',
      message: 'يجب إرسال حقل واحد على الأقل لتحديث قاعدة التسعير'
    });
    return errors;
  }

  if (body.base_fare !== undefined) {
    if (!isFiniteNumber(body.base_fare) || Number(body.base_fare) < 0) {
      errors.push({
        field: 'base_fare',
        message: 'فتحة العداد (base_fare) يجب أن تكون رقماً غير سالب (>= 0)'
      });
    }
  }

  if (body.price_per_km !== undefined) {
    if (!isFiniteNumber(body.price_per_km) || Number(body.price_per_km) < 0) {
      errors.push({
        field: 'price_per_km',
        message: 'سعر الكيلومتر (price_per_km) يجب أن يكون رقماً غير سالب (>= 0)'
      });
    }
  }

  if (body.price_per_minute !== undefined) {
    if (!isFiniteNumber(body.price_per_minute) || Number(body.price_per_minute) < 0) {
      errors.push({
        field: 'price_per_minute',
        message: 'سعر الدقيقة (price_per_minute) يجب أن يكون رقماً غير سالب (>= 0)'
      });
    }
  }

  if (body.minimum_fare !== undefined) {
    if (!isFiniteNumber(body.minimum_fare) || Number(body.minimum_fare) < 0) {
      errors.push({
        field: 'minimum_fare',
        message: 'الحد الأدنى للأجرة (minimum_fare) يجب أن يكون رقماً غير سالب (>= 0)'
      });
    } else if (
      body.base_fare !== undefined &&
      isFiniteNumber(body.base_fare) &&
      Number(body.minimum_fare) < Number(body.base_fare)
    ) {
      errors.push({
        field: 'minimum_fare',
        message: 'الحد الأدنى للأجرة (minimum_fare) يجب أن يكون أكبر من أو يساوي فتحة العداد (base_fare)'
      });
    }
  }

  if (body.surge_multiplier !== undefined) {
    if (!isFiniteNumber(body.surge_multiplier) || Number(body.surge_multiplier) < 1) {
      errors.push({
        field: 'surge_multiplier',
        message: 'معامل الذروة (surge_multiplier) يجب أن يكون رقماً أكبر من أو يساوي 1.00'
      });
    }
  }

  if (body.is_active !== undefined && typeof body.is_active !== 'boolean') {
    errors.push({
      field: 'is_active',
      message: 'حالة تفعيل التسعيرة (is_active) يجب أن تكون قيمة منطقية (true أو false)'
    });
  }

  return errors;
};

/**
 * التحقق من استعلام استعراض المعالم المرجعية (GET /api/v1/locations)
 */
const validateListLocationsQuery = (req) => {
  const query = req.query || {};
  const errors = [];

  if (query.page !== undefined && !isPositiveInt(query.page)) {
    errors.push({
      field: 'page',
      message: 'رقم الصفحة (page) يجب أن يكون رقماً صحيحاً موجباً'
    });
  }

  if (query.limit !== undefined) {
    if (!isPositiveInt(query.limit) || Number(query.limit) > 100) {
      errors.push({
        field: 'limit',
        message: 'عدد العناصر في الصفحة (limit) يجب أن يكون بين 1 و 100'
      });
    }
  }

  const lat = query.lat !== undefined ? query.lat : query.latitude;
  const lng = query.lng !== undefined ? query.lng : query.longitude;

  if (lat !== undefined || lng !== undefined) {
    if (!isValidLat(lat)) {
      errors.push({
        field: 'lat',
        message: 'خط العرض (lat) يجب أن يكون رقماً صالحاً بين -90 و 90'
      });
    }
    if (!isValidLng(lng)) {
      errors.push({
        field: 'lng',
        message: 'خط الطول (lng) يجب أن يكون رقماً صالحاً بين -180 و 180'
      });
    }
  }

  return errors;
};

/**
 * التحقق من إنشاء معلم مرجعي جديد (POST /api/v1/admin/locations)
 */
const validateCreateLocation = (req) => {
  const body = req.body || {};
  const errors = [];

  const title = body.title !== undefined ? body.title : body.name;
  const addressText =
    body.address_text !== undefined
      ? body.address_text
      : body.description !== undefined
        ? body.description
        : body.address;

  if (!isNonEmptyString(title) || title.trim().length < 2 || title.trim().length > 150) {
    errors.push({
      field: 'title',
      message: 'اسم المعلم المرجعي (title) مطلوب ويجب أن يكون بين 2 و 150 محرفاً'
    });
  }

  if (!isNonEmptyString(addressText) || addressText.trim().length < 2 || addressText.trim().length > 500) {
    errors.push({
      field: 'address_text',
      message: 'العنوان/الوصف الجغرافي للمعلم (address_text) مطلوب ويجب أن يكون بين 2 و 500 محرف'
    });
  }

  if (!isValidLat(body.latitude)) {
    errors.push({
      field: 'latitude',
      message: 'خط العرض (latitude) مطلوب ويجب أن يكون رقماً صالحاً بين -90 و 90'
    });
  }

  if (!isValidLng(body.longitude)) {
    errors.push({
      field: 'longitude',
      message: 'خط الطول (longitude) مطلوب ويجب أن يكون رقماً صالحاً بين -180 و 180'
    });
  }

  if (body.city !== undefined) {
    if (!isNonEmptyString(body.city) || body.city.trim().length > 50) {
      errors.push({
        field: 'city',
        message: 'اسم المدينة (city) يجب أن يكون نصاً صالحاً لا يتجاوز 50 محرفاً'
      });
    }
  }

  if (body.is_active !== undefined && typeof body.is_active !== 'boolean') {
    errors.push({
      field: 'is_active',
      message: 'حقل التفعيل (is_active) يجب أن تكون قيمته منطقية (true أو false)'
    });
  }

  return errors;
};

/**
 * التحقق من تحديث معلم مرجعي (PATCH /api/v1/admin/locations/:id)
 */
const validateUpdateLocation = (req) => {
  const errors = validateIdParam(req);
  const body = req.body || {};

  const allowedKeys = [
    'title',
    'name',
    'address_text',
    'description',
    'address',
    'latitude',
    'longitude',
    'city',
    'is_active'
  ];
  const hasAnyField = allowedKeys.some((k) => Object.prototype.hasOwnProperty.call(body, k));
  if (!hasAnyField) {
    errors.push({
      field: 'body',
      message: 'يجب إرسال حقل واحد على الأقل لتحديث المعلم المرجعي'
    });
    return errors;
  }

  const title = body.title !== undefined ? body.title : body.name;
  if (title !== undefined) {
    if (!isNonEmptyString(title) || title.trim().length < 2 || title.trim().length > 150) {
      errors.push({
        field: 'title',
        message: 'اسم المعلم المرجعي (title) يجب أن يكون بين 2 و 150 محرفاً'
      });
    }
  }

  const addressText =
    body.address_text !== undefined
      ? body.address_text
      : body.description !== undefined
        ? body.description
        : body.address;
  if (addressText !== undefined) {
    if (!isNonEmptyString(addressText) || addressText.trim().length < 2 || addressText.trim().length > 500) {
      errors.push({
        field: 'address_text',
        message: 'العنوان/الوصف الجغرافي للمعلم (address_text) يجب أن يكون بين 2 و 500 محرف'
      });
    }
  }

  if (body.latitude !== undefined && !isValidLat(body.latitude)) {
    errors.push({
      field: 'latitude',
      message: 'خط العرض (latitude) يجب أن يكون رقماً صالحاً بين -90 و 90'
    });
  }

  if (body.longitude !== undefined && !isValidLng(body.longitude)) {
    errors.push({
      field: 'longitude',
      message: 'خط الطول (longitude) يجب أن يكون رقماً صالحاً بين -180 و 180'
    });
  }

  if (body.city !== undefined) {
    if (!isNonEmptyString(body.city) || body.city.trim().length > 50) {
      errors.push({
        field: 'city',
        message: 'اسم المدينة (city) يجب أن يكون نصاً صالحاً لا يتجاوز 50 محرفاً'
      });
    }
  }

  if (body.is_active !== undefined && typeof body.is_active !== 'boolean') {
    errors.push({
      field: 'is_active',
      message: 'حقل التفعيل (is_active) يجب أن تكون قيمته منطقية (true أو false)'
    });
  }

  return errors;
};

module.exports = {
  validateIdParam,
  validateFareEstimate,
  validateCreateVehicleCategory,
  validateUpdateVehicleCategory,
  validateCreatePricingRule,
  validateUpdatePricingRule,
  validateListLocationsQuery,
  validateCreateLocation,
  validateUpdateLocation
};

