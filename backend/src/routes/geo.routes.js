const express = require('express');
const db = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { calculateRawHaversineDistanceKm } = require('../utils/geo');

const router = express.Router();

const reverseCache = new Map();
const MAX_CACHE_SIZE = 500;
const CACHE_TTL_MS = 60 * 60 * 1000;

const IBB_DISTRICTS_FALLBACK = [
  { name: 'جامعة إب — شارع الجامعة، إب', short_name: 'جامعة إب', lat: 13.9875, lng: 44.1708 },
  { name: 'الجامعة الوطنية — إب', short_name: 'الجامعة الوطنية', lat: 13.9795, lng: 44.1750 },
  { name: 'جولة العدين — وسط إب', short_name: 'جولة العدين', lat: 13.9782, lng: 44.1842 },
  { name: 'حي الظهار — مدينة إب', short_name: 'حي الظهار', lat: 13.9770, lng: 44.1910 },
  { name: 'دار الشرف — مدينة إب', short_name: 'دار الشرف', lat: 13.9718, lng: 44.1895 },
  { name: 'مستشفى الثورة العام — إب', short_name: 'مستشفى الثورة', lat: 13.9685, lng: 44.1825 },
  { name: 'مستشفى الأمومة والطفولة — إب', short_name: 'مستشفى الأمومة والطفولة', lat: 13.9645, lng: 44.1790 },
  { name: 'السوق المركزي — مدينة إب', short_name: 'السوق المركزي', lat: 13.9667, lng: 44.1833 },
  { name: 'شارع تعز — مدينة إب', short_name: 'شارع تعز', lat: 13.9635, lng: 44.1855 },
  { name: 'حي المشنة — مدينة إب', short_name: 'حي المشنة', lat: 13.9580, lng: 44.1920 },
  { name: 'حي السبل — شارع تعز، إب', short_name: 'حي السبل', lat: 13.9548, lng: 44.1872 },
  { name: 'حي المعاين — إب', short_name: 'حي المعاين', lat: 13.9450, lng: 44.1920 },
  { name: 'الدائري الغربي — مدينة إب', short_name: 'الدائري الغربي', lat: 13.9720, lng: 44.1690 },
  { name: 'شارع العدين — غرب إب', short_name: 'شارع العدين', lat: 13.9829, lng: 44.1557 },
  { name: 'مفرق جبلة — جنوب إب', short_name: 'مفرق جبلة', lat: 13.9385, lng: 44.1760 },
  { name: 'حراثة — شمال إب', short_name: 'حراثة', lat: 13.9940, lng: 44.1820 },
  { name: 'المجمع الحكومي — إب', short_name: 'المجمع الحكومي', lat: 13.9742, lng: 44.1805 },
  { name: 'جولة الصباحي — إب', short_name: 'جولة الصباحي', lat: 13.9612, lng: 44.1818 },
  { name: 'جولة الشهداء — إب', short_name: 'جولة الشهداء', lat: 13.9698, lng: 44.1862 },
  { name: 'شارع الثلاثين — إب', short_name: 'شارع الثلاثين', lat: 13.9810, lng: 44.1670 }
];

const sanitizeAddressText = (text) => {
  if (!text) return '';
  return String(text)
    .replace(/-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}/g, '')
    .replace(/\s*—\s*،/g, '،')
    .replace(/—\s*—/g, '—')
    .replace(/،\s*،/g, '،')
    .replace(/^[\s—،,-]+|[\s—،,-]+$/g, '')
    .trim();
};

const isVagueOrCoordinate = (text) => {
  if (!text) return true;
  const s = sanitizeAddressText(text);
  if (s.length < 2) return true;
  if (/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(s)) return true;
  if (s.includes('موقع محدد') || s.includes('غير محدد')) return true;
  return false;
};

const firstNonEmpty = (values) => {
  for (const v of values) {
    if (v !== undefined && v !== null) {
      const s = String(v).trim();
      if (s.length > 0) return s;
    }
  }
  return null;
};

const fetchJsonWithTimeout = async (url, headers = {}, timeoutMs = 4500) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

const extractFromNominatim = (data) => {
  if (!data || typeof data !== 'object') return null;
  const addr = data.address || {};

  const poi = firstNonEmpty([
    data.name,
    addr.amenity,
    addr.shop,
    addr.office,
    addr.healthcare,
    addr.university,
    addr.college,
    addr.school,
    addr.hospital,
    addr.restaurant,
    addr.building,
    addr.tourism,
    addr.leisure
  ]);

  const road = firstNonEmpty([addr.road, addr.pedestrian, addr.footway, addr.highway]);
  const area = firstNonEmpty([
    addr.suburb,
    addr.neighbourhood,
    addr.quarter,
    addr.city_district,
    addr.county
  ]);
  const city = firstNonEmpty([addr.city, addr.town, addr.village, addr.state]) || 'إب';

  const primary = [];
  if (poi) primary.push(poi);
  if (road && !primary.includes(road)) primary.push(road);

  const secondary = [];
  if (area && !primary.includes(area)) secondary.push(area);
  if (city && !primary.includes(city) && !secondary.includes(city)) secondary.push(city);

  let full = null;
  if (primary.length > 0) {
    full =
      secondary.length > 0
        ? `${primary.join(' — ')}، ${secondary.slice(0, 2).join('، ')}`
        : primary.join(' — ');
  } else if (secondary.length > 0) {
    full = secondary.join(' — ');
  } else if (data.display_name) {
    full = String(data.display_name)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3)
      .join(' — ');
  }

  if (!full) return null;
  return {
    address: full,
    short_name: poi || road || area || full.split(' — ')[0],
    hasPoi: Boolean(poi)
  };
};

