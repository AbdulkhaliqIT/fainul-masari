const { authorizeRoles, requirePermission } = require('./auth.middleware');

module.exports = {
  authorizeRoles,
  requirePermission
};

