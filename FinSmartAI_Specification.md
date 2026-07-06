# FinSmartAI – Enterprise-Grade AI SaaS Personal Finance Platform
## Comprehensive System Design & Technical Specification

FinSmartAI is an enterprise-grade, secure, AI-first SaaS personal finance platform designed for scale. This document details the architectural layout, directory organization, modular Gemini AI engine, schema configurations, API interfaces, security enhancements, and deployment strategies required to build and maintain the production system.

---

## 1. Enterprise System Architecture

FinSmartAI uses a decoupled, event-driven, clean architecture with a multi-layered backend and a performant frontend. It utilizes caching layers, message queues for asynchronous workloads, and domain separation.

### High-Level System Topology

```mermaid
graph TD
    subgraph Client ["Frontend Client (React 19 + Vite + TypeScript)"]
        UI[Tailwind UI / Framer Motion] --> Route[React Router v7]
        UI --> Forms[React Hook Form + Zod]
        Route --> Pages[Dashboard, Transactions, AI Assistant, Investments, Settings]
        Pages --> SocketIO[Socket.IO Client - Real-Time Alerts]
        Pages --> Query[TanStack Query & Axios]
    end

    subgraph Gateway ["API Gateway & Middleware Layer"]
        Query --> APIGateway[Express API Server]
        APIGateway --> SecurityHeaders[Helmet, CORS, CSP]
        APIGateway --> RateLimiter[Express Rate Limit]
        APIGateway --> OTelAgent[OpenTelemetry Tracing Agent]
        APIGateway --> AuthGuard[JWT, HTTPOnly Cookie Refresh, 2FA Validation]
    end

    subgraph Backend_Layers ["Enterprise Backend Architecture"]
        APIGateway --> Controllers[Controllers Layer]
        Controllers --> DTO[DTO Layer - Data Transfer Objects]
        DTO --> Services[Domain Services Layer]
        Services --> RulesEngine[Financial Rules Engine]
        Services --> DomainModels[Domain Entities / Aggregates]
        Services --> EventPublisher[EventPublisher & CQRS Commands]
        Services --> Infrastructure[Infrastructure Layer: Email, Notifications, S3]
    end

    subgraph Event_Driven_Fabric ["Distributed Event & Pipeline Fabric"]
        EventPublisher --> EventBus[Event Bus / Kafka Stream Router]
        EventBus --> EventStore[(Event Store Logs)]
        EventBus --> Kafka[Kafka Event Stream / Topic Registry]
        Kafka --> DLQ[Dead Letter Queue - DeadLetterQueue.ts]
        Kafka --> BullMQ[BullMQ / Redis Queue]
        BullMQ --> Workers[Background Workers / Saga Executors]
        Workers --> SocketServer[Socket.IO Gateway Server]
        SocketServer --> SocketIO
    end

    subgraph Data_Warehouse_ELT ["Analytics & Data Warehousing"]
        Kafka --> CDC[Change Data Capture - CDC Engine]
        CDC --> DataWarehouse[(Enterprise Data Warehouse - BigQuery / Snowflake)]
    end

    subgraph Data_Storage ["Database & Cache Clusters"]
        Infrastructure --> Redis[Redis Cache - Session & Multi-Level Cache Stores]
        Services --> MongoDB[(MongoDB Atlas Replica Cluster)]
        Workers --> MongoDB
    end

    subgraph AI_Systems ["AI Platform & Registry Layer"]
        Services --> AIGateway[Modular AI Gateway]
        AIGateway --> PromptRegistry[Prompt Registry & Version Manager]
        AIGateway --> AICache[Semantic AI Cache Manager]
        AICache --> GeminiAPI[Google Gemini 1.5/2.5 API Client]
    end

    subgraph Search_Engine ["Search & Retrieval Services"]
        Services --> SearchService[Elasticsearch / OpenSearch Service]
        SearchService --> SearchDB[(Elasticsearch Cluster)]
    end
```

### Backend Directory Structure (Clean Architecture Pattern)