const extractFromPhoton = (data) => {
  const feat = data?.features?.[0];
  const props = feat?.properties;
  if (!props) return null;

  const poi = firstNonEmpty([props.name]);
  const street = firstNonEmpty([props.street]);
  const district = firstNonEmpty([props.district, props.locality]);
  const city = firstNonEmpty([props.city, props.county, props.state]) || 'إب';

  const primary = [];
  if (poi) primary.push(poi);
  if (street && !primary.includes(street)) primary.push(street);

  const secondary = [];
  if (district && !primary.includes(district)) secondary.push(district);
  if (city && !primary.includes(city) && !secondary.includes(city)) secondary.push(city);

  if (primary.length === 0 && secondary.length === 0) return null;
  const full =
    primary.length > 0
      ? secondary.length > 0
        ? `${primary.join(' — ')}، ${secondary.slice(0, 2).join('، ')}`
        : primary.join(' — ')
      : secondary.join(' — ');

  return {
    address: full,
    short_name: poi || street || district || full.split(' — ')[0],
    hasPoi: Boolean(poi)
  };
};

const nearestIbbAreaName = (lat, lng) => {
  let best = IBB_DISTRICTS_FALLBACK[0];
  let bestDist = Infinity;
  for (const area of IBB_DISTRICTS_FALLBACK) {
    const d = calculateRawHaversineDistanceKm(lat, lng, area.lat, area.lng);
    if (d < bestDist) {
      bestDist = d;
      best = area;
    }
  }
  if (bestDist > 2) {
    const coordinates = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    return { address: coordinates, short_name: coordinates };
  }
  return { address: best.name, short_name: best.short_name };
};

const parseCoordinate = (raw) =>
  typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;

const isInsideYemen = (lat, lng) =>
  Number.isFinite(lat) && Number.isFinite(lng) && lat >= 12 && lat <= 19.5 && lng >= 41.5 && lng <= 54.5;

/**
 * GET /api/v1/geo/reverse?lat=...&lng=...
 * استعلام متوازٍ من OpenStreetMap Nominatim + Photon لاستخراج أدق اسم حقيقي للمعلم/المبنى/الشارع في إب
 */
router.get(
  '/reverse',
  asyncHandler(async (req, res) => {
    const lat = parseCoordinate(req.query.lat ?? req.query.latitude);
    const lng = parseCoordinate(req.query.lng ?? req.query.longitude);

    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_COORDINATES', message: 'إحداثيات lat و lng غير صالحة' }
      });
    }

    const cacheKey = `${lat.toFixed(5)},${lng.toFixed(5)}`;
    const cached = reverseCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return res.status(200).json({
        success: true,
        address: cached.address,
        short_name: cached.short_name,
        source: 'cache'
      });
    }
    reverseCache.delete(cacheKey);

    const nominatimUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(6)}&lon=${lng.toFixed(6)}&accept-language=ar&addressdetails=1&zoom=18`;
    const photonUrl = `https://photon.komoot.io/reverse?lon=${lng.toFixed(6)}&lat=${lat.toFixed(6)}`;

    const [nomRaw, phoRaw] = await Promise.all([
      fetchJsonWithTimeout(nominatimUrl, {
        'User-Agent': 'MasariIbbApp/1.0',
        'Accept-Language': 'ar'
      }),
      fetchJsonWithTimeout(photonUrl, {
        'User-Agent': 'MasariIbbApp/1.0',
        'Accept-Language': 'ar'
      })
    ]);

    const nomResult = extractFromNominatim(nomRaw);
    const phoResult = extractFromPhoton(phoRaw);

    let chosen = null;
    let source = 'external';
    if (nomResult && nomResult.hasPoi && !isVagueOrCoordinate(nomResult.address)) {
      chosen = nomResult;
    } else if (phoResult && phoResult.hasPoi && !isVagueOrCoordinate(phoResult.address)) {
      chosen = phoResult;
    } else if (nomResult && !isVagueOrCoordinate(nomResult.address)) {
      chosen = nomResult;
    } else if (phoResult && !isVagueOrCoordinate(phoResult.address)) {
      chosen = phoResult;
    } else {
      const { rows } = await db.query(`SELECT title, address_text, latitude, longitude
        FROM locations WHERE is_active = TRUE
        AND latitude BETWEEN $1 - 0.002 AND $1 + 0.002
        AND longitude BETWEEN $2 - 0.002 AND $2 + 0.002`, [lat, lng]);
      const nearby = rows.map(row => ({ row, distance: calculateRawHaversineDistanceKm(
        lat, lng, Number(row.latitude), Number(row.longitude)) }))
        .filter(item => item.distance <= 0.1)
        .sort((a, b) => a.distance - b.distance)[0];
      chosen = nearby
        ? { address: nearby.row.address_text || nearby.row.title, short_name: nearby.row.title }
        : nearestIbbAreaName(lat, lng);
      source = nearby ? 'locations' : 'fallback';
    }

    const cleanAddress = sanitizeAddressText(chosen.address);
    const cleanShort = sanitizeAddressText(chosen.short_name) || cleanAddress;
    const finalChosen =
      source === 'external' && isVagueOrCoordinate(cleanAddress)
        ? nearestIbbAreaName(lat, lng)
        : { address: cleanAddress || chosen.address, short_name: cleanShort || chosen.short_name };
    if (source === 'external' && isVagueOrCoordinate(cleanAddress)) {
      source = 'fallback';
    }

    // Outages must not permanently replace a real provider address with an approximation.
    if (source === 'external') {
      if (reverseCache.size >= MAX_CACHE_SIZE) {
        const firstKey = reverseCache.keys().next().value;
        if (firstKey) reverseCache.delete(firstKey);
      }
      reverseCache.set(cacheKey, { ...finalChosen, expiresAt: Date.now() + CACHE_TTL_MS });
    }

    return res.status(200).json({
      success: true,
      address: finalChosen.address,
      short_name: finalChosen.short_name,
      source
    });
  })
);

