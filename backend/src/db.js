import dotenv from 'dotenv';
dotenv.config();

const isProduction = !!process.env.DATABASE_URL;

let pool;
let sqliteDb;

if (isProduction) {
  const pg = await import('pg');
  const { Pool } = pg.default;
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });
} else {
  try {
    const Database = (await import('better-sqlite3')).default;
    sqliteDb = new Database('newsfeed.db');
  } catch (err) {
    console.error('SQLite not available. Set DATABASE_URL for PostgreSQL in production.');
    process.exit(1);
  }
}

// Unified database interface
const db = {
  isPostgres: isProduction,

  // Convert ? placeholders to $1, $2, etc for PostgreSQL
  convertQuery(sql) {
    if (!isProduction) return sql;
    let idx = 0;
    return sql.replace(/\?/g, () => `$${++idx}`);
  },

  async get(sql, params = []) {
    if (isProduction) {
      const result = await pool.query(this.convertQuery(sql), params);
      return result.rows[0];
    }
    return sqliteDb.prepare(sql).get(...params);
  },

  async all(sql, params = []) {
    if (isProduction) {
      const result = await pool.query(this.convertQuery(sql), params);
      return result.rows;
    }
    return sqliteDb.prepare(sql).all(...params);
  },

  async run(sql, params = []) {
    if (isProduction) {
      // For INSERT with RETURNING
      const convertedSql = this.convertQuery(sql);
      const returningMatch = convertedSql.match(/INSERT INTO (\w+)/i);
      let finalSql = convertedSql;
      if (returningMatch && !convertedSql.includes('RETURNING')) {
        finalSql = convertedSql + ' RETURNING id';
      }
      const result = await pool.query(finalSql, params);
      return {
        lastInsertRowid: result.rows[0]?.id,
        changes: result.rowCount
      };
    }
    const result = sqliteDb.prepare(sql).run(...params);
    return {
      lastInsertRowid: result.lastInsertRowid,
      changes: result.changes
    };
  },

  async exec(sql) {
    if (isProduction) {
      await pool.query(sql);
    } else {
      sqliteDb.exec(sql);
    }
  }
};

export async function initDb() {
  if (isProduction) {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(255) UNIQUE NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        full_name TEXT,
        profile_picture TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS posts (
        id SERIAL PRIMARY KEY,
        content TEXT NOT NULL,
        image_url TEXT,
        video_url TEXT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS likes (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, post_id)
      );

      CREATE TABLE IF NOT EXISTS comments (
        id SERIAL PRIMARY KEY,
        content TEXT NOT NULL,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
  } else {
    sqliteDb.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        full_name TEXT,
        profile_picture TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS posts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        content TEXT NOT NULL,
        image_url TEXT,
        video_url TEXT,
        user_id INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS likes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        post_id INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, post_id),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS comments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        content TEXT NOT NULL,
        user_id INTEGER NOT NULL,
        post_id INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
      );
    `);
  }

  console.log(`Database initialized (${isProduction ? 'PostgreSQL' : 'SQLite'})`);
}

export default db;