```text
backend/
├── src/
│   ├── app.ts                  # Express application setup
│   ├── server.ts               # Server startup listener
│   ├── config/                 # Redis, MongoDB, Cloudinary, Gemini connections
│   ├── constants/              # System messages, error codes, defaults
│   ├── controllers/            # Controller layers (Extract inputs, pass to Services)
│   ├── dtos/                   # Data Transfer Objects (Validation & serialization rules)
│   ├── domain/                 # Domain logic, interfaces, core calculations
│   ├── infrastructure/         # External integrations
│   │   ├── cache/              # Redis interface implementation
│   │   ├── email/              # SendGrid/Nodemailer implementation
│   │   ├── events/             # EventEmitter / Event Bus handlers
│   │   ├── queue/              # BullMQ queue configurations
│   │   ├── storage/            # Cloudinary or AWS S3 integration
│   │   ├── logging/            # Winston & Morgan logs controllers
│   │   ├── observability/      # OpenTelemetry and Prometheus exporters
│   │   └── search/             # Elasticsearch client integrations
│   ├── middlewares/            # Auth, RateLimiting, Session Guards, CSRF, AI limits
│   ├── models/                 # Mongoose validation structures & schemas
│   ├── repositories/           # Queries isolation / Mongoose encapsulations
│   ├── rules/                  # Financial Rules Engine directory
│   ├── events/                 # Event-Driven Architecture directory
│   │   ├── EventBus.ts
│   │   ├── EventPublisher.ts
│   │   ├── EventSubscriber.ts
│   │   ├── EventStore.ts
│   │   ├── EventDispatcher.ts
│   │   ├── DeadLetterQueue.ts
│   │   ├── RetryManager.ts
│   │   ├── IdempotencyManager.ts
│   │   ├── DomainEvents/
│   │   ├── IntegrationEvents/
│   │   └── EventLogger.ts
│   ├── services/               # Core business actions (e.g. Transactions, Budgets)
│   ├── ai/                     # AI Platform Engineering modules
│   │   ├── AIGateway.ts
│   │   ├── PromptManager.ts
│   │   ├── MemoryManager.ts
│   │   ├── ConversationService.ts
│   │   ├── SpendingAnalyzer.ts
│   │   ├── ForecastEngine.ts
│   │   ├── BudgetAdvisor.ts
│   │   ├── GoalAdvisor.ts
│   │   ├── ReportGenerator.ts
│   │   ├── ReceiptOCR.ts
│   │   ├── FinancialInsights.ts
│   │   ├── SubscriptionDetector.ts
│   │   ├── AnomalyDetector.ts
│   │   └── AIUsageLogger.ts
│   ├── validators/             # Zod input verification schemas
│   ├── workers/                # BullMQ processing workers (Saga executors, Recurrent Cron)
│   └── types/                  # TypeScript interface mappings
└── tests/                      # Jest, Playwright, and k6 benchmark assets
```

---

## 2. Event-Driven Architecture & Domain Events

FinSmartAI uses Domain Events and the Saga Pattern to maintain eventual consistency across distributed resources (e.g., Transactions, Budgets, and Goals).

### Example Saga Orchestration: Transaction Processing

```mermaid
sequenceDiagram
    participant TxService as TransactionService
    participant EB as EventBus (Kafka)
    participant Saga as SagaOrchestrator
    participant Budget as BudgetService
    participant User as NotificationService
    
    TxService->>EB: Publish TransactionCreated Event
    EB->>Saga: Route Event to Saga Manager
    Saga->>Budget: Trigger evaluateBudgetLimits()
    alt Budget Exceeded
        Budget-->>Saga: Return BudgetExceeded Status
        Saga->>User: Dispatch Alert Event (Saga step 2)
        User-->>Saga: Notification Sent
    else Normal Spending
        Budget-->>Saga: Return Status OK
    end
    Saga->>TxService: Commit Transaction State
```

---

## 3. Advanced Multi-Level Caching Pipeline

The platform uses a layered caching architecture to reduce database load and minimize API response times.

### Cache Layer Flow

