import { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import PostCard from '../components/PostCard';

const API_URL = '/api';

function Profile() {
  const { username } = useParams();
  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const { user, token } = useAuth();

  // Edit state
  const [isEditing, setIsEditing] = useState(false);
  const [editFullName, setEditFullName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editProfilePic, setEditProfilePic] = useState(null);
  const [editPreview, setEditPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState('');
  const fileInputRef = useRef(null);

  const isOwnProfile = user && user.username === username;

  useEffect(() => {
    loadProfile();
    loadPosts();
  }, [username]);

  const loadProfile = async () => {
    try {
      const res = await fetch(`${API_URL}/users/${username}`);
      if (res.ok) {
        const data = await res.json();
        setProfile(data);
        setEditFullName(data.full_name || '');
        setEditEmail(data.email || '');
      }
    } catch (error) {
      console.error('Failed to load profile:', error);
    }
  };

  const loadPosts = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/users/${username}/posts`);
      if (res.ok) {
        const data = await res.json();
        setPosts(data);
      }
    } catch (error) {
      console.error('Failed to load posts:', error);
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
      loadPosts();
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
      loadPosts();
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
      loadPosts();
      loadProfile(); // Update post count
    } catch (error) {
      console.error('Failed to delete post:', error);
    }
  };

  // Edit functions
  const startEditing = () => {
    setEditFullName(profile.full_name || '');
    setEditEmail(profile.email || '');
    setEditProfilePic(null);
    setEditPreview(null);
    setEditError('');
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setIsEditing(false);
    setEditProfilePic(null);
    setEditPreview(null);
    setEditError('');
  };

  const handleProfilePicSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      setEditProfilePic(file);
      const reader = new FileReader();
      reader.onload = (e) => {
        setEditPreview(e.target.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const saveProfile = async () => {
    setSaving(true);
    setEditError('');

    try {
      const formData = new FormData();
      formData.append('full_name', editFullName);
      formData.append('email', editEmail);
      if (editProfilePic) {
        formData.append('profile_picture', editProfilePic);
      }

      const res = await fetch(`${API_URL}/users/me`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: formData
      });

      if (res.ok) {
        setIsEditing(false);
        loadProfile();
      } else {
        const data = await res.json();
        setEditError(data.detail || 'Failed to update profile');
      }
    } catch (error) {
      setEditError('Failed to update profile');
    }
    setSaving(false);
  };

  if (!profile && !loading) {
    return (
      <div className="container">
        <div className="card">User not found</div>
      </div>
    );
  }

  return (
    <div className="container">
      {profile && (
        <div className="card" style={{ textAlign: 'center', marginBottom: '20px' }}>
          {isEditing ? (
            // Edit mode
            <div>
              <div style={{ position: 'relative', display: 'inline-block' }}>
                {editPreview || profile.profile_picture ? (
                  <img
                    src={editPreview || profile.profile_picture}
                    alt={profile.username}
                    style={{
                      width: '100px',
                      height: '100px',
                      borderRadius: '50%',
                      objectFit: 'cover',
                      margin: '0 auto 16px'
                    }}
                  />
                ) : (
                  <div
                    className="avatar"
                    style={{
                      width: '100px',
                      height: '100px',
                      fontSize: '32px',
                      margin: '0 auto 16px'
                    }}
                  >
                    {(editFullName || profile.username).slice(0, 2).toUpperCase()}
                  </div>
                )}
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  onChange={handleProfilePicSelect}
                  style={{ display: 'none' }}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    position: 'absolute',
                    bottom: '16px',
                    right: '-10px',
                    background: '#007bff',
                    color: 'white',
                    border: 'none',
                    borderRadius: '50%',
                    width: '30px',
                    height: '30px',
                    cursor: 'pointer',
                    fontSize: '14px'
                  }}
                >
                  📷
                </button>
              </div>

              {editError && (
                <div style={{ color: '#e74c3c', marginBottom: '10px', fontSize: '14px' }}>
                  {editError}
                </div>
              )}

              <input
                type="text"
                className="input"
                placeholder="Full Name"
                value={editFullName}
                onChange={(e) => setEditFullName(e.target.value)}
                style={{ marginBottom: '10px', textAlign: 'center' }}
              />
              <input
                type="email"
                className="input"
                placeholder="Email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                style={{ marginBottom: '10px', textAlign: 'center' }}
              />

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
                <button
                  onClick={cancelEditing}
                  className="btn btn-ghost"
                >
                  Cancel
                </button>
                <button
                  onClick={saveProfile}
                  className="btn btn-primary"
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
          ) : (
            // View mode
            <>
              {profile.profile_picture ? (
                <img
                  src={profile.profile_picture}
                  alt={profile.username}
                  style={{
                    width: '100px',
                    height: '100px',
                    borderRadius: '50%',
                    objectFit: 'cover',
                    margin: '0 auto 16px'
                  }}
                />
              ) : (
                <div
                  className="avatar"
                  style={{
                    width: '100px',
                    height: '100px',
                    fontSize: '32px',
                    margin: '0 auto 16px'
                  }}
                >
                  {(profile.full_name || profile.username).slice(0, 2).toUpperCase()}
                </div>
              )}
              <h2>{profile.full_name || profile.username}</h2>
              <p style={{ color: '#666' }}>@{profile.username}</p>
              <p style={{ marginTop: '8px' }}>{profile.posts_count} posts</p>

              {isOwnProfile && (
                <button
                  onClick={startEditing}
                  className="btn btn-ghost"
                  style={{ marginTop: '10px' }}
                >
                  Edit Profile
                </button>
              )}
            </>
          )}
        </div>
      )}

      <h3 style={{ marginBottom: '16px' }}>Posts</h3>

      {loading ? (
        <div className="loading">
          <div className="spinner"></div>
          Loading...
        </div>
      ) : posts.length === 0 ? (
        <div className="card">No posts yet.</div>
      ) : (
        posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            onLike={likePost}
            onUnlike={unlikePost}
            onDelete={deletePost}
            onCommentAdded={loadPosts}
            onPostUpdated={loadPosts}
          />
        ))
      )}
    </div>
  );
}

export default Profile;
