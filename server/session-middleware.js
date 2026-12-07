const expressSession = require('express-session');
const connectPgSimple = require('connect-pg-simple');
const db = require('./database');

const PgStore = connectPgSimple(expressSession);

// Sessions live in the "session" table in Postgres (see schema.sql), sharing
// the app's connection pool. The table is created on startup if it is missing,
// and expired sessions are pruned automatically.
const sessionMiddleware = expressSession({
  cookie: {
    sameSite: true,
    httpOnly: process.env.NODE_ENV === 'production',
    maxAge: parseInt(process.env.SESSION_EXPIRY, 10),
  },
  resave: false,
  rolling: true,
  store: new PgStore({
    pool: db,
    tableName: 'session',
    createTableIfMissing: true,
    ttl: 28800,
  }),
  saveUninitialized: false,
  secret: process.env.SESSION_SECRET,
});

module.exports = sessionMiddleware;
