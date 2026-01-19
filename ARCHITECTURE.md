# Newsfeed-JS Architecture

## System Overview

```mermaid
flowchart TB
    subgraph Client["Client (Browser)"]
        React["React Frontend"]
    end

    subgraph ExternalSources["External News Sources"]
        RSS["RSS Feeds"]
        APIs["News APIs"]
        Webhooks["Webhooks"]
    end

    subgraph Services["Microservices"]
        subgraph Ingestor["News Ingestor Service"]
            Fetcher["News Fetcher"]
            Parser["Content Parser"]
            Producer["Kafka Producer"]
        end

        subgraph NewsfeedService["Newsfeed Service (Express.js)"]
            Consumer["Kafka Consumer"]
            API["REST API"]
            CacheLayer["Cache Layer"]
        end
    end

    subgraph MessageBroker["Message Broker"]
        Kafka["Apache Kafka"]
        Topics["Topics:<br/>- news.raw<br/>- news.processed"]
    end

    subgraph DataLayer["Data Layer"]
        Redis[("Redis Cache")]
        PG[("PostgreSQL")]
    end

    ExternalSources --> Ingestor
    Producer --> Kafka
    Kafka --> Consumer
    Consumer --> API
    React <-->|"HTTP/JSON"| API
    API <--> CacheLayer
    CacheLayer <--> Redis
    CacheLayer <--> PG
```

## Detailed Microservices Architecture

```mermaid
flowchart LR
    subgraph NewsIngestor["News Ingestor Service"]
        direction TB

        subgraph Sources["Data Sources"]
            RSS_Feed["RSS Parser"]
            NewsAPI["NewsAPI.org"]
            Custom["Custom Scrapers"]
        end

        subgraph Processing["Processing Pipeline"]
            Validator["Content Validator"]
            Deduplicator["Deduplicator"]
            Enricher["Content Enricher<br/>(NLP, tags)"]
        end

        subgraph Output["Output"]
            KafkaProducer["Kafka Producer"]
        end

        Sources --> Validator
        Validator --> Deduplicator
        Deduplicator --> Enricher
        Enricher --> KafkaProducer
    end

    subgraph Kafka["Apache Kafka"]
        direction TB
        TopicRaw["news.raw"]
        TopicProcessed["news.processed"]
        TopicDLQ["news.dlq<br/>(Dead Letter)"]
    end

    subgraph NewsfeedService["Newsfeed Service"]
        direction TB

        subgraph Consumers["Kafka Consumers"]
            NewsConsumer["News Consumer"]
            RetryConsumer["Retry Consumer"]
        end

        subgraph API_Layer["API Layer"]
            Express["Express.js"]
            AuthMW["Auth Middleware"]
            Routes["Routes"]
        end

        subgraph Cache["Caching"]
            RedisClient["Redis Client"]
            CacheStrategy["Cache Strategy<br/>- Feed: 5 min TTL<br/>- Posts: 1 hr TTL<br/>- User: 15 min TTL"]
        end

        subgraph DB["Database"]
            DBLayer["DB Layer"]
        end

        NewsConsumer --> DBLayer
        Routes --> Cache
        Cache --> DBLayer
    end

    KafkaProducer --> TopicRaw
    TopicRaw --> NewsConsumer
    TopicProcessed --> NewsfeedService

    style Kafka fill:#231f20,color:#fff
    style Redis fill:#dc382d,color:#fff
```

## Data Flow with Caching

```mermaid
flowchart TB
    subgraph Request["API Request Flow"]
        Client["Client Request"]
        API["API Endpoint"]
    end

    subgraph CacheCheck["Cache Strategy"]
        Check{"Cache Hit?"}
        Redis[("Redis")]
        DB[("PostgreSQL")]
    end

    subgraph Response["Response"]
        Return["Return Data"]
        UpdateCache["Update Cache"]
    end

    Client --> API
    API --> Check
    Check -->|"HIT"| Redis
    Redis --> Return
    Check -->|"MISS"| DB
    DB --> UpdateCache
    UpdateCache --> Redis
    UpdateCache --> Return
```

## Redis Caching Strategy

```mermaid
flowchart LR
    subgraph CacheKeys["Cache Key Patterns"]
        direction TB
        FeedCache["feed:{userId}:page:{n}<br/>TTL: 5 minutes"]
        PostCache["post:{postId}<br/>TTL: 1 hour"]
        UserCache["user:{userId}<br/>TTL: 15 minutes"]
        TrendingCache["trending:posts<br/>TTL: 10 minutes"]
        SessionCache["session:{token}<br/>TTL: 7 days"]
    end

    subgraph InvalidationEvents["Cache Invalidation"]
        direction TB
        NewPost["New Post Created"]
        PostUpdate["Post Updated/Deleted"]
        UserUpdate["Profile Updated"]
        NewLike["Like/Comment Added"]
    end

    subgraph Actions["Invalidation Actions"]
        direction TB
        ClearFeed["Clear feed:* keys"]
        ClearPost["Clear specific post:*"]
        ClearUser["Clear user:* key"]
        ClearTrending["Clear trending:*"]
    end

    NewPost --> ClearFeed
    NewPost --> ClearTrending
    PostUpdate --> ClearPost
    PostUpdate --> ClearFeed
    UserUpdate --> ClearUser
    NewLike --> ClearPost
    NewLike --> ClearTrending
```

