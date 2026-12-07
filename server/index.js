require('dotenv/config');
const express = require('express');
const path = require('path');
const cors = require('cors');
const moment = require('moment');
const multer = require('multer');
const fetch = require('node-fetch');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const youtubeSearch = require('./youtube-search');
const Discogs = require('disconnect').Client;
const db = require('./database');
const ClientError = require('./client-error');
const staticMiddleware = require('./static-middleware');
const sessionMiddleware = require('./session-middleware');
const app = express();
const http = require('http');
const server = http.createServer(app);
const { Server } = require('socket.io');
const discogsDB = new Discogs().database();

// Maps a unique-violation (23505) from the "users" table to the form field
// the client should flag. "unique_email_lower" is the case-insensitive index
// on LOWER("email"), so "Foo@x.com" and "foo@x.com" count as the same address.
const duplicateFieldByConstraint = {
  unique_name: 'name',
  unique_username: 'username',
  unique_email: 'email',
  unique_email_lower: 'email',
};

function duplicateField(err) {
  return duplicateFieldByConstraint[err.constraint] || 'unknown';
}

// The same password rules the reset and sign-up pages show (the special
// characters match their /[!@#$%^&*()]/ check). Returns the first rule the
// password breaks, or null if it passes.
const MIN_PASSWORD_LENGTH = 9;

