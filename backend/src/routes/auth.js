import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from '../db.js';
import { JWT_SECRET } from '../middleware/auth.js';

const router = express.Router();

// Register
router.post('/register', async (req, res) => {
  try {
    const { username, email, password, full_name } = req.body;

    const existingUser = await db.get('SELECT id FROM users WHERE username = ? OR email = ?', [username, email]);
    if (existingUser) {
      return res.status(400).json({ detail: 'Username or email already registered' });
    }

    const password_hash = await bcrypt.hash(password, 10);

    const result = await db.run(
      'INSERT INTO users (username, email, password_hash, full_name) VALUES (?, ?, ?, ?)',
      [username, email, password_hash, full_name || null]
    );

    const user = await db.get('SELECT id, username, email, full_name, created_at FROM users WHERE id = ?', [result.lastInsertRowid]);

    res.json(user);
  } catch (error) {
    res.status(500).json({ detail: error.message });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    const user = await db.get('SELECT * FROM users WHERE username = ?', [username]);
    if (!user) {
      return res.status(401).json({ detail: 'Incorrect username or password' });
    }

    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ detail: 'Incorrect username or password' });
    }

    const token = jwt.sign({ sub: user.username }, JWT_SECRET, { expiresIn: '7d' });

    res.json({ access_token: token, token_type: 'bearer' });
  } catch (error) {
    res.status(500).json({ detail: error.message });
  }
});

export default router;
