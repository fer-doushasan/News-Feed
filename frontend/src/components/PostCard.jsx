import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const API_URL = '/api';

function PostCard({ post, onLike, onUnlike, onDelete, onCommentAdded, onPostUpdated }) {
  const { user, token } = useAuth();
  const isOwner = user && user.username === post.author.username;
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);

  // Edit state
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(post.content);
  const [editFile, setEditFile] = useState(null);
  const [editPreview, setEditPreview] = useState(null);
  const [saving, setSaving] = useState(false);

  const handleLikeToggle = () => {
    if (!user) return;
    if (post.is_liked) {
      onUnlike(post.id);
    } else {
      onLike(post.id);
    }
  };

  const loadComments = async () => {
    setLoadingComments(true);
    try {
      const res = await fetch(`${API_URL}/posts/${post.id}/comments`);
      if (res.ok) {
        const data = await res.json();
        setComments(data);
      }
    } catch (error) {
      console.error('Failed to load comments:', error);
    }
    setLoadingComments(false);
  };

  const toggleComments = () => {
    if (!showComments) {
      loadComments();
    }
    setShowComments(!showComments);
  };

  const submitComment = async (e) => {
    e.preventDefault();
    if (!newComment.trim() || !token) return;

    try {
      const res = await fetch(`${API_URL}/posts/${post.id}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ content: newComment })
      });

      if (res.ok) {
        const comment = await res.json();
        setComments([...comments, comment]);
        setNewComment('');
        if (onCommentAdded) onCommentAdded();
      }
    } catch (error) {
      console.error('Failed to add comment:', error);
    }
  };

  const deleteComment = async (commentId) => {
    try {
      const res = await fetch(`${API_URL}/posts/${post.id}/comments/${commentId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.ok) {
        setComments(comments.filter(c => c.id !== commentId));
        if (onCommentAdded) onCommentAdded();
      }
    } catch (error) {
      console.error('Failed to delete comment:', error);
    }
  };

  // Edit functions
  const startEditing = () => {
    setEditContent(post.content);
    setEditFile(null);
    setEditPreview(null);
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setIsEditing(false);
    setEditContent(post.content);
    setEditFile(null);
    setEditPreview(null);
  };

  const handleEditFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      setEditFile(file);
      const reader = new FileReader();
      reader.onload = (e) => {
        setEditPreview({
          url: e.target.result,
          type: file.type.startsWith('video/') ? 'video' : 'image'
        });
      };
      reader.readAsDataURL(file);
    }
  };

  const saveEdit = async () => {
    if (!editContent.trim()) return;
    setSaving(true);

    try {
      const formData = new FormData();
      formData.append('content', editContent);
      if (editFile) {
        formData.append('media', editFile);
      }

      const res = await fetch(`${API_URL}/posts/${post.id}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: formData
      });

      if (res.ok) {
        setIsEditing(false);
        if (onPostUpdated) onPostUpdated();
      }
    } catch (error) {
      console.error('Failed to update post:', error);
    }
    setSaving(false);
  };

  return (
    <div className="card">
      <div className="post-header">
        {post.author.profile_picture ? (
          <img
            src={post.author.profile_picture}
            alt={post.author.username}
            className="avatar"
            style={{ objectFit: 'cover' }}
          />
        ) : (
          <div className="avatar">
            {(post.author.full_name || post.author.username).slice(0, 2).toUpperCase()}
          </div>
        )}
        <div className="post-meta">
          <Link to={`/profile/${post.author.username}`} className="post-author">
            {post.author.full_name || post.author.username}
          </Link>
          <div className="post-date">
            {new Date(post.created_at).toLocaleDateString()}
          </div>
        </div>
        {isOwner && !isEditing && (
          <div style={{ display: 'flex', gap: '5px' }}>
            <button
              onClick={startEditing}
              className="btn btn-ghost"
              style={{ fontSize: '12px', padding: '4px 8px' }}
            >
              Edit
            </button>
            <button
              onClick={() => onDelete(post.id)}
              className="btn btn-ghost btn-danger"
              style={{ fontSize: '12px', padding: '4px 8px' }}
            >
              Delete
            </button>
          </div>
        )}
      </div>

      {isEditing ? (
        <div className="edit-form" style={{ marginTop: '10px' }}>
          <textarea
            className="input"
            value={editContent}
            onChange={(e) => setEditContent(e.target.value)}
            rows={3}
            style={{ resize: 'vertical', width: '100%' }}
          />

          {(editPreview || post.image_url || post.video_url) && (
            <div style={{ marginTop: '10px' }}>
              {editPreview ? (
                editPreview.type === 'image' ? (
                  <img src={editPreview.url} alt="Preview" style={{ maxWidth: '100%', maxHeight: '200px', borderRadius: '8px' }} />
                ) : (
                  <video src={editPreview.url} controls style={{ maxWidth: '100%', maxHeight: '200px', borderRadius: '8px' }} />
                )
              ) : post.image_url ? (
                <img src={post.image_url} alt="Current" style={{ maxWidth: '100%', maxHeight: '200px', borderRadius: '8px', opacity: 0.7 }} />
              ) : post.video_url ? (
                <video src={post.video_url} controls style={{ maxWidth: '100%', maxHeight: '200px', borderRadius: '8px', opacity: 0.7 }} />
              ) : null}
            </div>
          )}

          <div style={{ display: 'flex', gap: '10px', marginTop: '10px', alignItems: 'center' }}>
            <input
              type="file"
              accept="image/*,video/*"
              onChange={handleEditFileSelect}
              style={{ display: 'none' }}
              id={`edit-media-${post.id}`}
            />
            <label
              htmlFor={`edit-media-${post.id}`}
              className="btn btn-ghost"
              style={{ cursor: 'pointer', fontSize: '12px' }}
            >
              Change Media
            </label>
            <div style={{ flex: 1 }}></div>
            <button
              onClick={cancelEditing}
              className="btn btn-ghost"
              style={{ fontSize: '12px' }}
            >
              Cancel
            </button>
            <button
              onClick={saveEdit}
              className="btn btn-primary"
              disabled={saving || !editContent.trim()}
              style={{ fontSize: '12px' }}
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="post-content">{post.content}</div>

          {post.image_url && (
            <div className="post-media">
              <img src={post.image_url} alt="Post image" style={{ maxWidth: '100%', borderRadius: '8px', marginTop: '10px' }} />
            </div>
          )}

          {post.video_url && (
            <div className="post-media">
              <video controls style={{ maxWidth: '100%', borderRadius: '8px', marginTop: '10px' }}>
                <source src={post.video_url} />
                Your browser does not support the video tag.
              </video>
            </div>
          )}
        </>
      )}

      <div className="post-actions">
        <button
          onClick={handleLikeToggle}
          className={`action-btn ${post.is_liked ? 'liked' : ''}`}
          disabled={!user}
        >
          {post.is_liked ? '👍' : '👍🏻'} {post.likes_count}
        </button>
        <button className="action-btn" onClick={toggleComments}>
          💬 {post.comments_count}
        </button>
      </div>

      {showComments && (
        <div className="comments-section" style={{ marginTop: '15px', borderTop: '1px solid #eee', paddingTop: '15px' }}>
          {loadingComments ? (
            <div>Loading comments...</div>
          ) : (
            <>
              {comments.length === 0 ? (
                <div style={{ color: '#666', fontSize: '14px' }}>No comments yet</div>
              ) : (
                <div className="comments-list">
                  {comments.map(comment => (
                    <div key={comment.id} className="comment" style={{
                      padding: '10px',
                      marginBottom: '10px',
                      backgroundColor: '#f5f5f5',
                      borderRadius: '8px'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <Link to={`/profile/${comment.author.username}`} style={{ fontWeight: 'bold', marginRight: '8px' }}>
                            {comment.author.username}
                          </Link>
                          <span style={{ color: '#666', fontSize: '12px' }}>
                            {new Date(comment.created_at).toLocaleDateString()}
                          </span>
                        </div>
                        {user && user.username === comment.author.username && (
                          <button
                            onClick={() => deleteComment(comment.id)}
                            style={{ background: 'none', border: 'none', color: '#e74c3c', cursor: 'pointer', fontSize: '12px' }}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                      <div style={{ marginTop: '5px' }}>{comment.content}</div>
                    </div>
                  ))}
                </div>
              )}

              {user && (
                <form onSubmit={submitComment} style={{ marginTop: '10px', display: 'flex', gap: '10px' }}>
                  <input
                    type="text"
                    className="input"
                    placeholder="Write a comment..."
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    style={{ flex: 1 }}
                  />
                  <button type="submit" className="btn btn-primary" disabled={!newComment.trim()}>
                    Post
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default PostCard;
