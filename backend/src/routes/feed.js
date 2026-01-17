import express from 'express';
import db from '../db.js';
import { authenticateToken, optionalAuth } from '../middleware/auth.js';

const router = express.Router();

router.get('/', authenticateToken, async (req, res) => {
  try {
    const posts = await getPosts(req.user.id);
    res.json(posts);
  } catch (error) {
    res.status(500).json({ detail: error.message });
  }
});

router.get('/public', optionalAuth, async (req, res) => {
  try {
    const posts = await getPosts(req.user?.id || null);
    res.json(posts);
  } catch (error) {
    res.status(500).json({ detail: error.message });
  }
});

async function getPosts(currentUserId = null) {
  const posts = await db.all(`
    SELECT p.*, u.username, u.full_name, u.profile_picture
    FROM posts p
    JOIN users u ON p.user_id = u.id
    ORDER BY p.created_at DESC
    LIMIT 50
  `);

  const result = [];
  for (const post of posts) {
    const likesCount = await db.get('SELECT COUNT(*) as count FROM likes WHERE post_id = ?', [post.id]);
    const commentsCount = await db.get('SELECT COUNT(*) as count FROM comments WHERE post_id = ?', [post.id]);

    let isLiked = false;
    if (currentUserId) {
      const like = await db.get('SELECT id FROM likes WHERE user_id = ? AND post_id = ?', [currentUserId, post.id]);
      isLiked = !!like;
    }

    result.push({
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
    });
  }

  return result;
}

export default router;
