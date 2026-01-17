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
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'];
    cb(null, allowedTypes.includes(file.mimetype));
  },
  limits: { fileSize: 50 * 1024 * 1024 }
});

router.post('/', authenticateToken, upload.single('media'), async (req, res) => {
  try {
    const { content } = req.body;
    const userId = req.user.id;

    let imageUrl = null;
    let videoUrl = null;

    if (req.file) {
      const fileUrl = `/uploads/${req.file.filename}`;
      if (req.file.mimetype.startsWith('image/')) {
        imageUrl = fileUrl;
      } else if (req.file.mimetype.startsWith('video/')) {
        videoUrl = fileUrl;
      }
    }

    const result = await db.run(
      'INSERT INTO posts (content, image_url, video_url, user_id) VALUES (?, ?, ?, ?)',
      [content, imageUrl, videoUrl, userId]
    );

    const post = await getPostById(result.lastInsertRowid, userId);
    res.json(post);
  } catch (error) {
    res.status(500).json({ detail: error.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const post = await getPostById(req.params.id, req.user?.id);
    if (!post) {
      return res.status(404).json({ detail: 'Post not found' });
    }
    res.json(post);
  } catch (error) {
    res.status(500).json({ detail: error.message });
  }
});

router.put('/:id', authenticateToken, upload.single('media'), async (req, res) => {
  try {
    const post = await db.get('SELECT * FROM posts WHERE id = ?', [req.params.id]);
    if (!post) {
      return res.status(404).json({ detail: 'Post not found' });
    }
    if (post.user_id !== req.user.id) {
      return res.status(403).json({ detail: 'Not authorized' });
    }

    const { content } = req.body;
    let imageUrl = post.image_url;
    let videoUrl = post.video_url;

    if (req.file) {
      const fileUrl = `/uploads/${req.file.filename}`;
      if (req.file.mimetype.startsWith('image/')) {
        imageUrl = fileUrl;
        videoUrl = null;
      } else if (req.file.mimetype.startsWith('video/')) {
        videoUrl = fileUrl;
        imageUrl = null;
      }
    }

    await db.run('UPDATE posts SET content = ?, image_url = ?, video_url = ? WHERE id = ?',
      [content, imageUrl, videoUrl, req.params.id]);

    const updatedPost = await getPostById(req.params.id, req.user.id);
    res.json(updatedPost);
  } catch (error) {
    res.status(500).json({ detail: error.message });
  }
});

router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const post = await db.get('SELECT * FROM posts WHERE id = ?', [req.params.id]);
    if (!post) {
      return res.status(404).json({ detail: 'Post not found' });
    }
    if (post.user_id !== req.user.id) {
      return res.status(403).json({ detail: 'Not authorized' });
    }

    await db.run('DELETE FROM posts WHERE id = ?', [req.params.id]);
    res.json({ message: 'Post deleted' });
  } catch (error) {
    res.status(500).json({ detail: error.message });
  }
});

router.post('/:id/like', authenticateToken, async (req, res) => {
  try {
    const postId = req.params.id;
    const userId = req.user.id;

    const existing = await db.get('SELECT id FROM likes WHERE user_id = ? AND post_id = ?', [userId, postId]);
    if (existing) {
      return res.json({ message: 'Already liked' });
    }

    await db.run('INSERT INTO likes (user_id, post_id) VALUES (?, ?)', [userId, postId]);
    res.json({ message: 'Post liked' });
  } catch (error) {
    res.status(500).json({ detail: error.message });
  }
});

router.delete('/:id/like', authenticateToken, async (req, res) => {
  try {
    await db.run('DELETE FROM likes WHERE user_id = ? AND post_id = ?', [req.user.id, req.params.id]);
    res.json({ message: 'Post unliked' });
  } catch (error) {
    res.status(500).json({ detail: error.message });
  }
});

router.post('/:id/comments', authenticateToken, async (req, res) => {
  try {
    const postId = req.params.id;
    const userId = req.user.id;
    const { content } = req.body;

    if (!content || !content.trim()) {
      return res.status(400).json({ detail: 'Comment content is required' });
    }

    const postCheck = await db.get('SELECT id FROM posts WHERE id = ?', [postId]);
    if (!postCheck) {
      return res.status(404).json({ detail: 'Post not found' });
    }

    const result = await db.run(
      'INSERT INTO comments (content, user_id, post_id) VALUES (?, ?, ?)',
      [content.trim(), userId, postId]
    );

    const comment = await db.get('SELECT id, content, created_at FROM comments WHERE id = ?', [result.lastInsertRowid]);

    res.json({
      ...comment,
      author: {
        id: req.user.id,
        username: req.user.username,
        full_name: req.user.full_name
      }
    });
  } catch (error) {
    res.status(500).json({ detail: error.message });
  }
});

router.get('/:id/comments', async (req, res) => {
  try {
    const comments = await db.all(`
      SELECT c.*, u.username, u.full_name
      FROM comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.post_id = ?
      ORDER BY c.created_at ASC
    `, [req.params.id]);

    res.json(comments.map(c => ({
      id: c.id,
      content: c.content,
      created_at: c.created_at,
      author: { id: c.user_id, username: c.username, full_name: c.full_name }
    })));
  } catch (error) {
    res.status(500).json({ detail: error.message });
  }
});

router.delete('/:postId/comments/:commentId', authenticateToken, async (req, res) => {
  try {
    const { postId, commentId } = req.params;

    const comment = await db.get('SELECT * FROM comments WHERE id = ? AND post_id = ?', [commentId, postId]);
    if (!comment) {
      return res.status(404).json({ detail: 'Comment not found' });
    }
    if (comment.user_id !== req.user.id) {
      return res.status(403).json({ detail: 'Not authorized' });
    }

    await db.run('DELETE FROM comments WHERE id = ?', [commentId]);
    res.json({ message: 'Comment deleted' });
  } catch (error) {
    res.status(500).json({ detail: error.message });
  }
});

async function getPostById(postId, currentUserId = null) {
  const post = await db.get(`
    SELECT p.*, u.username, u.full_name, u.profile_picture
    FROM posts p
    JOIN users u ON p.user_id = u.id
    WHERE p.id = ?
  `, [postId]);

  if (!post) return null;

  const likesCount = await db.get('SELECT COUNT(*) as count FROM likes WHERE post_id = ?', [postId]);
  const commentsCount = await db.get('SELECT COUNT(*) as count FROM comments WHERE post_id = ?', [postId]);

  let isLiked = false;
  if (currentUserId) {
    const like = await db.get('SELECT id FROM likes WHERE user_id = ? AND post_id = ?', [currentUserId, postId]);
    isLiked = !!like;
  }

  return {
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
    is_liked: isLiked
  };
}

export default router;
