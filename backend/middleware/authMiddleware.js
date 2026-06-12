const { supabaseAdmin } = require('../config/supabaseAdmin');
const redis = require('../config/redis');

exports.protect = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: 'Unauthorized. No token provided.' });
  }

  try {
    // Check if token is blacklisted (logged out)
    const isBlacklisted = await redis.exists(`blacklist:${token}`);
    if (isBlacklisted) {
      return res.status(401).json({ message: 'Unauthorized. Token has been revoked.' });
    }

    // Check Redis cache first
    const cached = await redis.get(`auth:${token}`);
    if (cached) {
      req.user = JSON.parse(cached);
      return next();
    }

    // Cache miss — ask Supabase
    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);

    if (error || !user) {
      return res.status(401).json({ message: 'Unauthorized. Invalid or expired token.' });
    }

    // Cache for 5 minutes
    await redis.set(`auth:${token}`, JSON.stringify(user), 'EX', 300);

    req.user = user;
    next();

  } catch (err) {
    console.error('[protect]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};