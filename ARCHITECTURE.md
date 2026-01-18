# Newsfeed-JS Architecture

## System Overview

```mermaid
flowchart TB
    subgraph Client["Client (Browser)"]
        subgraph React["React Frontend"]
            Pages["Pages"]
            Components["Components"]
            AuthCtx["AuthContext"]
        end
    end

    subgraph Server["Render Cloud"]
        subgraph Express["Express.js Backend"]
            MW["Middleware"]
            Routes["API Routes"]
            DB_Layer["Database Layer"]
        end

        subgraph Storage["Data Storage"]
            PG[(PostgreSQL)]
            Uploads["File Uploads"]
        end
    end

    React <-->|"HTTP/JSON"| Express
    Routes <--> DB_Layer
    DB_Layer <--> PG
    MW --> Routes
```

## Detailed Component Architecture

```mermaid
flowchart LR
    subgraph Frontend["Frontend (React + Vite)"]
        direction TB

        subgraph Pages_Detail["Pages"]
            Home["Home.jsx<br/>Feed Display"]
            Login["Login.jsx"]
            Register["Register.jsx"]
            Profile["Profile.jsx"]
        end

        subgraph Components_Detail["Components"]
            Navbar["Navbar.jsx"]
            PostCard["PostCard.jsx"]
            PostForm["PostForm.jsx"]
        end

        subgraph State["State Management"]
            AuthContext["AuthContext.jsx<br/>- user state<br/>- token (localStorage)<br/>- login/logout/register"]
        end
    end

    subgraph Backend["Backend (Express.js)"]
        direction TB

        subgraph Middleware_Detail["Middleware"]
            AuthMW["auth.js<br/>- authenticateToken<br/>- optionalAuth<br/>- JWT verification"]
            CORS["CORS"]
            JSON["JSON Parser"]
            Static["Static Files"]
        end

        subgraph Routes_Detail["API Routes"]
            AuthRoutes["/api/auth<br/>POST /login<br/>POST /register"]
            PostRoutes["/api/posts<br/>CRUD operations<br/>likes, comments"]
            FeedRoutes["/api/feed<br/>GET paginated feed"]
            UserRoutes["/api/users<br/>GET/PUT profile<br/>follow/unfollow"]
        end

        subgraph Data["Data Layer"]
            DB["db.js<br/>SQLite (dev)<br/>PostgreSQL (prod)"]
        end
    end

    Pages_Detail --> Components_Detail
    Components_Detail --> State
    State <-->|"fetch() API calls"| Routes_Detail
    Middleware_Detail --> Routes_Detail
    Routes_Detail --> Data
```

## Authentication Flow

```mermaid
sequenceDiagram
    participant U as User
    participant F as Frontend
    participant B as Backend
    participant DB as Database

    Note over U,DB: Registration Flow
    U->>F: Fill registration form
    F->>B: POST /api/auth/register
    B->>B: Hash password (bcrypt)
    B->>DB: INSERT user
    DB-->>B: User created
    B-->>F: Return user data
    F-->>U: Redirect to login

    Note over U,DB: Login Flow
    U->>F: Enter credentials
    F->>B: POST /api/auth/login
    B->>DB: SELECT user by username
    DB-->>B: Return user + hash
    B->>B: Verify password (bcrypt)
    B->>B: Generate JWT (7 days)
    B-->>F: Return access_token
    F->>F: Store token in localStorage
    F-->>U: Redirect to home

    Note over U,DB: Authenticated Request
    U->>F: View feed
    F->>B: GET /api/feed<br/>Authorization: Bearer {token}
    B->>B: Verify JWT
    B->>DB: SELECT posts
    DB-->>B: Return posts
    B-->>F: Return JSON
    F-->>U: Display feed
```

## Database Schema

```mermaid
erDiagram
    USERS {
        int id PK
        string username UK
        string email UK
        string password_hash
        string full_name
        string profile_picture
        timestamp created_at
    }

    POSTS {
        int id PK
        text content
        string image_url
        string video_url
        int user_id FK
        timestamp created_at
    }

    LIKES {
        int id PK
        int user_id FK
        int post_id FK
        timestamp created_at
    }

    COMMENTS {
        int id PK
        text content
        int user_id FK
        int post_id FK
        timestamp created_at
    }

    USERS ||--o{ POSTS : creates
    USERS ||--o{ LIKES : gives
    USERS ||--o{ COMMENTS : writes
    POSTS ||--o{ LIKES : receives
    POSTS ||--o{ COMMENTS : has
```

## Deployment Architecture

```mermaid
flowchart TB
    subgraph GitHub["GitHub Repository"]
        Code["Source Code"]
    end

    subgraph Render["Render.com"]
        subgraph WebService["Web Service"]
            Node["Node.js Runtime"]
            FrontendBuild["Frontend Build<br/>(Static Files)"]
            BackendApp["Express Server<br/>Port 8000"]
        end

        subgraph Database["PostgreSQL"]
            PG_DB[(newsfeed-db)]
        end
    end

    subgraph Users["End Users"]
        Browser["Web Browser"]
    end

    Code -->|"git push"| GitHub
    GitHub -->|"Auto Deploy"| WebService
    Browser <-->|"HTTPS"| WebService
    BackendApp <-->|"DATABASE_URL"| PG_DB
    Node --> FrontendBuild
    Node --> BackendApp

    style GitHub fill:#24292e,color:#fff
    style Render fill:#5865f2,color:#fff
```

## File Structure

```
newsfeed-js/
├── backend/
│   ├── src/
│   │   ├── index.js          # Express app entry
│   │   ├── db.js             # Database layer (SQLite/PostgreSQL)
│   │   ├── middleware/
│   │   │   └── auth.js       # JWT authentication
│   │   └── routes/
│   │       ├── auth.js       # Login/Register
│   │       ├── posts.js      # CRUD + likes/comments
│   │       ├── feed.js       # Paginated feed
│   │       └── users.js      # Profile management
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── main.jsx          # React entry
│   │   ├── App.jsx           # Router setup
│   │   ├── context/
│   │   │   └── AuthContext.jsx
│   │   ├── components/
│   │   │   ├── Navbar.jsx
│   │   │   ├── PostCard.jsx
│   │   │   └── PostForm.jsx
│   │   └── pages/
│   │       ├── Home.jsx
│   │       ├── Login.jsx
│   │       ├── Register.jsx
│   │       └── Profile.jsx
│   └── package.json
│
├── package.json              # Root scripts
└── Procfile                  # Heroku config
```

## Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@host:5432/db` |
| `JWT_SECRET` | Secret key for signing tokens | Random 64-char string |
| `PORT` | Server port (auto-set by Render) | `8000` |
| `NODE_ENV` | Environment mode | `production` |
