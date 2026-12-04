const ChildProfile = require('../models/ChildProfile');

/**
 * Verifies that the requested child profile belongs to the authenticated guardian.
 */
function requireOwnedChild(paramName = 'id') {
  return async (req, res, next) => {
    const child = await ChildProfile.findByIdForGuardian(req.params[paramName], req.guardianId);
    if (!child) {
      return res.status(404).json({ message: 'Child profile not found' });
    }
    req.childProfile = child;
    return next();
  };
}

module.exports = { requireOwnedChild };