```text
Browser Cache (Max-Age Header, Cache-Control)
  │
  ▼
CDN Cache (Edge Locations - Cloudflare HTML/CSS/API asset rules)
  │
  ▼
API / Reverse Proxy Cache (NGINX FastCGI Cache)
  │
  ▼
Redis Distributed Cache (Session Storage, Mongoose Query Outputs)
  │
  ▼
Semantic AI Cache (Redis Vector DB matching embedding queries)
  │
  ▼
MongoDB Primary Database (Per-query indexes)
```

---

## 4. Advanced Database Schema (MongoDB Collections)

These schemas support auditing, event logging, feature flags, Elasticsearch sync, and security logs.

### Database Collection Mappings

#### Event Store Log Collection (`event_store`)
```typescript
interface IEventStoreLog {
  _id: Types.ObjectId;
  eventId: string;                  // Unique UUID
  aggregateId: string;              // Target model ID (e.g. userId, transactionId)
  aggregateType: string;            // "USER" | "TRANSACTION" | "BUDGET"
  eventName: string;                // "TransactionCreated", "BudgetExceeded"
  eventVersion: number;
  payload: Record<string, any>;     // Frozen event state
  metadata: {
    userId: string;
    correlationId: string;          // Trace context tracking ID
    causationId?: string;
  };
  createdAt: Date;
}
// Indexes: { aggregateId: 1, eventVersion: 1 } (Unique), { eventName: 1 }
```

#### Dead Letter Queue Log Collection (`dead_letter_queue`)
```typescript
interface IDeadLetterQueueLog {
  _id: Types.ObjectId;
  messageId: string;
  queueName: string;
  payload: Record<string, any>;
  errorStack: string;
  retryCount: number;
  status: 'unresolved' | 'retrying' | 'ignored';
  timestamp: Date;
}
// Indexes: { queueName: 1, status: 1 }
```

#### Feature Flags Collection (`feature_flags`)
```typescript
interface IFeatureFlag {
  _id: Types.ObjectId;
  key: string;                      // e.g. "ai_spending_predictions"
  description: string;
  enabled: boolean;
  rules: {
    percentageRollout?: number;     // 0 to 100
    userSegments?: string[];        // "beta_testers", "pro_tier"
    individualUserIds?: Types.ObjectId[];
  };
  rollbacksHistory: {
    action: 'enabled' | 'disabled' | 'update_rules';
    updatedBy: Types.ObjectId;       // Ref: admin_users
    timestamp: Date;
  }[];
  createdAt: Date;
  updatedAt: Date;
}
// Indexes: { key: 1 } (Unique)
```

#### Prompt Registry & Versioning Collection (`prompt_registry`)
```typescript
interface IPromptTemplate {
  _id: Types.ObjectId;
  key: string;                      // "spending_insights" | "scan_receipt"
  version: string;                  // "1.0.0" | "1.1.0"
  systemInstructions: string;
  promptTemplate: string;           // Template string with placeholders
  confidenceThreshold: number;      // Target confidence metric
  isActive: boolean;
  createdAt: Date;
}
// Indexes: { key: 1, version: 1 }
```

---

## 5. Security & Zero Trust Pipeline

FinSmartAI configures key security elements at the database, code, and deployment levels.

### Secrets Management Interface
Secrets are loaded using AWS Secrets Manager or HashiCorp Vault integrations. Environment files check these values during server startup.

```typescript
import { Vault } from 'hashicorp-vault-client'; // Conceptual SDK wrapper

export class ConfigManager {
  private static secrets: Record<string, string> = {};

  public static async loadSecrets(): Promise<void> {
    if (process.env.NODE_ENV === 'production') {
      const client = new Vault({ url: process.env.VAULT_ADDR });
      const secretPayload = await client.read('secret/data/finsmart-secrets');
      this.secrets = secretPayload.data.data;
    } else {
      this.secrets = process.env as Record<string, string>;
    }
  }

  public static get(key: string): string {
    return this.secrets[key] || '';
  }
}
```

### IP Reputation & Risk-Based Adaptive Authentication
Login requests query geolocation databases to calculate a login risk score. If the login is from an unrecognized IP address or location, multi-factor authentication (MFA) is required.