function passwordRequirementError(password) {
  if (typeof password !== 'string' || !password) {
    return 'A new password is required.';
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Your password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
  }
  if (!/[A-Z]/.test(password)) {
    return 'Your password must contain at least 1 capital letter.';
  }
  if (!/\d/.test(password)) {
    return 'Your password must contain at least 1 digit.';
  }
  if (!/[!@#$%^&*()]/.test(password)) {
    return 'Your password must contain at least 1 special character.';
  }
  return null;
}

app.use(cors());
app.use(staticMiddleware);
app.use(sessionMiddleware);
app.use(express.json());

const io = new Server(server);

const storage = multer.diskStorage({
  destination: './server/public/images/profileImages',
  filename: function (req, file, cb) {
    cb(
      null,
      path.basename(file.originalname, path.extname(file.originalname)) +
        '-' +
        Date.now() +
        path.extname(file.originalname)
    );
  },
});

const upload = multer({
  storage,
});

app.get('/api/users', (req, res, next) => {
  const sql = `
    SELECT "userId",
           "name",
           "username",
           "email",
           "zipcode",
           "createdAt"
      FROM "users";
  `;
  db.query(sql)
    .then(result => res.json(result.rows))
    .catch(err => next(err));
});

app.get('/api/auth', (req, res, next) => {
  if (!req.session.userId) return res.json({ user: null });
  const sql = `
    SELECT "userId", "name", "username", "email", "zipcode", "phone", "profileImage", "genre1", "genre2", "genre3"
      FROM "users"
     WHERE "userId" = $1;`;
  db.query(sql, [req.session.userId])
    .then(result => {
      const user = result.rows[0];
      res.json({ user });
    })
    .catch(err => next(err));
});

app.get('/api/profile/:userId', (req, res, next) => {
  const { userId } = req.params;
  if (typeof userId === 'undefined') {
    throw new ClientError('The userId is required.', 400);
  } else {
    const sql = `
      SELECT "userId", "name", "username", "email", "zipcode", "phone", "profileImage", "genre1", "genre2", "genre3"
        FROM "users"
       WHERE "userId" = $1;
    `;
    db.query(sql, [userId])
      .then(result => {
        const profile = result.rows;
        res.status(200).send({
          userId: profile[0].userId,
          name: profile[0].name,
          username: profile[0].username,
          email: profile[0].email,
          zipcode: profile[0].zipcode,
          phone: profile[0].phone,
          profileImage: profile[0].profileImage,
          genre1: profile[0].genre1,
          genre2: profile[0].genre2,
          genre3: profile[0].genre3,
        });
      })
      .catch(err => next(err));
  }
});

app.get('/api/posts', (req, res, next) => {
  const sql = `
    SELECT "p"."postId",
           "p"."userId",
           "p"."subject",
           "p"."content",
           "p"."datePosted",
           "u"."username"
      FROM "posts" AS "p"
      JOIN "users" AS "u" USING ("userId")
     ORDER BY "postId" DESC;
  `;
  db.query(sql)
    .then(result => res.json(result.rows))
    .catch(err => next(err));
});

app.get('/api/concerts/:location', (req, res, next) => {
  const location = req.params.location.trim();
  const ticketMasterApiKey = process.env.ticketMasterAPI_KEY;
  const metalClassificationId = 'KnvZfZ7vAvt';
  const zipPattern = /^\d{5}(?:[-\s]\d{4})?$/;
  const cityPattern =
    /^([A-Za-z][A-Za-z .'-]*[A-Za-z.])(?:\s*,\s*([A-Za-z]{2}))?$/;
  const params = new URLSearchParams({
    apikey: ticketMasterApiKey,
    classificationId: metalClassificationId,
    countryCode: 'US',
  });
  if (zipPattern.test(location)) {
    params.set('postalCode', location.slice(0, 5));
  } else {
    const cityMatch = location.match(cityPattern);
    if (!cityMatch) {
      return res
        .status(400)
        .json({ error: 'Enter a valid US zip code or city name' });
    }
    params.set('city', cityMatch[1].trim());
    if (cityMatch[2]) params.set('stateCode', cityMatch[2].toUpperCase());
  }
  const ticketMasterUrl = `https://app.ticketmaster.com/discovery/v2/events.json?${params.toString()}`;
  fetch(ticketMasterUrl)
    .then(response => response.json())
    .then(results => {
      if (
        !results ||
        typeof results._embedded === 'undefined' ||
        !Array.isArray(results._embedded.events)
      ) {
        return res.status(404).json({ error: 'No events found' });
      }
      const parsedEvents = results._embedded.events.map(obj => {
        const venues =
          (obj._embedded && obj._embedded.venues && obj._embedded.venues[0]) ||
          {};
        const city = venues.city ? venues.city.name : '';
        const state = venues.state ? venues.state.stateCode : '';
        return {
          name: obj.name,
          date: obj.dates && obj.dates.start ? obj.dates.start.localDate : '',
          venues: venues.name || '',
          url: obj.url,
          location: [city, state].filter(Boolean).join(', '),
          long: venues.location ? venues.location.longitude : null,
          lat: venues.location ? venues.location.latitude : null,
          image:
            Array.isArray(obj.images) && obj.images.length > 0
              ? obj.images[0].url
              : '',
          genre:
            Array.isArray(obj.classifications) &&
            obj.classifications[0] &&
            obj.classifications[0].genre
              ? obj.classifications[0].genre.name
              : '',
        };
      });
      return res.status(200).json(parsedEvents);
    })
    .catch(err => next(err));
});

// In-memory caches so repeated searches for the same band don't hit Discogs
// again - Discogs rate limits aggressively and returns "You are making
// requests too quickly." once the burst limit is passed.
const bandCache = new Map();
const discogsCache = new Map();

app.get('/api/bands/:band', async (req, res, next) => {
  const { band } = req.params;
  const cacheKey = band.trim().toLowerCase();
  if (bandCache.has(cacheKey)) {
    return res.status(200).json(bandCache.get(cacheKey));
  }
  try {
    const query = encodeURIComponent(band.trim());
    const apiKey = process.env.DISCOGS_API_KEY;
    const apiSecret = process.env.DISCOGS_API_SECRET;
    const response = await fetch(
      `https://api.discogs.com/database/search?type=artist&q=${query}`,
      {
        method: 'GET',
        headers: {
          'User-Agent': 'Metalink/1.0',
          Authorization: `Discogs key=${apiKey}, secret=${apiSecret}`,
        },
      }
    );
    if (response.status === 429) {
      return res.status(429).json({
        error:
          'Discogs is rate limiting us. Please wait a few seconds and try again.',
      });
    }
    const result = await response.json();
    if (
      !result ||
      !Array.isArray(result.results) ||
      result.results.length === 0
    ) {
      return res.status(404).json({ error: 'No band found with that name.' });
    }
    const artist = result.results[0];
    // Discogs returns a transparent spacer.gif for artists with no photo.
    const image =
      artist.cover_image && !artist.cover_image.includes('spacer')
        ? artist.cover_image
        : null;
    const payload = { band: artist.title, image, id: artist.id };
    bandCache.set(cacheKey, payload);
    res.status(200).json(payload);
  } catch (err) {
    next(err);
  }
});

app.get('/api/discogs/:id', (req, res, next) => {
  const { id } = req.params;
  if (discogsCache.has(id)) {
    return res.status(200).json(discogsCache.get(id));
  }
  discogsDB.getArtist(id, (err, data) => {
    if (data) {
      const payload = { profile: data.profile };
      discogsCache.set(id, payload);
      res.status(200).json(payload);
    } else if (
      err &&
      (err.statusCode === 429 || /too quickly/i.test(err.message || ''))
    ) {
      next(
        new ClientError(
          'Discogs is rate limiting us. Please wait a few seconds and try again.',
          429
        )
      );
    } else {
      next(err);
    }
  });
});

app.get('/api/chat', (req, res, next) => {
  const sql = `
    SELECT "username", "message", "timeSent"
      FROM "chat";
  `;
  db.query(sql)
    .then(result => {
      if (result.rows.length === 0) {
        res.status(401).json({
          message: 'No chat messages found.',
        });
      } else {
        res.status(200).json(result.rows);
      }
    })
    .catch(err => next(err));
});

app.get('/api/videos/:term', (req, res, next) => {
  const { term } = req.params;
  if (!term || !term.trim()) {
    throw new ClientError('A search query is required.', 400);
  }
  youtubeSearch(term, { maxResults: 10 })
    .then(results => res.status(200).json(results))
    .catch(err => {
      console.error(err);
      next(
        new ClientError(
          'Unable to fetch videos from YouTube right now. Please try again later.',
          502
        )
      );
    });
});

app.get('/api/reset', (req, res, next) => {
  const { resetPasswordToken } = req.query;
  const value = [resetPasswordToken];
  const sql = `
    SELECT "username"
      FROM "users"
     WHERE "resetPasswordToken" = $1
       AND TO_TIMESTAMP("resetPasswordExpires", 'YYYY-MM-DD HH24:MI:SS') > NOW();
  `;
  db.query(sql, value)
    .then(result => {
      if (result.rows.length === 0) {
        res.json('The password reset link is invalid or has expired.');
      } else {
        res.status(200).send({
          username: result.rows[0].username,
          message: 'The password reset link is valid.',
        });
      }
    })
    .catch(err => next(err));
});

app.delete('/api/posts/:postId', (req, res, next) => {
  const { postId } = req.params;
  if (!parseInt(postId, 10) || parseInt(postId) < 0) {
    throw new ClientError('The postId must be a positive integer', 400);
  }
  const params = [postId];
  const sql = `
    DELETE FROM "posts"
     WHERE "postId" = $1
    RETURNING *;
  `;
  db.query(sql, params)
    .then(result => {
      const post = result.rows[0];
      if (!post) {
        res.status(404).json({
          error: `Cannot find post with postId ${postId}.`,
        });
      } else {
        res.status(204).json(post);
      }
    })
    .catch(err => next(err));
});

app.post('/api/posts', (req, res, next) => {
  const values = [req.body.subject, req.body.content, req.session.userId];
  const sql = `
    INSERT INTO "posts" ("subject", "content", "userId")
    VALUES ($1, $2, $3)
    RETURNING *
  `;
  db.query(sql, values)
    .then(response => {
      res.status(201).json(response.rows);
    })
    .catch(err => next(err));
});

app.post(
  '/api/profileImage',
  upload.single('profileImage'),
  (req, res, next) => {
    if (!req.file) {
      throw new ClientError('File not received!', 400);
    } else {
      const sql = `
      UPDATE "users"
         SET "profileImage" = $1
       WHERE "userId" = $2
      RETURNING *;
    `;
      db.query(sql, [
        '/images/profileImages/' + req.file.filename,
        req.session.userId,
      ])
        .then(result => {
          const profileImage = result.rows;
          if (!profileImage) {
            res.status(404).json({
              error: 'Cannot find user with that userId.',
            });
          } else {
            res.status(200).send(`/images/profileImages/${req.file.filename}`);
          }
        })
        .catch(err => next(err));
    }
  }
);

app.post('/api/signup', (req, res, next) => {
  const {
    fullname,
    password,
    username,
    email,
    zipcode,
    phone,
    genre1,
    genre2,
    genre3,
  } = req.body;
  bcrypt.hash(password, 12, (err, hash) => {
    if (err) {
      next(err);
    } else {
      const sql = `
        INSERT INTO "users" ("name", "password", "username", "email", "zipcode", "phone", "genre1", "genre2", "genre3")
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING *;
      `;
      const values = [
        fullname,
        hash,
        username,
        email,
        zipcode,
        phone,
        genre1,
        genre2,
        genre3,
      ];
      db.query(sql, values)
        .then(result => {
          res.status(201).json(result.rows[0]);
        })
        .catch(err => {
          if (err.code === '23505') {
            const constraintToField = {
              unique_name: 'name',
              unique_username: 'username',
              unique_email: 'email',
            };
            const field = constraintToField[err.constraint] || 'unknown';
            res.status(400).json({ error: 'duplicate', field });
          } else {
            next(err);
          }
        });
    }
  });
});

app.post('/api/login', (req, res, next) => {
  const { username, password } = req.body;
  const sql = `
    SELECT "userId", "password"
    FROM "users"
    WHERE "username" = $1;
  `;
  // Kept as one promise chain (bcrypt.compare's promise form) so every
  // ClientError thrown here reaches next(); a throw inside a plain callback
  // would escape Express and crash the server.
  db.query(sql, [username])
    .then(result => {
      if (result.rows.length === 0) {
        throw new ClientError('No user found with that username.', 401);
      }
      const { userId, password: hash } = result.rows[0];
      return bcrypt.compare(password, hash).then(matches => {
        if (!matches) {
          throw new ClientError('You entered an incorrect password.', 401);
        }
        req.session.userId = userId;
        res.status(200).json(userId);
      });
    })
    .catch(err => next(err));
});

app.post('/api/email', (req, res, next) => {
  const { email } = req.body;
  if (!email) {
    throw new ClientError('E-mail address is required.', 400);
  } else {
    const sql = `
      SELECT "username"
        FROM "users"
       WHERE "email" = $1;
    `;
    const value = [email];
    db.query(sql, value)
      .then(result => {
        if (result.rows.length === 0) {
          res.status(404).json({
            message: 'That e-mail address was not found.',
          });
        } else {
          const token = crypto.randomBytes(20).toString('hex');
          const updateSQL = `
            UPDATE "users"
               SET "resetPasswordToken" = $1, "resetPasswordExpires" = NOW() + INTERVAL '1 hour'
             WHERE "username" = $2;
          `;
          const updateValues = [token, result.rows[0].username];
          db.query(updateSQL, updateValues)
            .then(updateResult => {
              const transporter = nodemailer.createTransport({
                host: 'smtp.gmail.com',
                port: 587,
                auth: {
                  type: 'login',
                  user: `${process.env.EMAIL_ADDRESS}`,
                  pass: `${process.env.EMAIL_PASSWORD}`,
                },
              });
              const mailOptions = {
                from: 'metalink.noreply@gmail.com',
                to: `${email}`,
                subject: "Metalink: Here's Your Link to Reset Your Password",
                text:
                  'You are receiving this e-mail because you (or someone else) has requested a password reset.\n\n' +
                  'Please click on the following link, or paste the link into your browser to complete the process.\n\n' +
                  'You have 1 hour from the time this e-mail was sent to do so, then the link will expire.\n\n' +
                  `Here's the link: https://metalink.keith-tachibana.com/reset/${token}\n\n` +
                  'If you did not request this, please ignore this e-mail and your password will remain unchanged.\n\n' +
                  'Thank you for using Metalink!\n',
              };
              transporter.sendMail(mailOptions, (error, response) => {
                if (error) {
                  console.error(error.message);
                  // Pass to the error middleware: a throw inside this async
                  // callback would escape Express and crash the server.
                  next(
                    new ClientError(
                      'Unable to send the password reset e-mail right now.',
                      502
                    )
                  );
                } else {
                  res.status(200).json({
                    message: 'Password reset e-mail sent!',
                  });
                }
              });
            })
            .catch(err => next(err));
        }
      })
      .catch(err => next(err));
  }
});

app.post('/api/logout', (req, res) => {
  const { userId } = req.session;
  if (!userId) {
    return res.status(400).json({ error: `No userId ${userId} in session` });
  } else {
    req.session.destroy(err => {
      if (err) {
        console.error(err);
      }
      return res.status(200).json({ success: `User ${userId} logged out!` });
    });
  }
});

app.put('/api/posts/:postId', (req, res, next) => {
  const { subject, content } = req.body;
  const { postId } = req.params;
  if (!parseInt(postId, 10) || parseInt(postId, 10) < 0) {
    throw new ClientError('The postId must be a positive integer.', 400);
  }
  const values = [subject, content, postId];
  const sql = `
    UPDATE "posts"
       SET "subject" = $1, "content" = $2, "dateUpdated" = default
     WHERE "postId" = $3
    RETURNING *;
  `;
  db.query(sql, values)
    .then(result => {
      const post = result.rows;
      if (!post) {
        throw new ClientError(`Cannot find post with postId ${postId}`, 404);
      } else {
        res.status(200).json(post);
      }
    })
    .catch(err => next(err));
});

app.put('/api/profile/:userId', (req, res, next) => {
  const {
    name,
    username,
    email,
    zipcode,
    phone,
    profileImage,
    genre1,
    genre2,
    genre3,
  } = req.body;
  const { userId } = req.params;
  if (!parseInt(userId, 10) || parseInt(userId) < 0) {
    throw new ClientError('The userId must be a positive integer.', 400);
  }
  const values = [
    name,
    username,
    email,
    zipcode,
    phone,
    profileImage,
    genre1,
    genre2,
    genre3,
    parseInt(userId),
  ];
  const sql = `
    UPDATE "users"
       SET "name" = $1, "username" = $2, "email" = $3, "zipcode" = $4, "phone" = $5, "profileImage" = $6, "genre1" = $7, "genre2" = $8, "genre3" = $9, "updatedAt" = default
     WHERE "userId" = $10
    RETURNING *;
  `;
  db.query(sql, values)
    .then(result => {
      const profile = result.rows;
      if (!profile) {
        throw new ClientError(`Cannot find user with userId ${userId}`, 404);
      } else {
        res.status(200).json(profile);
      }
    })
    .catch(err => {
      if (err.code === '23505') {
        res
          .status(400)
          .json({ error: 'duplicate', field: duplicateField(err) });
      } else {
        next(err);
      }
    });
});

// Completes a password reset. The account is identified only by the e-mailed
// reset token, never by a client-supplied username, and the token must still
// be unexpired. The same UPDATE clears the token, so each link works once.
app.put('/api/update', (req, res, next) => {
  const { resetPasswordToken, password } = req.body;
  if (typeof resetPasswordToken !== 'string' || !resetPasswordToken) {
    throw new ClientError(
      'The password reset link is invalid or has expired.',
      400
    );
  }
  const passwordError = passwordRequirementError(password);
  if (passwordError) {
    throw new ClientError(passwordError, 400);
  }
  const sql = `
    UPDATE "users"
    SET "password" = $1, "resetPasswordToken" = NULL, "resetPasswordExpires" = NULL
    WHERE "resetPasswordToken" = $2
    AND TO_TIMESTAMP("resetPasswordExpires", 'YYYY-MM-DD HH24:MI:SS') > NOW()
    RETURNING "userId";
  `;
  bcrypt
    .hash(password, 12)
    .then(hash => db.query(sql, [hash, resetPasswordToken]))
    .then(result => {
      if (result.rows.length === 0) {
        throw new ClientError(
          'The password reset link is invalid or has expired.',
          400
        );
      }
      res.status(200).json({
        message: 'Password successfully updated.',
      });
    })
    .catch(err => next(err));
});

app.use('/api', (req, res, next) => {
  next(new ClientError(`cannot ${req.method} ${req.originalUrl}`, 404));
});

app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  res.sendFile(path.join(__dirname, 'public', 'index.html'), err => {
    if (err) next(err);
  });
});

app.use((err, req, res, next) => {
  if (err instanceof ClientError) {
    res.status(err.status).json({ error: err.message });
  } else {
    console.error(err);
    // Respond directly: throwing here hands a non-Error object to Express's
    // final handler, which only logs "[object Object]".
    res.status(500).json({ error: 'An unexpected error occurred' });
  }
});

// Express and Socket.IO share a single HTTP server / port. They used to be
// split across PORT and CHAT_PORT, but the second listener is fragile: any
// other process on the machine holding CHAT_PORT (e.g. a service bound to
// 127.0.0.1) silently shadows it for localhost connections and the chat
// socket goes dead while the rest of the API keeps working.
server.listen(process.env.PORT, () => {
  // eslint-disable-next-line no-console
  console.log('Express + chat server listening on port', process.env.PORT);
});

const users = {};

io.on('connection', socket => {
  // eslint-disable-next-line no-console
  console.log('Socket ID:', socket.id);
  socket.join('Metalink');

  socket.on('User connected', data => {
    const { username, userId } = data;
    users[username] = socket.id;
    socket.data.username = username;
    socket.data.userId = userId;
    // eslint-disable-next-line no-console
    console.log('Users:', users);
    const population = io.of('/').sockets.size;
    io.to('Metalink').emit('Announcement', {
      socketId: socket.id,
      username,
      population,
      users: Object.keys(users),
      announcement: `${username} has joined the Metalink chat room!`,
      time: moment().format('h:mm:ss A'),
    });
  });

  socket.on('Send message', data => {
    const { username, userId } = socket.data;
    if (!username || !userId) return;
    const time = moment().format('h:mm:ss A');
    io.to('Metalink').emit('chat-message', {
      user: username,
      body: data.body,
      time,
    });
    const sql = `
      INSERT INTO "chat" ("userId", "username", "message")
      VALUES ($1, $2, $3);
    `;
    db.query(sql, [userId, username, data.body]).catch(err =>
      console.error(err)
    );
  });

  socket.on('disconnect', () => {
    if (socket.data.username) {
      delete users[socket.data.username];
      const population = io.of('/').sockets.size;
      io.to('Metalink').emit('Announcement', {
        population,
        users: Object.keys(users),
        announcement: `${socket.data.username} has left the Metalink chat room.`,
        time: moment().format('h:mm:ss A'),
      });
    }
  });
});