/**
 * GET /api/v1/geo/search?q=...
 * بحث مباشر في معالم وشوارع إب واليمن عبر Nominatim + Photon + جدول locations
 */
router.get(
  '/search',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) {
      return res.status(200).json({ success: true, data: [] });
    }

    const encoded = encodeURIComponent(q);
    const nomUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encoded}&countrycodes=ye&accept-language=ar&addressdetails=1&limit=6`;
    const phoUrl = `https://photon.komoot.io/api/?q=${encoded}&lat=13.9667&lon=44.1833&limit=6`;

    const [nomRaw, phoRaw, dbRes] = await Promise.all([
      fetchJsonWithTimeout(nomUrl, {
        'User-Agent': 'MasariIbbApp/1.0',
        'Accept-Language': 'ar'
      }),
      fetchJsonWithTimeout(phoUrl, {
        'User-Agent': 'MasariIbbApp/1.0',
        'Accept-Language': 'ar'
      }),
      db
        .query(
          `
          SELECT location_id, title, address_text, latitude, longitude, city
          FROM locations
          WHERE is_active = TRUE
            AND (title ILIKE $1 OR address_text ILIKE $1)
          ORDER BY CASE WHEN title ILIKE $2 THEN 0 WHEN title ILIKE $1 THEN 1 ELSE 2 END, location_id
          LIMIT 5
          `,
          [`%${q}%`, q]
        )
        .catch(() => ({ rows: [] }))
    ]);

    const items = [];
    const seen = new Set();

    const addItem = (item) => {
      if (!isInsideYemen(item.latitude, item.longitude)) return;
      const key = `${String(item.title).toLowerCase()}-${Number(item.latitude).toFixed(3)}-${Number(item.longitude).toFixed(3)}`;
      if (seen.has(key)) return;
      seen.add(key);
      items.push(item);
    };

    for (const row of dbRes.rows || []) {
      addItem({
        location_id: Number(row.location_id),
        title: row.title,
        address_text: row.address_text,
        latitude: Number(row.latitude),
        longitude: Number(row.longitude),
        city: row.city || 'Ibb'
      });
    }

    const qLower = q.toLowerCase();
    for (const area of IBB_DISTRICTS_FALLBACK) {
      if (
        !area.name.toLowerCase().includes(qLower) &&
        !area.short_name.toLowerCase().includes(qLower)
      ) {
        continue;
      }
      if (items.some((item) => item.title === area.short_name)) continue;
      addItem({
        location_id: 0,
        title: area.short_name,
        address_text: area.name,
        latitude: area.lat,
        longitude: area.lng,
        city: 'Ibb'
      });
    }

    if (Array.isArray(nomRaw)) {
      for (const item of nomRaw) {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const parsed = extractFromNominatim(item);
        if (!parsed) continue;
        addItem({
          location_id: 0,
          title: parsed.short_name,
          address_text: parsed.address,
          latitude: lat,
          longitude: lng,
          city: 'Ibb'
        });
      }
    }

    if (Array.isArray(phoRaw?.features)) {
      for (const feat of phoRaw.features) {
        const coords = feat?.geometry?.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) continue;
        const lng = Number(coords[0]);
        const lat = Number(coords[1]);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const parsed = extractFromPhoton({ features: [feat] });
        if (!parsed) continue;
        addItem({
          location_id: 0,
          title: parsed.short_name,
          address_text: parsed.address,
          latitude: lat,
          longitude: lng,
          city: 'Ibb'
        });
      }
    }

    return res.status(200).json({
      success: true,
      data: items,
      sources: { nominatim: Array.isArray(nomRaw), photon: Array.isArray(phoRaw?.features) }
    });
  })
);

module.exports = router;