```typescript
export function evaluateLoginRisk(requestIP: string, trustedDevices: string[]): 'allow' | 'challenge' | 'block' {
  const ipBlocked = false; // Mock lookup against IP block lists
  if (ipBlocked) return 'block';
  
  const unrecognizedLocation = true; // Geolocation lookup against past sessions
  if (unrecognizedLocation) return 'challenge';
  
  return 'allow';
}
```

---

## 6. Infrastructure as Code & Orchestration (IaC)

FinSmartAI uses Terraform to manage cloud infrastructure and Helm/Kubernetes to handle application deployments.

### Terraform Configuration (`deploy/terraform/main.tf`)

```hcl
provider "aws" {
  region = var.aws_region
}

# ECS/EKS Cluster definition
resource "aws_ecs_cluster" "finsmart_prod" {
  name = "finsmart-production-cluster"

  setting {
    name  = "containerInsights"
    value = "enabled"
  }
}

# Redis cache cluster (ElastiCache)
resource "aws_elasticache_cluster" "redis" {
  cluster_id           = "finsmart-redis"
  engine               = "redis"
  node_type            = "cache.t4g.medium"
  num_cache_nodes      = 2
  parameter_group_name = "default.redis7"
  port                 = 6379
}

# Elasticsearch domain configuration
resource "aws_elasticsearch_domain" "es" {
  domain_name           = "finsmart-search-domain"
  elasticsearch_version = "7.10"

  cluster_config {
    instance_type = "t3.medium.elasticsearch"
    instance_count = 2
  }

  encrypt_at_rest {
    enabled = true
  }

  node_to_node_encryption {
    enabled = true
  }
}
```

### Kubernetes Helm Chart Values Template (`deploy/helm/values.yaml`)

```yaml
replicaCount: 3

image:
  repository: 123456789.dkr.ecr.us-east-1.amazonaws.com/finsmart-backend
  pullPolicy: IfNotPresent
  tag: "latest"

service:
  type: ClusterIP
  port: 5000

ingress:
  enabled: true
  className: nginx
  annotations:
    cert-manager.io/cluster-issuer: "letsencrypt-prod"
    nginx.ingress.kubernetes.io/ssl-redirect: "true"
  hosts:
    - host: api.finsmartai.com
      paths:
        - path: /
          pathType: Prefix

autoscaling:
  enabled: true
  minReplicas: 3
  maxReplicas: 10
  targetCPUUtilizationPercentage: 80
  targetMemoryUtilizationPercentage: 85

resources:
  limits:
    cpu: 1000m
    memory: 2048Mi
  requests:
    cpu: 200m
    memory: 512Mi
```

---

## 7. Change Data Capture (CDC) & Analytics Pipeline

To keep transactional and analytical workloads separate, database writes in MongoDB trigger streaming events that are forwarded to the analytical warehouse.

### CDC Pipeline Integration

```text
MongoDB Cluster (Primary Transactional Database)
  │
  ▼
MongoDB Change Streams (CDC Source)
  │
  ▼
Kafka Connect Source Connectors
  │
  ▼
Kafka Event Broker Topics (e.g., transaction-events)
  │
  ▼
Data Warehouse Load Pipelines (Confluent Sink Connectors)
  │
  ▼
Data Warehouse (Google BigQuery or Snowflake for BI queries)
```

---

## 8. Elasticsearch Index Specifications

Elasticsearch is used to power the global search feature, supporting autocomplete, fuzzy matching, and faceted filters.

### Elasticsearch Mapping: Transactions Index

```json
{
  "mappings": {
    "properties": {
      "transactionId": { "type": "keyword" },
      "userId": { "type": "keyword" },
      "title": { 
        "type": "text",
        "analyzer": "standard",
        "fields": {
          "suggest": { "type": "completion" }
        }
      },
      "description": { "type": "text" },
      "amount": { "type": "double" },
      "category": { "type": "keyword" },
      "tags": { "type": "keyword" },
      "merchant": { 
        "type": "text",
        "fields": {
          "raw": { "type": "keyword" }
        }
      },
      "date": { "type": "date" }
    }
  }
}
```