## News Ingestor Flow

```mermaid
sequenceDiagram
    participant Sources as External Sources
    participant Ingestor as News Ingestor
    participant Kafka as Kafka
    participant Newsfeed as Newsfeed Service
    participant Redis as Redis
    participant DB as PostgreSQL

    Note over Sources,DB: News Ingestion Pipeline

    loop Every 5 minutes
        Ingestor->>Sources: Fetch latest news
        Sources-->>Ingestor: Raw news data
        Ingestor->>Ingestor: Parse & Validate
        Ingestor->>Ingestor: Deduplicate (hash check)
        Ingestor->>Ingestor: Enrich content
        Ingestor->>Kafka: Publish to news.raw
    end

    Note over Sources,DB: News Consumption

    Kafka->>Newsfeed: Consume message
    Newsfeed->>Newsfeed: Transform to Post format
    Newsfeed->>DB: INSERT into posts
    Newsfeed->>Redis: Invalidate feed caches
    Newsfeed->>Kafka: Commit offset

    Note over Sources,DB: User Reads Feed

    User->>Newsfeed: GET /api/feed
    Newsfeed->>Redis: Check cache
    alt Cache Hit
        Redis-->>Newsfeed: Return cached feed
    else Cache Miss
        Newsfeed->>DB: Query posts
        DB-->>Newsfeed: Return posts
        Newsfeed->>Redis: Cache result (5 min TTL)
    end
    Newsfeed-->>User: Return feed JSON
```

## Kafka Topics Structure

```mermaid
flowchart TB
    subgraph KafkaCluster["Kafka Cluster"]
        subgraph Topics["Topics"]
            subgraph NewsRaw["news.raw"]
                P1_Raw["Partition 0"]
                P2_Raw["Partition 1"]
                P3_Raw["Partition 2"]
            end

            subgraph NewsProcessed["news.processed"]
                P1_Proc["Partition 0"]
                P2_Proc["Partition 1"]
            end

            subgraph NewsDLQ["news.dlq"]
                P1_DLQ["Partition 0"]
            end
        end

        subgraph ConsumerGroups["Consumer Groups"]
            CG1["newsfeed-consumers<br/>(3 instances)"]
            CG2["analytics-consumers"]
        end
    end

    subgraph MessageSchema["Message Schema (news.raw)"]
        Schema["
        {
          id: string (UUID)
          source: string
          title: string
          content: string
          url: string
          imageUrl: string?
          publishedAt: timestamp
          category: string
          tags: string[]
          metadata: object
        }
        "]
    end

    NewsRaw --> CG1
    NewsRaw --> CG2
    NewsProcessed --> CG1
```

