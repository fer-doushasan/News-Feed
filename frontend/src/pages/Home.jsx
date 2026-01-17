import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import PostCard from '../components/PostCard';
import PostForm from '../components/PostForm';

const API_URL = '/api';

function Home() {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const { token } = useAuth();

  useEffect(() => {
    loadFeed();
  }, [token]);

  const loadFeed = async () => {
    setLoading(true);
    try {
      const endpoint = token ? '/feed/' : '/feed/public';
      const headers = token ? { Authorization: `Bearer ${token}` } : {};

      const res = await fetch(`${API_URL}${endpoint}`, { headers });
      if (res.ok) {
        const data = await res.json();
        setPosts(data);
      }
    } catch (error) {
      console.error('Failed to load feed:', error);
    }
    setLoading(false);
  };


  const likePost = async (postId) => {
    if (!token) return;
    try {
      await fetch(`${API_URL}/posts/${postId}/like`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      loadFeed();
    } catch (error) {
      console.error('Failed to like post:', error);
    }
  };

  const unlikePost = async (postId) => {
    if (!token) return;
    try {
      await fetch(`${API_URL}/posts/${postId}/like`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      loadFeed();
    } catch (error) {
      console.error('Failed to unlike post:', error);
    }
  };

  const deletePost = async (postId) => {
    if (!token) return;
    try {
      await fetch(`${API_URL}/posts/${postId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      loadFeed();
    } catch (error) {
      console.error('Failed to delete post:', error);
    }
  };

  return (
    <div className="container">
      <h1 style={{ marginBottom: '20px' }}>NearMe</h1>

      <PostForm onPostCreated={loadFeed} />

      {loading ? (
        <div className="loading">
          <div className="spinner"></div>
          Loading...
        </div>
      ) : posts.length === 0 ? (
        <div className="card">No posts yet. Be the first to post!</div>
      ) : (
        posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            onLike={likePost}
            onUnlike={unlikePost}
            onDelete={deletePost}
            onCommentAdded={loadFeed}
            onPostUpdated={loadFeed}
          />
        ))
      )}
    </div>
  );
}

export default Home;
