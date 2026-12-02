DROP TABLE IF EXISTS "session";
DROP TABLE IF EXISTS "chat";
DROP TABLE IF EXISTS "posts";
DROP TABLE IF EXISTS "users";

CREATE TABLE "users" (
	"userId" SERIAL,
	"name" TEXT CONSTRAINT "unique_name" UNIQUE,
	"password" TEXT,
	"username" TEXT CONSTRAINT "unique_username" UNIQUE,
	"email" TEXT CONSTRAINT "unique_email" UNIQUE,
	"zipcode" INTEGER,
	"phone" TEXT,
	"profileImage" TEXT,
	"genre1" TEXT,
	"genre2" TEXT,
	"genre3" TEXT,
	"createdAt" TIMESTAMP DEFAULT NOW(),
	"updatedAt" TIMESTAMP DEFAULT NOW(),
	"resetPasswordToken" TEXT,
	"resetPasswordExpires" TEXT,
	PRIMARY KEY ("userId")
);

-- E-mail addresses are unique regardless of capitalization.
CREATE UNIQUE INDEX "unique_email_lower" ON "users" (LOWER("email"));

CREATE TABLE "posts" (
	"postId" SERIAL,
	"userId" INTEGER,
	"subject" TEXT,
	"content" TEXT,
	"datePosted" TIMESTAMP DEFAULT NOW(),
	"dateUpdated" TIMESTAMP DEFAULT NOW(),
	PRIMARY KEY ("postId"),
	CONSTRAINT "fk_userId_posts" FOREIGN KEY ("userId") REFERENCES "users" ("userId")
);

CREATE TABLE "chat" (
	"chatId" SERIAL,
	"userId" INTEGER,
	"username" TEXT,
	"message" TEXT,
	"timeSent" TIMESTAMP DEFAULT NOW(),
	PRIMARY KEY ("chatId"),
	CONSTRAINT "fk_userId_chat" FOREIGN KEY ("userId") REFERENCES "users" ("userId")
);

-- Login sessions, managed by connect-pg-simple (server/session-middleware.js).
CREATE TABLE "session" (
	"sid" VARCHAR NOT NULL COLLATE "default",
	"sess" JSON NOT NULL,
	"expire" TIMESTAMP(6) NOT NULL,
	CONSTRAINT "session_pkey" PRIMARY KEY ("sid")
);

CREATE INDEX "IDX_session_expire" ON "session" ("expire");