## Database Schema (Updated)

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
        string source "NULL for user posts"
        string source_url "External news URL"
        string external_id UK "Deduplication key"
        boolean is_ingested "true if from Kafka"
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

    NEWS_SOURCES {
        int id PK
        string name
        string type "rss/api/webhook"
        string url
        string config_json
        boolean active
        timestamp last_fetched
    }

    INGESTION_LOG {
        int id PK
        int source_id FK
        int posts_fetched
        int posts_created
        int posts_duplicate
        int errors
        timestamp started_at
        timestamp completed_at
    }

    USERS ||--o{ POSTS : creates
    USERS ||--o{ LIKES : gives
    USERS ||--o{ COMMENTS : writes
    POSTS ||--o{ LIKES : receives
    POSTS ||--o{ COMMENTS : has
    NEWS_SOURCES ||--o{ INGESTION_LOG : tracks
```

## Deployment Architecture (Updated)

```mermaid
flowchart TB
    subgraph GitHub["GitHub"]
        RepoFeed["News-Feed Repo"]
        RepoIngestor["News-Ingestor Repo"]
    end

    subgraph Cloud["Cloud Infrastructure"]
        subgraph Render["Render.com"]
            NewsfeedSvc["Newsfeed Service<br/>(Web Service)"]
            IngestorSvc["News Ingestor<br/>(Background Worker)"]
            PG_DB[("PostgreSQL")]
        end

        subgraph Upstash["Upstash (Serverless)"]
            RedisCloud[("Redis")]
            KafkaCloud["Kafka"]
        end
    end

    subgraph External["External"]
        NewsAPIs["News APIs"]
        Users["End Users"]
    end

    RepoFeed -->|"Deploy"| NewsfeedSvc
    RepoIngestor -->|"Deploy"| IngestorSvc

    NewsAPIs --> IngestorSvc
    IngestorSvc --> KafkaCloud
    KafkaCloud --> NewsfeedSvc
    NewsfeedSvc <--> RedisCloud
    NewsfeedSvc <--> PG_DB
    Users <-->|"HTTPS"| NewsfeedSvc

    style Upstash fill:#00e9a3,color:#000
    style Render fill:#5865f2,color:#fff
```

## Component Architecture (Detailed)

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
            PostCard["PostCard.jsx<br/>+ source badge"]
            PostForm["PostForm.jsx"]
        end

        subgraph State["State Management"]
            AuthContext["AuthContext.jsx"]
        end
    end

    subgraph NewsfeedBackend["Newsfeed Backend"]
        direction TB

        subgraph Middleware_Detail["Middleware"]
            AuthMW["auth.js"]
            CacheMW["cache.js<br/>Redis middleware"]
        end

        subgraph Routes_Detail["API Routes"]
            AuthRoutes["/api/auth"]
            PostRoutes["/api/posts"]
            FeedRoutes["/api/feed<br/>+ cached"]
            UserRoutes["/api/users"]
        end

        subgraph Services["Services"]
            KafkaConsumer["kafkaConsumer.js"]
            RedisService["redis.js"]
            DBService["db.js"]
        end
    end

    subgraph IngestorBackend["News Ingestor"]
        direction TB

        subgraph Fetchers["Fetchers"]
            RSSFetcher["rssFetcher.js"]
            APIFetcher["apiFetcher.js"]
        end

        subgraph Pipeline["Pipeline"]
            Processor["processor.js"]
            KafkaProducer["kafkaProducer.js"]
        end

        Fetchers --> Processor
        Processor --> KafkaProducer
    end

    Pages_Detail --> Components_Detail
    Components_Detail --> State
    State <--> Routes_Detail
    Middleware_Detail --> Routes_Detail
    Routes_Detail --> Services
```

## File Structure (Updated)

```
newsfeed-js/                          # Main Newsfeed Service
├── backend/
│   ├── src/
│   │   ├── index.js                  # Express app entry
│   │   ├── db.js                     # PostgreSQL layer
│   │   ├── redis.js                  # Redis client & helpers
│   │   ├── kafka/
│   │   │   ├── consumer.js           # Kafka consumer setup
│   │   │   └── handlers.js           # Message handlers
│   │   ├── middleware/
│   │   │   ├── auth.js               # JWT authentication
│   │   │   └── cache.js              # Redis cache middleware
│   │   ├── routes/
│   │   │   ├── auth.js
│   │   │   ├── posts.js
│   │   │   ├── feed.js               # Cached feed endpoint
│   │   │   └── users.js
│   │   └── services/
│   │       └── cacheService.js       # Cache invalidation logic
│   └── package.json
│
├── frontend/
│   └── ... (unchanged)
│
└── docker-compose.yml                # Local dev with Kafka + Redis

news-ingestor/                        # Separate Service
├── src/
│   ├── index.js                      # Service entry
│   ├── config.js                     # Source configurations
│   ├── fetchers/
│   │   ├── rssFetcher.js             # RSS feed parser
│   │   ├── apiFetcher.js             # NewsAPI client
│   │   └── webhookHandler.js         # Webhook receiver
│   ├── processors/
│   │   ├── validator.js              # Content validation
│   │   ├── deduplicator.js           # Hash-based dedup
│   │   └── enricher.js               # Tag extraction, NLP
│   ├── kafka/
│   │   └── producer.js               # Kafka producer
│   └── scheduler.js                  # Cron job scheduler
└── package.json
```

## Environment Variables (Updated)

### Newsfeed Service
| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection | `postgresql://user:pass@host:5432/db` |
| `REDIS_URL` | Redis connection | `redis://default:pass@host:6379` |
| `KAFKA_BROKERS` | Kafka broker list | `broker1:9092,broker2:9092` |
| `KAFKA_GROUP_ID` | Consumer group ID | `newsfeed-consumers` |
| `KAFKA_TOPIC` | Topic to consume | `news.raw` |
| `JWT_SECRET` | Token signing key | Random 64-char string |
| `CACHE_TTL_FEED` | Feed cache TTL (seconds) | `300` |
| `CACHE_TTL_POST` | Post cache TTL (seconds) | `3600` |

### News Ingestor Service
| Variable | Description | Example |
|----------|-------------|---------|
| `KAFKA_BROKERS` | Kafka broker list | `broker1:9092,broker2:9092` |
| `KAFKA_TOPIC` | Topic to produce to | `news.raw` |
| `NEWS_API_KEY` | NewsAPI.org API key | `abc123...` |
| `RSS_FEEDS` | Comma-separated RSS URLs | `url1,url2,url3` |
| `FETCH_INTERVAL_MS` | Polling interval | `300000` (5 min) |
| `REDIS_URL` | For deduplication cache | `redis://...` |

## Technology Stack

| Component | Technology | Purpose |
|-----------|------------|---------|
| Frontend | React + Vite | User interface |
| API Server | Express.js | REST API |
| Database | PostgreSQL | Persistent storage |
| Cache | Redis | Response caching, sessions |
| Message Broker | Apache Kafka | Event streaming |
| News Ingestor | Node.js | External news fetching |
| Hosting | Render | Web service + workers |
| Managed Kafka/Redis | Upstash | Serverless infrastructure |