---

## 9. Phased Implementation Roadmap (Expanded)

The deployment schedule covers core architectures, security hardening, search services, and cloud configurations.

```mermaid
gantt
    title FinSmartAI SaaS Platform Deployment Timeline
    dateFormat  YYYY-MM-DD
    section Sprints 1 & 2
    Infrastructure & 2FA Setup :active, s1, 2026-07-07, 7d
    Core Transactions & Shared Budgets : s2, after s1, 6d
    section Sprints 3 & 4
    Investments & EMI Engines : s3, after s2, 7d
    Rules Engine & Real-Time Socket Updates : s4, after s3, 8d
    section Sprints 5 & 6
    Observability & Cost Management Setup : s5, after s4, 6d
    E2E Testing, DR Verification & Launch : s6, after s5, 11d
    section Sprints 7 & 8
    Kafka CDC, Elasticsearch & IaC Setup : s7, after s6, 12d
    Enterprise Release & Performance Tuning : s8, after s7, 8d
```

### Sprint Roadmaps

#### Sprint 1: Security & Identity Layer (Days 1–7)
* [ ] Configure Multi-Tenant database structure & setup `users`, `refresh_tokens`, `user_sessions`, and `devices`.
* [ ] Implement secure 2FA Speakeasy configurations.
* [ ] Set up secure session state checks, token rotation, and device verification in Redis.
* [ ] Connect Winston logs and configure base global error handlers.

#### Sprint 2: Transactions & Shared Accounts (Days 8–13)
* [ ] Build MongoDB schemas for transactions, budgets, custom categories.
* [ ] Code routing structures and verification logic to manage editor/viewer permissions for shared assets.
* [ ] Build category thresholds and overspending alerts.
* [ ] Setup React 19 pages with Zod validation.

#### Sprint 3: Event Broker & Socket Alerts (Days 14–20)
* [ ] Build EventStore, EventBus, and EventPublisher implementations using BullMQ & Redis.
* [ ] Configure Dead Letter Queues (DLQ) and retry managers.
* [ ] Deploy Saga orchestrators using BullMQ queues to coordinate transactions and budgets.
* [ ] Configure Socket.IO real-time notification servers and connect alert popups in the React client.

#### Sprint 4: Financial Portfolios & Reminders (Days 21–28)
* [ ] Set up investments, loans, `emi_tracker`, and `bill_reminders`.
* [ ] Code rules engines (`RuleEngine.ts`, conditions, and actions) to automate alerts.
* [ ] Set up Sankey diagrams to display asset flow allocations.

#### Sprint 5: AI Platform & Intelligent Cache (Days 29–34)
* [ ] Configure prompt registries and safety guardrails.
* [ ] Integrate AI chat platforms and OCR scanner processing.
* [ ] Set up Semantic Vector Caching index in Redis cache.

#### Sprint 6: Full-Stack Observability & DR (Days 35–45)
* [ ] Set up OpenTelemetry trace propagation and Prometheus counter metrics.
* [ ] Program graceful shutdown event callbacks.
* [ ] Build Jest integration tests and Playwright E2E suites.

#### Sprint 7: Kafka CDC & IaC Orchestrator (Days 46–57)
* [ ] Migrate Redis event queues to distributed Kafka topics.
* [ ] Build MongoDB change streams and CDC sinks feeding BigQuery/Snowflake.
* [ ] Configure Terraform files for VPC networks, ECS clusters, and Redis instances.
* [ ] Configure Elasticsearch domain mappings and sync transaction records with OpenSearch databases.
* [ ] Set up Helm chart templates and configure Ingress routing maps for deployment.

#### Sprint 8: Enterprise Release & Performance Tuning (Days 58–65)
* [ ] Configure the semantic vector caching service in Redis to reduce AI costs.
* [ ] Verify role-based access control (RBAC), vault credentials, and secure file validation pipelines.
* [ ] Run stress tests using k6 to benchmark database operations under high load.
* [ ] Validate disaster recovery procedures and point-in-time recovery setups.
