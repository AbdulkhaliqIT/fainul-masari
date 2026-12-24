const enums = require('../constants/enums');
const { ROLES, PERMISSIONS } = require('../constants/permissions');

const TAGS = [
  {
    name: 'Health & Diagnostics',
    description: 'فحص صحة الخادم وترابطه مع قاعدة بيانات PostgreSQL 18.3 ومؤشرات الأداء الفورية'
  },
  {
    name: 'Authentication & Sessions',
    description:
      'التسجيل الذري للركاب والسائقين، تسجيل الدخول، تدوير التوكن أحادي الاستخدام (SHA-256)، الخروج، وكلمة المرور'
  },
  {
    name: 'Users, RBAC & Audit Logs',
    description:
      'إدارة الملف الشخصي، المستخدمين، الأدوار الـ 7 والصلاحيات الـ 41، وسجل التدقيق الإداري غير القابل للتعديل (admin_audit_logs)'
  },
  {
    name: 'Drivers, Vehicles & Documents',
    description:
      'الخدمة الذاتية للسائق (التوفر، الموقع اللحظي، المركبات، الوثائق) وعمليات الاعتماد والمراجعة الإدارية'
  },
  {
    name: 'Catalog, Pricing & Locations',
    description:
      'فئات المركبات، المعالم المرجعية في مدينة إب، وحاسبة الأجرة المسبقة الحتمية (fn_calculate_fare)'
  },
  {
    name: 'Ride Requests & Rides Lifecycle',
    description:
      'دورة حياة طلبات الرحلات، البحث الجغرافي عن السائقين، قبول الطلبات، وآلة حالات الرحلة (State Machine Triggers)'
  },
  {
    name: 'Safety, Quality & SOS',
    description:
      'نظام التقييمات (ratings)، الشكاوى (complaints)، المفقودات (lost_items)، نداءات الاستغاثة الطارئة (sos_alerts)، وجهات الطوارئ'
  },
  {
    name: 'Loyalty, Notifications, KPIs & Settings',
    description:
      'برنامج الولاء والمكافآت (fn_redeem_reward)، الإشعارات اللحظية، مؤشرات لوحة التحكم (vw_admin_dashboard_kpis)، وإعدادات النظام'
  }
];

const ep = (
  tag,
  summary,
  { auth = true, permission = null, params = [], bodyProps = null, bodyRequired = true, status = 200 } = {}
) => {
  const op = {
    tags: [tag],
    summary: permission ? `${summary} [صلاحية: ${permission}]` : summary,
    security: auth ? [{ BearerAuth: [] }] : [],
    parameters: params,
    responses: {
      [status]: {
        description: 'تمت العملية بنجاح',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ApiSuccessResponse' }
          }
        }
      },
      400: {
        description: 'خطأ في التحقق من المدخلات (VALIDATION_ERROR)',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ApiErrorResponse' }
          }
        }
      },
      401: {
        description: 'غير مصادق عليه أو التوكن ملغى/منتهي الصلاحية',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ApiErrorResponse' }
          }
        }
      },
      403: {
        description: 'صلاحيات غير كافية (INSUFFICIENT_PERMISSIONS)',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ApiErrorResponse' }
          }
        }
      },
      422: {
        description: 'مخالفة قاعدة عمل أو مشغل قاعدة البيانات (BUSINESS_RULE_VIOLATION / P0001)',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ApiErrorResponse' }
          }
        }
      }
    }
  };

  if (bodyProps) {
    op.requestBody = {
      required: bodyRequired,
      content: {
        'application/json': {
          schema: {
            type: 'object',
            properties: bodyProps
          }
        }
      }
    };
  }

  return op;
};

const idParam = (name = 'id', description = 'المعرّف الرقمي الموجب') => ({
  name,
  in: 'path',
  required: true,
  description,
  schema: { type: 'integer', minimum: 1 }
});

const rideRequestProperties = {
  category_id: { type: 'integer' },
  category_code: { type: 'string' },
  pickup_location_id: { type: 'integer' },
  dropoff_location_id: { type: 'integer' },
  pickup_address: { type: 'string' },
  dropoff_address: { type: 'string' },
  pickup_latitude: { type: 'number' },
  pickup_longitude: { type: 'number' },
  dropoff_latitude: { type: 'number' },
  dropoff_longitude: { type: 'number' },
  pickup_lat: { type: 'number' },
  pickup_lng: { type: 'number' },
  dropoff_lat: { type: 'number' },
  dropoff_lng: { type: 'number' }
};

const mobileRideRequest = ep('Ride Requests & Rides Lifecycle',
  'إنشاء طلب رحلة بفئة وموقعَي مرجع أو إحداثيات', {
    permission: PERMISSIONS.PASSENGER_RIDES_REQUEST,
    bodyProps: rideRequestProperties,
    status: 201
  });

