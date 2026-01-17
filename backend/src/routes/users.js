import express from 'express';
import multer from 'multer';
import path from 'path';
import db from '../db.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, 'uploads/'),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'profile-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    cb(null, allowedTypes.includes(file.mimetype));
  },
  limits: { fileSize: 5 * 1024 * 1024 }
});

router.get('/me', authenticateToken, async (req, res) => {
  const user = await db.get(
    'SELECT id, username, email, full_name, profile_picture, created_at FROM users WHERE id = ?',
    [req.user.id]
  );
  res.json(user);
});

router.put('/me', authenticateToken, upload.single('profile_picture'), async (req, res) => {
  try {
    const { full_name, email } = req.body;
    const userId = req.user.id;

    let profilePicture = req.user.profile_picture;
    if (req.file) {
      profilePicture = `/uploads/${req.file.filename}`;
    }

    if (email && email !== req.user.email) {
      const existing = await db.get('SELECT id FROM users WHERE email = ? AND id != ?', [email, userId]);
      if (existing) {
        return res.status(400).json({ detail: 'Email already in use' });
      }
    }

    await db.run(
      'UPDATE users SET full_name = ?, email = ?, profile_picture = ? WHERE id = ?',
      [full_name || null, email || req.user.email, profilePicture, userId]
    );

    const updatedUser = await db.get(
      'SELECT id, username, email, full_name, profile_picture, created_at FROM users WHERE id = ?',
      [userId]
    );

    res.json(updatedUser);
  } catch (error) {
    res.status(500).json({ detail: error.message });
  }
});

router.get('/:username', async (req, res) => {
  try {
    const user = await db.get(
      'SELECT id, username, email, full_name, profile_picture, created_at FROM users WHERE username = ?',
      [req.params.username]
    );

    if (!user) {
      return res.status(404).json({ detail: 'User not found' });
    }

    const postsCount = await db.get('SELECT COUNT(*) as count FROM posts WHERE user_id = ?', [user.id]);

    res.json({ ...user, posts_count: parseInt(postsCount.count) });
  } catch (error) {
    res.status(500).json({ detail: error.message });
  }
});

router.get('/:username/posts', async (req, res) => {
  try {
    const user = await db.get('SELECT id FROM users WHERE username = ?', [req.params.username]);
    if (!user) {
      return res.status(404).json({ detail: 'User not found' });
    }

    const posts = await db.all(`
      SELECT p.*, u.username, u.full_name, u.profile_picture
      FROM posts p
      JOIN users u ON p.user_id = u.id
      WHERE p.user_id = ?
      ORDER BY p.created_at DESC
    `, [user.id]);

    const formattedPosts = [];
    for (const post of posts) {
      const likesCount = await db.get('SELECT COUNT(*) as count FROM likes WHERE post_id = ?', [post.id]);
      const commentsCount = await db.get('SELECT COUNT(*) as count FROM comments WHERE post_id = ?', [post.id]);

      formattedPosts.push({
        id: post.id,
        content: post.content,
        image_url: post.image_url,
        video_url: post.video_url,
        created_at: post.created_at,
        author: {
          id: post.user_id,
          username: post.username,
          full_name: post.full_name,
          profile_picture: post.profile_picture
        },
        likes_count: parseInt(likesCount.count),
        comments_count: parseInt(commentsCount.count),
        is_liked: false
      });
    }

    res.json(formattedPosts);
  } catch (error) {
    res.status(500).json({ detail: error.message });
  }
});

export default router;
