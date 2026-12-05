const express = require('express');
const openApiSpec = require('../docs/openapi.spec');

const docsRouter = express.Router();

/**
 * 1. GET /api/v1/openapi.json — إرجاع مواصفة OpenAPI 3.0.3 بصيغة JSON
 */
docsRouter.get('/openapi.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.status(200).json(openApiSpec);
});

/**
 * 2. GET /api/v1/docs — واجهة التوثيق التفاعلي الكاملة (Swagger UI + Socket.IO Reference)
 */
docsRouter.get('/docs', (req, res) => {
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self' https://unpkg.com; style-src 'self' 'unsafe-inline' https://unpkg.com; script-src 'self' 'unsafe-inline' https://unpkg.com; img-src 'self' data: https:;"
  );
  res.setHeader('Content-Type', 'text/html; charset=utf-8');

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${openApiSpec.info.title} — OpenAPI 3.0.3 & Swagger UI</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.18.2/swagger-ui.css" />
  <style>
    body {
      margin: 0;
      padding: 0;
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      background: #f8fafc;
      color: #0f172a;
    }
    .masari-header {
      background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%);
      color: #ffffff;
      padding: 20px 32px;
      border-bottom: 3px solid #38bdf8;
    }
    .masari-header h1 {
      margin: 0 0 8px 0;
      font-size: 22px;
    }
    .masari-header p {
      margin: 0;
      font-size: 14px;
      opacity: 0.9;
    }
    .masari-badges {
      margin-top: 12px;
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }
    .badge {
      background: rgba(255, 255, 255, 0.15);
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
    }
    #swagger-ui {
      direction: ltr;
      max-width: 1280px;
      margin: 0 auto;
      padding: 16px;
    }
  </style>
</head>
<body>
  <header class="masari-header">
    <h1>${openApiSpec.info.title}</h1>
    <p>${openApiSpec.info.description}</p>
    <div class="masari-badges">
      <span class="badge">OpenAPI ${openApiSpec.openapi}</span>
      <span class="badge">PostgreSQL 18.3 (26 Tables)</span>
      <span class="badge">RBAC (7 Roles / 41 Permissions)</span>
      <span class="badge">Socket.IO Real-Time Tracking</span>
      <a href="/api/v1/openapi.json" style="color:#38bdf8;font-size:12px;align-self:center;text-decoration:underline;">تحميل openapi.json</a>
    </div>
  </header>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5.18.2/swagger-ui-bundle.js"></script>
  <script>
    window.onload = function () {
      window.ui = SwaggerUIBundle({
        url: '/api/v1/openapi.json',
        dom_id: '#swagger-ui',
        deepLinking: true,
        persistAuthorization: true,
        filter: true
      });
    };
  </script>
</body>
</html>`;

  return res.status(200).send(html);
});

module.exports = docsRouter;