const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'مساري (Masari) — واجهة برمجة تطبيقات نظام النقل التشاركي الذكي بمحافظة إب',
    version: '1.0.0',
    description:
      'التوثيق الهندسي الشامل لجميع مسارات الـ REST API وأحداث البث اللحظي عبر Socket.IO لنظام «مساري — Masari» المبني على Node.js و Express 5 وقاعدة بيانات PostgreSQL 18.3 (26 جدولاً، 16 نوع ENUM، 15 دالة، 26 مشغلاً، 7 أدوار، و41 صلاحية).',
    contact: {
      name: 'فريق هندسة نظام مساري — محافظة إب، الجمهورية اليمنية',
      email: 'admin@masari.ye'
    }
  },
  servers: [
    {
      url: 'http://localhost:5000',
      description: 'خادم التطوير المحلي (HTTP + Socket.IO)'
    }
  ],
  tags: TAGS,
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'أدخل رمز الوصول (Access Token) الصادر من مسار /api/v1/auth/login'
      }
    },
    schemas: {
      ApiSuccessResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string', example: 'تمت العملية بنجاح' },
          data: { type: 'object', nullable: true }
        }
      },
      ApiPaginatedResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string', example: 'تم جلب البيانات بنجاح' },
          data: { type: 'array', items: { type: 'object' } },
          meta: {
            type: 'object',
            properties: {
              page: { type: 'integer', example: 1 },
              limit: { type: 'integer', example: 20 },
              total: { type: 'integer', example: 100 },
              total_pages: { type: 'integer', example: 5 }
            }
          }
        }
      },
      ApiErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          error: {
            type: 'object',
            properties: {
              code: {
                type: 'string',
                example: 'BUSINESS_RULE_VIOLATION',
                enum: [
                  'VALIDATION_ERROR',
                  'UNAUTHORIZED',
                  'TOKEN_REVOKED',
                  'INSUFFICIENT_PERMISSIONS',
                  'ACCOUNT_NOT_ACTIVE',
                  'NOT_FOUND',
                  'DUPLICATE_ENTRY',
                  'FOREIGN_KEY_VIOLATION',
                  'CHECK_CONSTRAINT_VIOLATION',
                  'BUSINESS_RULE_VIOLATION',
                  'RATE_LIMIT_EXCEEDED'
                ]
              },
              message: { type: 'string', example: 'رسالة توضيحية للخطأ باللغة العربية' },
              details: { type: 'array', items: { type: 'object' }, nullable: true }
            }
          }
        }
      },
      AccountStatusEnum: { type: 'string', enum: Object.values(enums.ACCOUNT_STATUS) },
      DriverApprovalEnum: { type: 'string', enum: Object.values(enums.DRIVER_APPROVAL) },
      DriverAvailabilityEnum: { type: 'string', enum: Object.values(enums.DRIVER_AVAILABILITY) },
      VehicleStatusEnum: { type: 'string', enum: Object.values(enums.VEHICLE_STATUS) },
      DocumentTypeEnum: { type: 'string', enum: Object.values(enums.DOCUMENT_TYPE) },
      DocumentStatusEnum: { type: 'string', enum: Object.values(enums.DOCUMENT_STATUS) },
      RideRequestStatusEnum: { type: 'string', enum: Object.values(enums.RIDE_REQUEST_STATUS) },
      RideStatusEnum: { type: 'string', enum: Object.values(enums.RIDE_STATUS) },
      RidePartyEnum: { type: 'string', enum: Object.values(enums.RIDE_PARTY) },
      CancellationPartyEnum: { type: 'string', enum: Object.values(enums.CANCELLATION_PARTY) },
      ComplaintStatusEnum: { type: 'string', enum: Object.values(enums.COMPLAINT_STATUS) },
      LostItemStatusEnum: { type: 'string', enum: Object.values(enums.LOST_ITEM_STATUS) },
      SosStatusEnum: { type: 'string', enum: Object.values(enums.SOS_STATUS) },
      LoyaltyTransactionEnum: { type: 'string', enum: Object.values(enums.LOYALTY_TRANSACTION_TYPE) },
      NotificationTypeEnum: { type: 'string', enum: Object.values(enums.NOTIFICATION_TYPE) },
      PermissionScopeEnum: { type: 'string', enum: Object.values(enums.PERMISSION_SCOPE) }
    }
  },
  paths: {
    // ------------------------------------------------------------------------
    // Batch 1 & 10: Health & Documentation
    // ------------------------------------------------------------------------
    '/health': {
      get: ep('Health & Diagnostics', 'فحص صحة الخادم وقاعدة البيانات ومؤشرات الأداء العشرة', {
        auth: false
      })
    },
    '/api/v1/health': {
      get: ep('Health & Diagnostics', 'فحص صحة الخادم عبر بادئة الإصدار الأول /api/v1', {
        auth: false
      })
    },
    '/api/v1/openapi.json': {
      get: ep('Health & Diagnostics', 'جلب وثيقة مواصفة OpenAPI 3.0.3 بصيغة JSON', {
        auth: false
      })
    },
    '/api/v1/docs': {
      get: ep('Health & Diagnostics', 'عرض واجهة التوثيق التفاعلي (Swagger UI / API Reference)', {
        auth: false
      })
    },

    // ------------------------------------------------------------------------
    // Batch 2: Authentication & Sessions (7 endpoints)
    // ------------------------------------------------------------------------
    '/api/v1/auth/register/passenger': {
      post: ep('Authentication & Sessions', 'تسجيل حساب راكب جديد داخل معاملة ذرية', {
        auth: false,
        status: 201,
        bodyProps: {
          full_name: { type: 'string', example: 'عمر علي الحميري' },
          phone: { type: 'string', example: '775555555' },
          email: { type: 'string', example: 'omar@example.com' },
          password: { type: 'string', example: 'Password@123' },
          emergency_contact_name: { type: 'string', example: 'علي الحميري' },
          emergency_contact_phone: { type: 'string', example: '775000000' }
        }
      })
    },
    '/api/v1/auth/register/driver': {
      post: ep('Authentication & Sessions', 'تسجيل حساب سائق جديد (بحالة اعتماد pending وتوفر offline)', {
        auth: false,
        status: 201,
        bodyProps: {
          full_name: { type: 'string', example: 'ياسر قاسم الشرعبي' },
          phone: { type: 'string', example: '776666666' },
          email: { type: 'string', example: 'yasser@masari.ye' },
          password: { type: 'string', example: 'Password@123' },
          license_number: { type: 'string', example: 'DL-IBB-2026-5001' },
          license_expiry: { type: 'string', format: 'date', example: '2029-12-31' }
        }
      })
    },
    '/api/v1/auth/login': {
      post: ep('Authentication & Sessions', 'تسجيل الدخول بالبريد الإلكتروني أو رقم الهاتف', {
        auth: false,
        bodyProps: {
          identifier: { type: 'string', example: 'admin@masari.ye' },
          password: { type: 'string', example: 'Password@123' }
        }
      })
    },
    '/api/v1/auth/refresh': {
      post: ep('Authentication & Sessions', 'تدوير رمز التحديث أحادي الاستخدام (SHA-256 Token Rotation)', {
        auth: false,
        bodyProps: {
          refresh_token: { type: 'string' }
        }
      })
    },
    '/api/v1/auth/logout': {
      post: ep('Authentication & Sessions', 'تسجيل الخروج وإبطال الجلسة الحالية')
    },
    '/api/v1/auth/me': {
      get: ep('Authentication & Sessions', 'جلب بيانات المستخدم الحالي وأدواره وصلاحياته من vw_user_permissions')
    },
    '/api/v1/auth/password': {
      patch: ep('Authentication & Sessions', 'تغيير كلمة المرور وإبطال كافة الجلسات السابقة فوراً', {
        bodyProps: {
          current_password: { type: 'string' },
          new_password: { type: 'string' }
        }
      })
    },

    // ------------------------------------------------------------------------
    // Batch 3: Users, RBAC & Audit Logs (9 endpoints)
    // ------------------------------------------------------------------------
    '/api/v1/users/profile': {
      get: ep('Users, RBAC & Audit Logs', 'جلب الملف الشخصي للمستخدم الحالي'),
      patch: ep('Users, RBAC & Audit Logs', 'تحديث الملف الشخصي للمستخدم وبيانات طوارئ الراكب', {
        bodyProps: {
          full_name: { type: 'string' },
          avatar_url: { type: 'string' },
          emergency_contact_name: { type: 'string' },
          emergency_contact_phone: { type: 'string' }
        }
      })
    },
    '/api/v1/admin/users': {
      get: ep('Users, RBAC & Audit Logs', 'استعراض وبحث قائمة المستخدمين مقسمة لصفحات', {
        permission: PERMISSIONS.USERS_VIEW
      }),
      post: ep('Users, RBAC & Audit Logs', 'إنشاء حساب موظف إداري أو مستخدم جديد وتوثيقه في سجل التدقيق', {
        permission: PERMISSIONS.USERS_CREATE,
        status: 201,
        bodyProps: {
          full_name: { type: 'string' },
          phone: { type: 'string' },
          email: { type: 'string' },
          password: { type: 'string' },
          role_code: { type: 'string', enum: Object.values(ROLES) }
        }
      })
    },
    '/api/v1/admin/users/{id}': {
      get: ep('Users, RBAC & Audit Logs', 'جلب تفاصيل مستخدم محدد للإدارة', {
        permission: PERMISSIONS.USERS_VIEW,
        params: [idParam()]
      })
    },
    '/api/v1/admin/users/{id}/status': {
      patch: ep('Users, RBAC & Audit Logs', 'تعليق أو تفعيل أو حظر حساب مستخدم مع إبطال جلساته النشطة', {
        permission: PERMISSIONS.USERS_SUSPEND,
        params: [idParam()],
        bodyProps: {
          status: { $ref: '#/components/schemas/AccountStatusEnum' }
        }
      })
    },
    '/api/v1/admin/roles': {
      get: ep('Users, RBAC & Audit Logs', 'استعراض الأدوار الـ 7 والصلاحيات الـ 41 المرتبطة بها', {
        permission: PERMISSIONS.ROLES_MANAGE
      })
    },
    '/api/v1/admin/users/{id}/roles': {
      put: ep('Users, RBAC & Audit Logs', 'تحديث أدوار مستخدم مع احترام مشغل trg_fn_check_user_profile', {
        permission: PERMISSIONS.ROLES_MANAGE,
        params: [idParam()],
        bodyProps: {
          role_codes: { type: 'array', items: { type: 'string' } }
        }
      })
    },
    '/api/v1/admin/audit-logs': {
      get: ep('Users, RBAC & Audit Logs', 'استعراض سجل التدقيق الإداري غير القابل للتعديل (admin_audit_logs)', {
        permission: PERMISSIONS.AUDIT_LOGS_VIEW
      })
    },

    // ------------------------------------------------------------------------
    // Batch 4: Drivers, Vehicles & Documents (15 endpoints)
    // ------------------------------------------------------------------------
    '/api/v1/drivers/me': {
      get: ep('Drivers, Vehicles & Documents', 'جلب ملف السائق الكامل مع مركباته ووثائقه وموقعه'),
      patch: ep('Drivers, Vehicles & Documents', 'تحديث بيانات رخصة القيادة للسائق', {
        bodyProps: {
          license_number: { type: 'string' },
          license_expiry: { type: 'string', format: 'date' }
        }
      })
    },
    '/api/v1/drivers/me/availability': {
      patch: ep('Drivers, Vehicles & Documents', 'تغيير حالة توفر السائق (online / offline)', {
        permission: PERMISSIONS.DRIVER_AVAILABILITY_UPDATE,
        bodyProps: {
          availability_status: { type: 'string', enum: ['online', 'offline'] }
        }
      })
    },
    '/api/v1/drivers/me/location': {
      put: ep('Drivers, Vehicles & Documents', 'تحديث الموقع الجغرافي اللحظي للسائق في driver_realtime_locations', {
        permission: PERMISSIONS.DRIVER_LOCATION_UPDATE,
        bodyProps: {
          latitude: { type: 'number', example: 13.979 },
          longitude: { type: 'number', example: 44.1835 },
          heading: { type: 'number', example: 90 }
        }
      })
    },
    '/api/v1/drivers/me/vehicles': {
      get: ep('Drivers, Vehicles & Documents', 'عرض مركبات السائق المسجلة'),
      post: ep('Drivers, Vehicles & Documents', 'تسجيل مركبة جديدة للسائق', {
        permission: PERMISSIONS.DRIVER_VEHICLES_MANAGE,
        status: 201,
        bodyProps: {
          category_id: { type: 'integer', example: 1 },
          plate_number: { type: 'string', example: 'إب-15-77889' },
          make: { type: 'string', example: 'Toyota' },
          model: { type: 'string', example: 'Camry' },
          manufacture_year: { type: 'integer', example: 2021 },
          color: { type: 'string', example: 'أبيض' },
          capacity: { type: 'integer', example: 4 }
        }
      })
    },
    '/api/v1/drivers/me/vehicles/{id}': {
      patch: ep('Drivers, Vehicles & Documents', 'تحديث بيانات مركبة السائق', {
        permission: PERMISSIONS.DRIVER_VEHICLES_MANAGE,
        params: [idParam()]
      })
    },
    '/api/v1/drivers/me/documents': {
      get: ep('Drivers, Vehicles & Documents', 'عرض سجل الوثائق. يحدد is_current النسخة الأحدث لكل نوع ومركبة، وتُرفض مراجعة نسخة سابقة بالرمز 409.'),
      post: ep('Drivers, Vehicles & Documents', 'رفع وثيقة جديدة للسائق أو المركبة', {
        permission: PERMISSIONS.DRIVER_DOCUMENTS_UPLOAD,
        status: 201,
        bodyProps: {
          document_type: { $ref: '#/components/schemas/DocumentTypeEnum' },
          vehicle_id: { type: 'integer', nullable: true },
          document_number: { type: 'string' },
          file_url: { type: 'string', description: 'رابط مستضاف خارجيًا. أرسله فقط عند غياب file_base64.' },
          file_base64: { type: 'string', format: 'byte', description: 'الحد 4194304 بايت قبل الترميز. يُعاد معرّف النسخة المطابقة عند تكرار الرفع لنفس المالك والنوع والمركبة والبيانات.' },
          content_type: { type: 'string', enum: ['image/png', 'image/jpeg', 'application/pdf'], description: 'مطلوب عند إرسال file_base64.' },
          expiry_date: { type: 'string', format: 'date' }
        }
      })
    },
    '/api/v1/admin/drivers': {
      get: ep('Drivers, Vehicles & Documents', 'استعراض قائمة السائقين للإدارة مع الفلترة', {
        permission: PERMISSIONS.DRIVERS_VIEW
      })
    },
    '/api/v1/admin/drivers/{id}': {
      get: ep('Drivers, Vehicles & Documents', 'عرض تفاصيل سائق محدد للإدارة', {
        permission: PERMISSIONS.DRIVERS_VIEW,
        params: [idParam()]
      })
    },
    '/api/v1/admin/drivers/{id}/approval': {
      patch: ep('Drivers, Vehicles & Documents', 'اعتماد أو رفض أو تعليق حساب سائق مع التوثيق في سجل التدقيق', {
        permission: PERMISSIONS.DRIVERS_APPROVE,
        params: [idParam()],
        bodyProps: {
          approval_status: { type: 'string', enum: ['approved', 'rejected', 'suspended'] }
        }
      })
    },
    '/api/v1/admin/documents': {
      get: ep('Drivers, Vehicles & Documents', 'استعراض وثائق السائقين المرفوعة للمراجعة الإدارية', {
        permission: PERMISSIONS.DOCUMENTS_REVIEW
      })
    },
    '/api/v1/admin/documents/{id}/review': {
      patch: ep('Drivers, Vehicles & Documents', 'اعتماد أو رفض وثيقة سائق مع اشتراط سبب الرفض عند الرفض', {
        permission: PERMISSIONS.DOCUMENTS_REVIEW,
        params: [idParam()],
        bodyProps: {
          verification_status: { type: 'string', enum: ['approved', 'rejected'] },
          rejection_reason: { type: 'string', nullable: true }
        }
      })
    },
    '/api/v1/admin/documents/{id}/attachment': {
      get: (() => {
        const operation = ep('Drivers, Vehicles & Documents', 'قراءة مرفق وثيقة محفوظ لدى مساري', {
          permission: PERMISSIONS.DOCUMENTS_REVIEW,
          params: [idParam()]
        });
        operation.responses[200] = {
          description: 'المرفق كما رُفع',
          headers: {
            'X-Document-Content-Type': { description: 'نوع الملف الأصلي', schema: { type: 'string' } }
          },
          content: Object.fromEntries(['image/png', 'image/jpeg', 'application/pdf', 'application/octet-stream'].map(type =>
            [type, { schema: { type: 'string', format: 'binary' } }]))
        };
        return operation;
      })()
    },
    '/api/v1/admin/vehicles': {
      get: ep('Drivers, Vehicles & Documents', 'استعراض جميع المركبات المسجلة للإدارة', {
        permission: PERMISSIONS.VEHICLES_MANAGE
      })
    },
    '/api/v1/admin/vehicles/{id}/status': {
      patch: ep('Drivers, Vehicles & Documents', 'تفعيل أو إيقاف مركبة من الإدارة', {
        permission: PERMISSIONS.VEHICLES_MANAGE,
        params: [idParam()],
        bodyProps: {
          status: { $ref: '#/components/schemas/VehicleStatusEnum' }
        }
      })
    },

    // ------------------------------------------------------------------------
    // Batch 5: Catalog, Pricing & Locations (12 endpoints)
    // ------------------------------------------------------------------------
    '/api/v1/vehicle-categories': {
      get: ep('Catalog, Pricing & Locations', 'عرض فئات المركبات النشطة وأسعارها الأساسية', {
        auth: false
      })
    },
    '/api/v1/locations': {
      get: ep('Catalog, Pricing & Locations', 'عرض المعالم المرجعية في محافظة إب مع البحث والترتيب حسب القرب', {
        auth: false
      })
    },
    '/api/v1/locations/{id}': {
      get: ep('Catalog, Pricing & Locations', 'عرض تفاصيل معلم مرجعي محدد في إب', {
        auth: false,
        params: [idParam()]
      })
    },
    '/api/v1/pricing/estimate': {
      post: ep('Catalog, Pricing & Locations', 'حساب الأجرة التقديرية المسبقة ومسار الرحلة عبر fn_calculate_fare', {
        bodyProps: {
          pickup_location_id: { type: 'integer', nullable: true, example: 2 },
          dropoff_location_id: { type: 'integer', nullable: true, example: 1 },
          pickup_lat: { type: 'number', nullable: true, example: 13.9895 },
          pickup_lng: { type: 'number', nullable: true, example: 44.1704 },
          dropoff_lat: { type: 'number', nullable: true, example: 13.9782 },
          dropoff_lng: { type: 'number', nullable: true, example: 44.1842 },
          category_code: { type: 'string', nullable: true, example: 'economy' }
        }
      })
    },
    '/api/v1/admin/vehicle-categories': {
      get: ep('Catalog, Pricing & Locations', 'استعراض جميع فئات المركبات للإدارة', {
        permission: PERMISSIONS.PRICING_MANAGE
      }),
      post: ep('Catalog, Pricing & Locations', 'إنشاء فئة مركبة جديدة', {
        permission: PERMISSIONS.PRICING_MANAGE,
        status: 201
      })
    },
    '/api/v1/admin/vehicle-categories/{id}': {
      patch: ep('Catalog, Pricing & Locations', 'تحديث فئة مركبة', {
        permission: PERMISSIONS.PRICING_MANAGE,
        params: [idParam()]
      })
    },
    '/api/v1/admin/pricing-rules': {
      get: ep('Catalog, Pricing & Locations', 'استعراض قواعد التسعير المؤرخة للإدارة', {
        permission: PERMISSIONS.PRICING_MANAGE
      }),
      post: ep('Catalog, Pricing & Locations', 'إنشاء قاعدة تسعير جديدة وتفعيلها (ux_pricing_one_active_per_category)', {
        permission: PERMISSIONS.PRICING_MANAGE,
        status: 201
      })
    },
    '/api/v1/admin/pricing-rules/{id}': {
      patch: ep('Catalog, Pricing & Locations', 'تحديث قاعدة تسعير أو معامل الذروة', {
        permission: PERMISSIONS.PRICING_MANAGE,
        params: [idParam()]
      })
    },
    '/api/v1/admin/locations': {
      post: ep('Catalog, Pricing & Locations', 'إضافة معلم مرجعي جديد في مدينة إب', {
        permission: PERMISSIONS.PRICING_MANAGE,
        status: 201
      })
    },
    '/api/v1/admin/locations/{id}': {
      patch: ep('Catalog, Pricing & Locations', 'تحديث معلم مرجعي في مدينة إب', {
        permission: PERMISSIONS.PRICING_MANAGE,
        params: [idParam()]
      })
    },

    // ------------------------------------------------------------------------
    // Batch 6: Ride Requests & Rides Lifecycle (10 endpoints)
    // ------------------------------------------------------------------------
    '/api/v1/ride-requests': {
      post: mobileRideRequest
    },
    '/api/v1/rides': {
      post: mobileRideRequest
    },
    '/api/v1/rides/active': {
      get: ep('Ride Requests & Rides Lifecycle', 'عرض الرحلة النشطة لحساب الراكب أو السائق، أو قيمة null')
    },
    '/api/v1/rides/history': {
      get: ep('Ride Requests & Rides Lifecycle', 'عرض سجل الرحلات لتطبيقَي الهاتف')
    },
    '/api/v1/ride-requests/active': {
      get: ep('Ride Requests & Rides Lifecycle', 'جلب طلب الرحلة النشط الحالي للراكب')
    },
    '/api/v1/ride-requests/{id}/cancel': {
      patch: ep('Ride Requests & Rides Lifecycle', 'إلغاء طلب رحلة معلّق (pending) من قِبل الراكب', {
        permission: PERMISSIONS.PASSENGER_RIDES_CANCEL,
        params: [idParam()],
        bodyProps: { cancellation_reason: { type: 'string', maxLength: 500 } },
        bodyRequired: false
      })
    },
    '/api/v1/ride-requests/available': {
      get: ep('Ride Requests & Rides Lifecycle', 'عرض الطلبات المطابقة للمركبات المفعّلة للسائق المتاح', {
        permission: PERMISSIONS.DRIVER_RIDES_ACCEPT
      })
    },
    '/api/v1/ride-requests/{id}/accept': {
      post: ep('Ride Requests & Rides Lifecycle', 'قبول الطلب بمعرّف الطلب وإرجاع معرّف الرحلة', {
        permission: PERMISSIONS.DRIVER_RIDES_ACCEPT,
        params: [idParam()],
        bodyProps: { vehicle_id: { type: 'integer' } },
        bodyRequired: false,
        status: 201
      })
    },
    '/api/v1/driver/ride-requests/available': {
      get: ep('Ride Requests & Rides Lifecycle', 'استعراض طلبات الرحلات المتاحة القريبة للسائق المتصل', {
        permission: PERMISSIONS.DRIVER_RIDES_ACCEPT
      })
    },
    '/api/v1/driver/ride-requests/{id}/accept': {
      post: ep('Ride Requests & Rides Lifecycle', 'قبول طلب رحلة وإنشاء رحلة فعلية عبر مشغلات PostgreSQL', {
        permission: PERMISSIONS.DRIVER_RIDES_ACCEPT,
        params: [idParam()],
        status: 201
      })
    },
    '/api/v1/rides/my': {
      get: ep('Ride Requests & Rides Lifecycle', 'عرض سجل رحلات المستخدم الحالي (راكباً أو سائقاً)')
    },
    '/api/v1/rides/{id}': {
      get: ep('Ride Requests & Rides Lifecycle', 'جلب التفاصيل الكاملة للرحلة ومسار تتبعها', {
        params: [idParam()]
      })
    },
    '/api/v1/rides/{id}/status': {
      patch: ep('Ride Requests & Rides Lifecycle', 'تحديث حالة الرحلة وفق آلة الحالة (arriving -> in_progress -> completed / cancelled)', {
        params: [idParam()],
        bodyProps: {
          status: { type: 'string', enum: ['arriving', 'in_progress', 'completed', 'cancelled'] },
          ride_status: { type: 'string', enum: ['arriving', 'in_progress', 'completed', 'cancelled'] },
          actual_distance_km: { type: 'number', nullable: true },
          actual_duration_minutes: { type: 'integer', nullable: true },
          cancellation_reason: { type: 'string', nullable: true }
        }
      })
    },
    '/api/v1/admin/rides': {
      get: ep('Ride Requests & Rides Lifecycle', 'مراقبة واستعراض جميع الرحلات للإدارة', {
        permission: PERMISSIONS.RIDES_VIEW
      })
    },
    '/api/v1/admin/rides/{id}/cancel': {
      patch: ep('Ride Requests & Rides Lifecycle', 'إلغاء إداري طارئ لرحلة نشطة مع التوثيق في سجل التدقيق', {
        permission: PERMISSIONS.RIDES_MANAGE,
        params: [idParam()]
      })
    },

    // ------------------------------------------------------------------------
    // Batch 7: Safety, Quality & SOS (19 endpoints)
    // ------------------------------------------------------------------------
    '/api/v1/ratings': {
      post: ep('Safety, Quality & SOS', 'إضافة تقييم لرحلة مكتملة وتحديث معدل السائق تلقائياً', {
        status: 201,
        bodyProps: {
          ride_id: { type: 'integer' },
          score: { type: 'integer', minimum: 1, maximum: 5 },
          comment: { type: 'string', nullable: true }
        }
      })
    },
    '/api/v1/ratings/my': {
      get: ep('Safety, Quality & SOS', 'عرض سجل التقييمات الصادرة والواردة للمستخدم الحالي')
    },
    '/api/v1/rides/{rideId}/ratings': {
      get: ep('Safety, Quality & SOS', 'عرض تقييمات رحلة محددة', {
        params: [idParam('rideId')]
      }),
      post: ep('Safety, Quality & SOS', 'إضافة تقييم لرحلة محددة عبر مسار الرحلة', {
        params: [idParam('rideId')],
        bodyProps: {
          rating_value: { type: 'integer', minimum: 1, maximum: 5 },
          score: { type: 'integer', minimum: 1, maximum: 5 },
          comment: { type: 'string', nullable: true }
        },
        status: 201
      })
    },
    '/api/v1/complaints': {
      get: ep('Safety, Quality & SOS', 'عرض الشكاوى لصاحب الحساب في تطبيق الهاتف'),
      post: ep('Safety, Quality & SOS', 'تقديم شكوى عامة أو مرتبطة برحلة', {
        bodyProps: { ride_id: { type: 'integer', nullable: true }, subject: { type: 'string' },
          category: { type: 'string' }, description: { type: 'string' } },
        status: 201
      })
    },
    '/api/v1/complaints/my': {
      get: ep('Safety, Quality & SOS', 'عرض قائمة شكاوى المستخدم الحالي')
    },
    '/api/v1/admin/complaints': {
      get: ep('Safety, Quality & SOS', 'استعراض جميع الشكاوى للإدارة', {
        permission: PERMISSIONS.COMPLAINTS_MANAGE,
        params: [{
          name: 'complaint_id', in: 'query', description: 'تصفية القائمة إلى رقم شكوى محدد',
          schema: { type: 'integer', minimum: 1 }
        }]
      })
    },
    '/api/v1/admin/complaints/{id}': {
      patch: ep('Safety, Quality & SOS', 'معالجة وحل أو رفض شكوى من الإدارة', {
        permission: PERMISSIONS.COMPLAINTS_MANAGE,
        params: [idParam()]
      })
    },
    '/api/v1/lost-items': {
      get: ep('Safety, Quality & SOS', 'عرض بلاغات المفقودات لصاحب الحساب'),
      post: ep('Safety, Quality & SOS', 'الإبلاغ عن غرض مفقود في رحلة', {
        bodyProps: { ride_id: { type: 'integer' }, item_description: { type: 'string' },
          item_name: { type: 'string' }, description: { type: 'string' },
          contact_phone: { type: 'string', description: 'يُستخدم هاتف الحساب عند غيابه' } },
        status: 201
      })
    },
    '/api/v1/lost-items/my': {
      get: ep('Safety, Quality & SOS', 'عرض بلاغات المفقودات الخاصة بالمستخدم')
    },
    '/api/v1/admin/lost-items': {
      get: ep('Safety, Quality & SOS', 'استعراض كافة بلاغات المفقودات للإدارة', {
        permission: PERMISSIONS.LOST_ITEMS_MANAGE
      })
    },
    '/api/v1/admin/lost-items/{id}': {
      patch: ep('Safety, Quality & SOS', 'تحديث حالة بلاغ المفقودات (found / returned / closed)', {
        permission: PERMISSIONS.LOST_ITEMS_MANAGE,
        params: [idParam()]
      })
    },
    '/api/v1/sos': {
      post: ep('Safety, Quality & SOS', 'إطلاق نداء استغاثة طارئ SOS أثناء رحلة نشطة مع البث الفوري عبر Socket.IO', {
        bodyProps: { ride_id: { type: 'integer' }, latitude: { type: 'number' }, longitude: { type: 'number' } },
        status: 201
      })
    },
    '/api/v1/sos/my': {
      get: ep('Safety, Quality & SOS', 'عرض سجل نداءات الاستغاثة الخاصة بالمستخدم')
    },
    '/api/v1/admin/sos': {
      get: ep('Safety, Quality & SOS', 'مراقبة واستعراض نداءات الاستغاثة الطارئة للإدارة', {
        permission: PERMISSIONS.SOS_MANAGE
      })
    },
    '/api/v1/admin/sos/{id}': {
      patch: ep('Safety, Quality & SOS', 'الاستجابة الإدارية أو إغلاق نداء استغاثة SOS', {
        permission: PERMISSIONS.SOS_MANAGE,
        params: [idParam()]
      })
    },
    '/api/v1/emergency-contacts': {
      get: ep('Safety, Quality & SOS', 'عرض الدليل العام وجهات اتصال صاحب الجلسة'),
      post: ep('Safety, Quality & SOS', 'إضافة جهة اتصال طوارئ جديدة مع دعم is_primary', {
        status: 201
      })
    },
    '/api/v1/emergency-contacts/{id}': {
      patch: ep('Safety, Quality & SOS', 'تحديث جهة اتصال طوارئ', {
        params: [idParam()]
      }),
      delete: ep('Safety, Quality & SOS', 'حذف جهة اتصال طوارئ', {
        params: [idParam()]
      })
    },

    // ------------------------------------------------------------------------
    // Batch 8: Loyalty, Notifications, KPIs & Settings (15 endpoints)
    // ------------------------------------------------------------------------
    '/api/v1/loyalty/rewards': {
      get: ep('Loyalty, Notifications, KPIs & Settings', 'عرض مكافآت برنامج الولاء النشطة')
    },
    '/api/v1/loyalty/my': {
      get: ep('Loyalty, Notifications, KPIs & Settings', 'جلب رصيد نقاط الولاء وسجل حركات الراكب')
    },
    '/api/v1/loyalty/redeem/{rewardId}': {
      post: ep('Loyalty, Notifications, KPIs & Settings', 'استبدال مكافأة ولاء ذرياً عبر دالة fn_redeem_reward', {
        permission: PERMISSIONS.PASSENGER_LOYALTY_REDEEM,
        params: [idParam('rewardId')],
        status: 201
      })
    },
    '/api/v1/admin/loyalty-rewards': {
      get: ep('Loyalty, Notifications, KPIs & Settings', 'استعراض كافة مكافآت الولاء للإدارة', {
        permission: PERMISSIONS.LOYALTY_MANAGE
      }),
      post: ep('Loyalty, Notifications, KPIs & Settings', 'إنشاء مكافأة ولاء جديدة', {
        permission: PERMISSIONS.LOYALTY_MANAGE,
        status: 201
      })
    },
    '/api/v1/admin/loyalty-rewards/{id}': {
      patch: ep('Loyalty, Notifications, KPIs & Settings', 'تحديث مكافأة ولاء', {
        permission: PERMISSIONS.LOYALTY_MANAGE,
        params: [idParam()]
      })
    },
    '/api/v1/admin/loyalty-transactions': {
      get: ep('Loyalty, Notifications, KPIs & Settings', 'استعراض سجل جميع حركات نقاط الولاء للإدارة', {
        permission: PERMISSIONS.LOYALTY_MANAGE
      })
    },
    '/api/v1/notifications/my': {
      get: ep('Loyalty, Notifications, KPIs & Settings', 'عرض إشعارات المستخدم الحالي مع عداد غير المقروءة (unread_count)')
    },
    '/api/v1/notifications/{id}/read': {
      patch: ep('Loyalty, Notifications, KPIs & Settings', 'تعليم إشعار محدد كمقروء', {
        params: [idParam()]
      })
    },
    '/api/v1/notifications/read-all': {
      patch: ep('Loyalty, Notifications, KPIs & Settings', 'تعليم كافة إشعارات المستخدم كمقروءة')
    },
    '/api/v1/admin/notifications': {
      post: ep('Loyalty, Notifications, KPIs & Settings', 'إرسال إشعار إداري لمستخدم أو دور أو للجميع مع البث عبر Socket.IO', {
        permission: PERMISSIONS.NOTIFICATIONS_SEND,
        status: 201
      })
    },
    '/api/v1/admin/dashboard/kpis': {
      get: ep('Loyalty, Notifications, KPIs & Settings', 'جلب مؤشرات vw_admin_dashboard_kpis والتحليلات التشغيلية للوحة الإدارة', {
        permission: PERMISSIONS.REPORTS_VIEW
      })
    },
    '/api/v1/settings': {
      get: ep('Loyalty, Notifications, KPIs & Settings', 'عرض إعدادات النظام العامة')
    },
    '/api/v1/admin/settings': {
      get: ep('Loyalty, Notifications, KPIs & Settings', 'عرض كافة إعدادات النظام للإدارة', {
        permission: PERMISSIONS.SETTINGS_MANAGE
      })
    },
    '/api/v1/admin/settings/{key}': {
      patch: ep('Loyalty, Notifications, KPIs & Settings', 'تحديث قيمة إعداد نظام مع ضبط updated_at = now() صراحةً', {
        permission: PERMISSIONS.SETTINGS_MANAGE,
        params: [
          {
            name: 'key',
            in: 'path',
            required: true,
            schema: { type: 'string', example: 'max_search_radius_km' }
          }
        ]
      })
    }
  },
  'x-socketio-documentation': {
    connection: {
      url: 'ws://localhost:5000',
      auth: 'socket.handshake.auth.token = "<JWT Access Token>" أو ترويسة Authorization: Bearer <token>'
    },
    rooms: {
      'user:<userId>': 'غرفة المستخدم الخاصة للإشعارات الفورية وتنبيهات الطلبات الجديدة',
      'ride:<rideId>': 'غرفة الرحلة المخصصة للراكب والسائق والمشرفين لمتابعة الموقع والحالة لحظياً',
      'admin:live-map': 'غرفة المراقبة الحية للمشرفين لاستقبال تحديثات المواقع والرحلات ونداءات الاستغاثة SOS'
    },
    events: {
      'ride:join': {
        direction: 'Client -> Server (with Ack)',
        payload: { rideId: 2 },
        description: 'انضمام الراكب أو السائق المخصصين للرحلة إلى غرفة ride:<rideId>'
      },
      'driver:location:send': {
        direction: 'Driver Client -> Server (with Ack)',
        payload: { rideId: 2, lat: 13.9795, lng: 44.176, speed: 30, heading: 165, forceSync: false },
        description: 'إرسال موقع السائق اللحظي وحساب المسافة المتبقية وأقصر خط والـ ETA والحفظ المقتصد كل 5 ثوانٍ'
      },
      'ride:location:update': {
        direction: 'Server -> Room (ride:<rideId> & admin:live-map)',
        payload: {
          ride_id: 2,
          driver_id: 4,
          lat: 13.9795,
          lng: 44.176,
          remaining_distance_km: 0.85,
          eta_minutes: 2,
          short_line: [
            [13.9795, 44.176],
            [13.9721, 44.1783]
          ]
        },
        description: 'بث الموقع اللحظي والمسافة المتبقية والـ ETA للراكب وغرفة العمليات'
      },
      'passenger:location:send': {
        direction: 'Passenger Client -> Server',
        payload: { rideId: 2, lat: 13.981, lng: 44.175 },
        description: 'بث موقع الراكب اللحظي للسائق قبل الانطلاق لتسهيل الوصول لنقطة الالتقاء'
      },
      'passenger:location:update': {
        direction: 'Server -> Room (ride:<rideId>)',
        description: 'استقبال السائق لموقع الراكب اللحظي'
      },
      'ride:status:updated': {
        direction: 'Server -> Room (ride:<rideId> & admin:live-map)',
        description: 'إشعار فوري بتغير حالة الرحلة (accepted -> arriving -> in_progress -> completed / cancelled)'
      },
      'sos:alert:new': {
        direction: 'Server -> Room (admin:sos & user:<reporterId>)',
        description: 'بث طوارئ عاجل عند إطلاق نداء استغاثة SOS أثناء رحلة نشطة'
      },
      'sos:alert:updated': {
        direction: 'Server -> Room (admin:sos & user:<reporterId>)',
        description: 'بث تحديث حالة البلاغ بعد حفظ القرار الإداري'
      },
      'notification:new': {
        direction: 'Server -> Room (user:<userId>)',
        description: 'بث إشعار فوري جديد للمستخدم (مثل استبدال مكافأة ولاء أو تنبيه إداري)'
      }
    }
  }
};

module.exports = openApiSpec;

