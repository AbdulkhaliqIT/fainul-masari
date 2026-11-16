const bcrypt = require('bcryptjs');
const env = require('../config/env');

/**
 * تشفير كلمة المرور باستخدام Bcrypt (متوافق مع تجزئة pgcrypto $2a$10$ في قاعدة البيانات)
 * @param {string} plainPassword
 * @returns {Promise<string>}
 */
const hashPassword = async (plainPassword) => {
  return bcrypt.hash(plainPassword, env.bcryptSaltRounds);
};

/**
 * التحقق من تطابق كلمة المرور النصية مع التجزئة المخزنة في users.password_hash
 * @param {string} plainPassword
 * @param {string} passwordHash
 * @returns {Promise<boolean>}
 */
const verifyPassword = async (plainPassword, passwordHash) => {
  if (typeof plainPassword !== 'string' || typeof passwordHash !== 'string' || !passwordHash) {
    return false;
  }
  return bcrypt.compare(plainPassword, passwordHash);
};

module.exports = {
  hashPassword,
  verifyPassword
};

