const express = require("express");
const cors = require("cors");
const Database = require("better-sqlite3");

const app = express();
const PORT = 3000;

// ----------- CORS FIX -----------
app.use(
  cors({
    origin: "*",
    methods: ["GET", "POST"],
    allowedHeaders: ["Content-Type"],
  })
);
// ---------------------------------

app.use(express.json());

// Database setup
const db = new Database("social.db");
db.pragma("foreign_keys = ON");

// Initialize tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    full_name TEXT,
    bio TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS likes (
    user_id INTEGER NOT NULL,
    post_id INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, post_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS follows (
    follower_id INTEGER NOT NULL,
    following_id INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (follower_id, following_id),
    FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (following_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

// ========== USERS ==========

// Create user
app.post("/api/users", (req, res) => {
  try {
    const { username, fullName, bio } = req.body;
    if (!username) {
      return res.status(400).json({ error: "Username is required" });
    }
    const stmt = db.prepare(
      "INSERT INTO users (username, full_name, bio) VALUES (?, ?, ?)"
    );
    const info = stmt.run(username, fullName || "", bio || "");
    const user = db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(info.lastInsertRowid);
    res.status(201).json(user);
  } catch (err) {
    console.error(err);
    if (err.message.includes("UNIQUE")) {
      return res.status(400).json({ error: "Username already exists" });
    }
    res.status(500).json({ error: "Internal server error" });
  }
});

// List users
app.get("/api/users", (req, res) => {
  try {
    const users = db
      .prepare("SELECT * FROM users ORDER BY created_at DESC")
      .all();
    res.json(users);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Get single user
app.get("/api/users/:id", (req, res) => {
  try {
    const id = Number(req.params.id);
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    if (!user) return res.status(404).json({ error: "User not found" });

    const followerCount = db
      .prepare("SELECT COUNT(*) AS c FROM follows WHERE following_id = ?")
      .get(id).c;
    const followingCount = db
      .prepare("SELECT COUNT(*) AS c FROM follows WHERE follower_id = ?")
      .get(id).c;

    res.json({ ...user, followerCount, followingCount });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Follow toggle
app.post("/api/users/:id/follow", (req, res) => {
  try {
    const followingId = Number(req.params.id);
    const { followerId } = req.body;

    if (!followerId)
      return res.status(400).json({ error: "followerId is required" });

    if (followerId === followingId)
      return res.status(400).json({ error: "You cannot follow yourself" });

    const existing = db
      .prepare(
        "SELECT * FROM follows WHERE follower_id = ? AND following_id = ?"
      )
      .get(followerId, followingId);

    let following;
    if (existing) {
      db.prepare(
        "DELETE FROM follows WHERE follower_id = ? AND following_id = ?"
      ).run(followerId, followingId);
      following = false;
    } else {
      db.prepare(
        "INSERT INTO follows (follower_id, following_id) VALUES (?, ?)"
      ).run(followerId, followingId);
      following = true;
    }

    const followerCount = db
      .prepare("SELECT COUNT(*) AS c FROM follows WHERE following_id = ?")
      .get(followingId).c;

    res.json({ following, followerCount });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ========== POSTS ==========

// Create post
app.post("/api/posts", (req, res) => {
  try {
    const { userId, content } = req.body;
    if (!userId || !content) {
      return res
        .status(400)
        .json({ error: "userId and content are required" });
    }
    const stmt = db.prepare(
      "INSERT INTO posts (user_id, content) VALUES (?, ?)"
    );
    const info = stmt.run(userId, content);
    const post = db
      .prepare("SELECT * FROM posts WHERE id = ?")
      .get(info.lastInsertRowid);
    res.status(201).json(post);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Feed posts
app.get("/api/posts", (req, res) => {
  try {
    const posts = db
      .prepare(
        `
      SELECT 
        p.*, 
        u.username,
        u.full_name,
        (SELECT COUNT(*) FROM likes WHERE post_id = p.id) AS likeCount,
        (SELECT COUNT(*) FROM comments WHERE post_id = p.id) AS commentCount
      FROM posts p
      JOIN users u ON p.user_id = u.id
      ORDER BY p.created_at DESC
    `
      )
      .all();
    res.json(posts);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ========== LIKES ==========

app.post("/api/posts/:id/like", (req, res) => {
  try {
    const postId = Number(req.params.id);
    const { userId } = req.body;
    if (!userId)
      return res.status(400).json({ error: "userId is required" });

    const existing = db
      .prepare("SELECT * FROM likes WHERE user_id = ? AND post_id = ?")
      .get(userId, postId);

    let liked;
    if (existing) {
      db.prepare("DELETE FROM likes WHERE user_id = ? AND post_id = ?").run(
        userId,
        postId
      );
      liked = false;
    } else {
      db.prepare("INSERT INTO likes (user_id, post_id) VALUES (?, ?)").run(
        userId,
        postId
      );
      liked = true;
    }

    const likeCount = db
      .prepare("SELECT COUNT(*) AS c FROM likes WHERE post_id = ?")
      .get(postId).c;

    res.json({ liked, likeCount });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ========== COMMENTS ==========

app.post("/api/posts/:id/comments", (req, res) => {
  try {
    const postId = Number(req.params.id);
    const { userId, content } = req.body;
    if (!userId || !content)
      return res
        .status(400)
        .json({ error: "userId and content are required" });

    const stmt = db.prepare(
      "INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)"
    );
    const info = stmt.run(postId, userId, content);

    const comment = db
      .prepare(
        `
      SELECT c.*, u.username
      FROM comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.id = ?
    `
      )
      .get(info.lastInsertRowid);

    res.status(201).json(comment);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Load comments
app.get("/api/posts/:id/comments", (req, res) => {
  try {
    const postId = Number(req.params.id);
    const comments = db
      .prepare(
        `
      SELECT c.*, u.username
      FROM comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.post_id = ?
      ORDER BY c.created_at ASC
    `
      )
      .all(postId);

    res.json(comments);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`API server running at http://localhost:${PORT}`);
});
