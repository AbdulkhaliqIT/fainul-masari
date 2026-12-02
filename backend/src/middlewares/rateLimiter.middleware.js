const AppError = require('../utils/AppError');

/**
 * مصنع وسطاء تحديد معدل الطلبات (In-Memory Rate Limiter) لحماية المسارات الحساسة
 * @param {{ windowMs?: number, max?: number, message?: string }} [options]
 */
const createRateLimiter = ({
  windowMs = 15 * 60 * 1000,
  max = 100,
  message = 'تم تجاوز الحد المسموح من الطلبات، يرجى المحاولة لاحقاً'
} = {}) => {
  const hits = new Map();

  // تنظيف دوري للسجلات المنتهية حتى لا تتراكم في الذاكرة
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) {
        hits.delete(key);
      }
    }
  }, windowMs);
  cleanupTimer.unref();

  return (req, res, next) => {
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    let entry = hits.get(key);

    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;

    const remaining = Math.max(0, max - entry.count);
    const resetSeconds = Math.ceil((entry.resetAt - now) / 1000);

    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(resetSeconds));

    if (entry.count > max) {
      res.setHeader('Retry-After', String(resetSeconds));
      return next(new AppError(message, 429, 'RATE_LIMIT_EXCEEDED'));
    }

    return next();
  };
};

module.exports = {
  createRateLimiter
};

