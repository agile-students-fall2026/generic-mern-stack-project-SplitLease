const jwt = require("jsonwebtoken");

const TOKEN_LIFETIME = "7d";

// Signs a JSON Web Token for a logged-in user. The secret comes from JWT_SECRET in .env.
const signToken = (user) => {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }

  return jwt.sign({ id: user.id, email: user.email }, secret, {
    expiresIn: TOKEN_LIFETIME,
  });
};

module.exports = { signToken };
