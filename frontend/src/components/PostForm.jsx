import { useState, useRef } from 'react';
import { useAuth } from '../context/AuthContext';

const API_URL = '/api';

function PostForm({ onPostCreated }) {
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const fileInputRef = useRef(null);
  const { user, token } = useAuth();

  if (!user) return null;

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      setSelectedFile(file);

      // Create preview
      const reader = new FileReader();
      reader.onload = (e) => {
        setPreview({
          url: e.target.result,
          type: file.type.startsWith('video/') ? 'video' : 'image'
        });
      };
      reader.readAsDataURL(file);
    }
  };

  const removeFile = () => {
    setSelectedFile(null);
    setPreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim() && !selectedFile) return;

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('content', content);
      if (selectedFile) {
        formData.append('media', selectedFile);
      }

      const res = await fetch(`${API_URL}/posts/`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: formData
      });

      if (res.ok) {
        setContent('');
        setSelectedFile(null);
        setPreview(null);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
        if (onPostCreated) onPostCreated();
      }
    } catch (error) {
      console.error('Failed to create post:', error);
    }
    setLoading(false);
  };

  return (
    <form onSubmit={handleSubmit} className="card">
      <textarea
        className="input"
        placeholder="What's on your mind?"
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={3}
        style={{ resize: 'vertical' }}
      />

      {preview && (
        <div style={{ position: 'relative', marginTop: '10px' }}>
          {preview.type === 'image' ? (
            <img
              src={preview.url}
              alt="Preview"
              style={{ maxWidth: '100%', maxHeight: '300px', borderRadius: '8px' }}
            />
          ) : (
            <video
              src={preview.url}
              controls
              style={{ maxWidth: '100%', maxHeight: '300px', borderRadius: '8px' }}
            />
          )}
          <button
            type="button"
            onClick={removeFile}
            style={{
              position: 'absolute',
              top: '5px',
              right: '5px',
              background: 'rgba(0,0,0,0.7)',
              color: 'white',
              border: 'none',
              borderRadius: '50%',
              width: '30px',
              height: '30px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            X
          </button>
        </div>
      )}

      <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
        <input
          type="file"
          ref={fileInputRef}
          accept="image/*,video/*"
          onChange={handleFileSelect}
          style={{ display: 'none' }}
          id="media-upload"
        />
        <label
          htmlFor="media-upload"
          className="btn btn-ghost"
          style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}
        >
          📷 Photo/Video
        </label>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={loading || (!content.trim() && !selectedFile)}
          style={{ flex: 1 }}
        >
          {loading ? 'Posting...' : 'Post'}
        </button>
      </div>
    </form>
  );
}

export default PostForm;
