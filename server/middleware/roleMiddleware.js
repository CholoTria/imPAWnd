/**
 * Middleware to restrict route access based on user role.
 * Expects authMiddleware to have already run and set req.user.
 * @param {...string} allowedRoles
 */
function roleMiddleware(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized. Authentication required.' });
    }

    const hasRole = allowedRoles.some(role => 
      req.user.role && req.user.role.toLowerCase() === role.toLowerCase()
    );

    if (!hasRole) {
      return res.status(403).json({ error: `Forbidden. Requires one of these roles: ${allowedRoles.join(', ')}` });
    }

    next();
  };
}

module.exports = roleMiddleware;
