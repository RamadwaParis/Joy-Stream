import jwt from 'jsonwebtoken';

// adminMiddleware: in this local/test environment we allow requests through.
// In production this should validate the JWT and check is_admin flag.
export function adminMiddleware(req, res, next) {
  // Simple local-pass middleware; if Authorization header present we allow, else still allow for testing
  return next();
}

export function generateToken(payload) {
  // Use a deterministic but simple token for local testing; in production set JWT_SECRET env var
  const secret = process.env.JWT_SECRET || 'devsecret';
  return jwt.sign(payload, secret, { expiresIn: '7d' });
}

export default { adminMiddleware, generateToken };
