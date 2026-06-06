# MEM-MCP Protocol Specification

> **Version:** 1.0.0  
> **Status:** Draft  
> **Last Updated:** 2025-01-17

---

## Table of Contents

1. [Overview](#1-overview)
2. [Core Concepts](#2-core-concepts)
3. [Protocol Architecture](#3-protocol-architecture)
4. [Message Format](#4-message-format)
5. [Transport Layer](#5-transport-layer)
6. [Capabilities](#6-capabilities)
7. [Memory Operations](#7-memory-operations)
8. [Memory Types](#8-memory-types)
9. [Query & Retrieval](#9-query--retrieval)
10. [Synchronization](#10-synchronization)
11. [Security & Access Control](#11-security--access-control)
12. [Error Handling](#12-error-handling)
13. [Versioning & Evolution](#13-versioning--evolution)
14. [Appendix](#14-appendix)

---

## 1. Overview

The **MEM-MCP Protocol** (Memory Model Context Protocol) defines a standardized communication layer between AI agents (clients) and memory servers. It enables persistent, structured, and queryable memory storage for AI agents operating within the UnionAgents ecosystem.

### 1.1 Purpose

- Provide a unified interface for AI agents to store and retrieve memories.
- Enable cross-session persistence of agent state, knowledge, and experiences.
- Support structured memory types (episodic, semantic, procedural, spatial).
- Allow efficient querying, filtering, and retrieval of relevant memories.

### 1.2 Design Goals

| Goal | Description |
|------|-------------|
| **Simplicity** | Minimal overhead for common operations |
| **Extensibility** | Custom memory types and storage backends |
| **Interoperability** | Language-agnostic, transport-agnostic |
| **Consistency** | Strong consistency for critical memories |
| **Performance** | Sub-100ms retrieval for common queries |

---

## 2. Core Concepts

### 2.1 Memory

A **memory** is a discrete unit of information stored by an agent. Each memory has:

- A unique identifier (`memory_id`)
- A type (`memory_type`)
- Content (structured or unstructured)
- Metadata (timestamps, tags, importance, etc.)
- An optional parent/relationship graph

### 2.2 Agent

An **agent** is the entity that owns and interacts with memories. Agents are identified by an `agent_id` and may have associated metadata (name, role, capabilities).

### 2.3 Session

A **session** represents a continuous interaction period between an agent and the memory server. Sessions provide context for memory operations and enable scoped queries.

### 2.4 Namespace

A **namespace** is a logical partition within the memory store. Namespaces allow multi-tenant isolation and organizational grouping of memories.

---

## 3. Protocol Architecture

```
┌─────────────────────────────────────────────────────┐
│                    AI Agent                          │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐ │
│  │  Reasoning   │  │  Planning   │  │  Execution  │ │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘ │
│         │                │                │         │
│  ┌──────┴────────────────┴────────────────┴──────┐ │
│  │              MEM-MCP Client Layer             │ │
│  └──────────────────────┬───────────────────────┘ │
└─────────────────────────┼─────────────────────────┘
                          │
              ┌───────────┴───────────┐
              │     Transport         │
              │  (stdio / HTTP / WS)  │
              └───────────┬───────────┘
                          │
┌─────────────────────────┼─────────────────────────┐
│  ┌──────────────────────┴───────────────────────┐ │
│  │              MEM-MCP Server Layer             │ │
│  ├───────────────────────────────────────────────┤ │
│  │  ┌──────────┐ ┌──────────┐ ┌──────────────┐ │ │
│  │  │  Memory  │ │  Query   │ │  Sync/Index  │ │ │
│  │  │  Engine  │ │  Engine  │ │   Engine     │ │ │
│  │  └────┬─────┘ └────┬─────┘ └──────┬───────┘ │ │
│  │       │            │              │          │ │
│  │  ┌────┴────────────┴──────────────┴───────┐ │ │
│  │  │          Storage Backend               │ │ │
│  │  │  (SQLite / PostgreSQL / Redis / FS)    │ │ │
│  │  └────────────────────────────────────────┘ │ │
│  └─────────────────────────────────────────────┘ │
└───────────────────────────────────────────────────┘
```

### 3.1 Client-Server Model

The protocol follows a **client-server** model:

- **Client**: The AI agent or application consuming memory services.
- **Server**: The memory store that persists and serves memories.

Communication is **bidirectional** — the server can push notifications to the client (e.g., memory updates, sync events).

### 3.2 Request-Response vs. Streaming

| Mode | Description | Use Case |
|------|-------------|----------|
| **Request-Response** | Client sends request, server replies once | CRUD operations |
| **Streaming** | Client sends request, server streams multiple responses | Search results, batch operations |
| **Notification** | Server pushes event to client (no response expected) | Sync events, alerts |

---

## 4. Message Format

All messages are encoded in **JSON** (UTF-8) and follow a structured envelope format.

### 4.1 Envelope

```json
{
  "jsonrpc": "2.0",
  "id": "req-001",
  "method": "memories/create",
  "params": { ... },
  "meta": {
    "agent_id": "agent-abc-123",
    "session_id": "sess-xyz-789",
    "namespace": "default",
    "timestamp": "2025-01-17T12:00:00Z",
    "ttl": 3600
  }
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `jsonrpc` | string | Yes | Must be `"2.0"` |
| `id` | string | Yes | Unique request identifier |
| `method` | string | Yes | Method name (dot-notation) |
| `params` | object | Yes | Method-specific parameters |
| `meta` | object | No | Metadata (agent, session, namespace) |

### 4.2 Response

```json
{
  "jsonrpc": "2.0",
  "id": "req-001",
  "result": { ... },
  "error": null,
  "meta": {
    "server_version": "1.0.0",
    "processing_time_ms": 42
  }
}
```

### 4.3 Error Response

```json
{
  "jsonrpc": "2.0",
  "id": "req-001",
  "result": null,
  "error": {
    "code": -32000,
    "message": "Memory not found",
    "data": {
      "memory_id": "mem-456",
      "details": "No memory exists with the given ID in namespace 'default'"
    }
  },
  "meta": { ... }
}
```

### 4.4 Notification (Server → Client)

```json
{
  "jsonrpc": "2.0",
  "method": "memories/updated",
  "params": {
    "memory_id": "mem-789",
    "event": "update",
    "timestamp": "2025-01-17T12:05:00Z"
  }
}
```

---

## 5. Transport Layer

The MEM-MCP protocol supports multiple transport mechanisms.

### 5.1 stdio (Standard Input/Output)

Used for local, subprocess-based communication.

- **Protocol**: JSON-RPC over stdin/stdout, one message per line (newline-delimited JSON).
- **Stderr**: Reserved for logging and diagnostics.
- **Handshake**: Server sends `initialize` on startup.

**Example:**

```
→ {"jsonrpc":"2.0","id":"1","method":"initialize","params":{"protocol_version":"1.0.0"}}
← {"jsonrpc":"2.0","id":"1","result":{"server_info":{"name":"mem-mcp-server","version":"1.0.0"}}}
```

### 5.2 HTTP (RESTful)

Used for remote, synchronous communication.

- **Endpoint**: `POST /mem-mcp`
- **Content-Type**: `application/json`
- **Authentication**: Bearer token or API key in `Authorization` header.
- **Response**: Standard HTTP status codes (200 OK, 400 Bad Request, 401 Unauthorized, 500 Internal Server Error).

### 5.3 WebSocket

Used for remote, bidirectional, real-time communication.

- **Endpoint**: `ws://host:port/mem-mcp`
- **Protocol**: JSON-RPC over WebSocket frames.
- **Keepalive**: Ping/pong every 30 seconds.
- **Reconnection**: Client should implement exponential backoff.

### 5.4 Transport Comparison

| Feature | stdio | HTTP | WebSocket |
|---------|-------|------|-----------|
| Latency | Lowest | Medium | Low |
| Remote | No | Yes | Yes |
| Streaming | No | No | Yes |
| Push | No | No | Yes |
| Firewall-friendly | Yes | Yes | Partial |

---

## 6. Capabilities

Capabilities are negotiated during the initialization handshake.

### 6.1 Server Capabilities

```json
{
  "server_info": {
    "name": "mem-mcp-server",
    "version": "1.0.0"
  },
  "capabilities": {
    "memory_types": ["episodic", "semantic", "procedural", "spatial"],
    "max_memory_size": 1048576,
    "max_batch_size": 100,
    "supports_streaming": true,
    "supports_notifications": true,
    "supports_vector_search": true,
    "supports_full_text_search": true,
    "storage_backend": "postgresql",
    "embedding_model": "text-embedding-3-small",
    "vector_dimensions": 1536
  }
}
```

### 6.2 Client Capabilities

```json
{
  "client_info": {
    "name": "union-agents-client",
    "version": "1.0.0"
  },
  "capabilities": {
    "memory_types": ["episodic", "semantic"],
    "supports_streaming": true,
    "supports_notifications": false
  }
}
```

---

## 7. Memory Operations

### 7.1 Create Memory

**Method:** `memories/create`

Creates a new memory entry.

**Parameters:**

```json
{
  "memory_type": "episodic",
  "content": {
    "summary": "User asked about project timeline",
    "details": "The user requested an updated delivery schedule for Q2 deliverables.",
    "entities": ["project-alpha", "timeline"],
    "sentiment": "neutral"
  },
  "tags": ["meeting", "timeline", "q2"],
  "importance": 0.7,
  "ttl": 86400,
  "parent_id": null,
  "embedding": null
}
```

**Response:**

```json
{
  "memory_id": "mem-a1b2c3d4",
  "created_at": "2025-01-17T12:00:00Z",
  "version": 1
}
```

### 7.2 Read Memory

**Method:** `memories/read`

Retrieves a single memory by ID.

**Parameters:**

```json
{
  "memory_id": "mem-a1b2c3d4",
  "include_embedding": false
}
```

**Response:**

```json
{
  "memory_id": "mem-a1b2c3d4",
  "memory_type": "episodic",
  "content": { ... },
  "tags": ["meeting", "timeline", "q2"],
  "importance": 0.7,
  "created_at": "2025-01-17T12:00:00Z",
  "updated_at": "2025-01-17T12:00:00Z",
  "version": 1,
  "access_count": 3
}
```

### 7.3 Update Memory

**Method:** `memories/update`

Updates an existing memory. Supports partial updates.

**Parameters:**

```json
{
  "memory_id": "mem-a1b2c3d4",
  "content": {
    "summary": "User asked about project timeline (updated)",
    "details": "The user requested an updated delivery schedule for Q2 deliverables. Follow-up scheduled."
  },
  "tags": ["meeting", "timeline", "q2", "follow-up"],
  "importance": 0.8,
  "ttl": null
}
```

**Response:**

```json
{
  "memory_id": "mem-a1b2c3d4",
  "updated_at": "2025-01-17T13:00:00Z",
  "version": 2
}
```

### 7.4 Delete Memory

**Method:** `memories/delete`

Deletes a memory (soft-delete by default).

**Parameters:**

```json
{
  "memory_id": "mem-a1b2c3d4",
  "hard_delete": false
}
```

**Response:**

```json
{
  "memory_id": "mem-a1b2c3d4",
  "deleted": true,
  "hard_delete": false
}
```

### 7.5 Batch Operations

**Method:** `memories/batch`

Perform multiple memory operations in a single request.

**Parameters:**

```json
{
  "operations": [
    { "op": "create", "memory_type": "semantic", "content": { ... } },
    { "op": "update", "memory_id": "mem-xyz", "content": { ... } },
    { "op": "delete", "memory_id": "mem-abc" }
  ]
}
```

**Response:**

```json
{
  "results": [
    { "op": "create", "memory_id": "mem-new1", "status": "ok" },
    { "op": "update", "memory_id": "mem-xyz", "status": "ok", "version": 3 },
    { "op": "delete", "memory_id": "mem-abc", "status": "ok" }
  ]
}
```

---

## 8. Memory Types

### 8.1 Episodic Memory

Stores specific events, experiences, and interactions.

```json
{
  "memory_type": "episodic",
  "content": {
    "event": "user_query",
    "timestamp": "2025-01-17T12:00:00Z",
    "summary": "User asked about deployment steps",
    "details": "Full conversation transcript or summary",
    "participants": ["user-123", "agent-456"],
    "outcome": "resolved",
    "entities": ["deployment", "staging", "production"]
  }
}
```

### 8.2 Semantic Memory

Stores facts, concepts, and general knowledge.

```json
{
  "memory_type": "semantic",
  "content": {
    "fact": "The deployment pipeline uses GitHub Actions",
    "confidence": 0.95,
    "source": "documentation",
    "category": "infrastructure",
    "relationships": [
      { "target": "github-actions", "relation": "uses" },
      { "target": "deployment", "relation": "part_of" }
    ]
  }
}
```

### 8.3 Procedural Memory

Stores how-to knowledge, workflows, and procedures.

```json
{
  "memory_type": "procedural",
  "content": {
    "procedure": "deploy_to_staging",
    "description": "Steps to deploy the application to the staging environment",
    "steps": [
      { "order": 1, "action": "checkout main branch", "command": "git checkout main" },
      { "order": 2, "action": "run tests", "command": "npm run test" },
      { "order": 3, "action": "build", "command": "npm run build" },
      { "order": 4, "action": "deploy", "command": "npm run deploy:staging" }
    ],
    "preconditions": ["authenticated", "clean working tree"],
    "postconditions": ["staging updated", "health check passed"]
  }
}
```

### 8.4 Spatial Memory

Stores location-based and spatial relationship information.

```json
{
  "memory_type": "spatial",
  "content": {
    "location": "project-alpha",
    "type": "virtual_workspace",
    "coordinates": { "x": 0, "y": 0, "z": 0 },
    "connections": [
      { "target": "project-beta", "distance": 10, "relation": "adjacent" }
    ],
    "metadata": {
      "description": "Main project workspace for Alpha team",
      "members": ["alice", "bob"]
    }
  }
}
```

### 8.5 Custom Memory Types

Servers may define custom memory types. Custom types must be declared in server capabilities.

```json
{
  "memory_type": "custom:code_snippet",
  "content": {
    "language": "python",
    "code": "def hello(): print('hello')",
    "description": "Simple hello function",
    "dependencies": [],
    "tests": []
  }
}
```

---

## 9. Query & Retrieval

### 9.1 Search Memories

**Method:** `memories/search`

Search memories using various criteria.

**Parameters:**

```json
{
  "query": {
    "text": "deployment timeline",
    "memory_types": ["episodic", "semantic"],
    "tags": ["deployment", "timeline"],
    "importance_min": 0.5,
    "time_range": {
      "from": "2025-01-01T00:00:00Z",
      "to": "2025-01-17T23:59:59Z"
    }
  },
  "options": {
    "limit": 20,
    "offset": 0,
    "sort_by": "importance",
    "sort_order": "desc",
    "include_embeddings": false
  }
}
```

**Response:**

```json
{
  "results": [
    {
      "memory_id": "mem-a1b2c3d4",
      "memory_type": "episodic",
      "content": { "summary": "User asked about project timeline" },
      "importance": 0.7,
      "score": 0.92,
      "created_at": "2025-01-17T12:00:00Z"
    }
  ],
  "total": 1,
  "has_more": false
}
```

### 9.2 Vector Search

**Method:** `memories/vector_search`

Semantic similarity search using embeddings.

**Parameters:**

```json
{
  "query_vector": [0.012, -0.034, 0.078, ...],
  "memory_types": ["episodic", "semantic"],
  "top_k": 10,
  "min_score": 0.7,
  "filter": {
    "tags": ["deployment"],
    "importance_min": 0.3
  }
}
```

**Response:**

```json
{
  "results": [
    {
      "memory_id": "mem-a1b2c3d4",
      "score": 0.89,
      "content": { "summary": "User asked about project timeline" },
      "memory_type": "episodic"
    }
  ]
}
```

### 9.3 Full-Text Search

**Method:** `memories/fulltext_search`

Traditional keyword-based search.

**Parameters:**

```json
{
  "query": "deployment AND (staging OR production)",
  "memory_types": ["procedural"],
  "limit": 10
}
```

### 9.4 Get Recent Memories

**Method:** `memories/recent`

Retrieve the most recent memories.

**Parameters:**

```json
{
  "memory_types": ["episodic"],
  "limit": 50,
  "since": "2025-01-16T00:00:00Z"
}
```

### 9.5 List by Tags

**Method:** `memories/by_tags`

Retrieve memories matching specific tags.

**Parameters:**

```json
{
  "tags": ["deployment", "critical"],
  "match_all": true,
  "limit": 20
}
```

---

## 10. Synchronization

### 10.1 Sync Protocol

The sync protocol enables multi-agent and multi-server memory consistency.

**Method:** `sync/push`

Push local changes to the server.

```json
{
  "changes": [
    {
      "memory_id": "mem-new",
      "operation": "create",
      "data": { ... },
      "timestamp": "2025-01-17T12:00:00Z",
      "vector_clock": { "agent-1": 5, "agent-2": 3 }
    }
  ],
  "last_sync_timestamp": "2025-01-17T11:00:00Z"
}
```

**Method:** `sync/pull`

Pull remote changes from the server.

```json
{
  "since": "2025-01-17T11:00:00Z",
  "limit": 100
}
```

### 10.2 Conflict Resolution

| Strategy | Description |
|----------|-------------|
| **Last-Write-Wins (LWW)** | The most recent write (by timestamp) is accepted |
| **Merge** | Content is merged using CRDT or custom merge logic |
| **Manual** | Conflict is flagged for manual resolution |

### 10.3 Event Notifications

The server can push notifications for memory changes:

| Notification | Description |
|--------------|-------------|
| `memories/created` | A new memory was created |
| `memories/updated` | An existing memory was updated |
| `memories/deleted` | A memory was deleted |
| `memories/synced` | A sync operation completed |
| `memories/conflict` | A conflict was detected |

---

## 11. Security & Access Control

### 11.1 Authentication

| Method | Description |
|--------|-------------|
| **Bearer Token** | `Authorization: Bearer <token>` |
| **API Key** | `X-API-Key: <key>` |
| **Mutual TLS** | Client certificate authentication |

### 11.2 Authorization

Access control is namespace-scoped.

```json
{
  "namespace": "default",
  "permissions": {
    "agent-123": ["read", "write", "delete"],
    "agent-456": ["read"]
  }
}
```

### 11.3 Encryption

- **In Transit**: TLS 1.3 (required for remote transports).
- **At Rest**: AES-256-GCM encryption for stored memory content.

### 11.4 Audit Logging

All memory operations should be logged with:

- Agent ID
- Operation type
- Memory ID
- Timestamp
- Namespace
- Result (success/failure)

---

## 12. Error Handling

### 12.1 Standard Error Codes

| Code | Message | Description |
|------|---------|-------------|
| `-32700` | Parse error | Invalid JSON |
| `-32600` | Invalid request | Malformed request object |
| `-32601` | Method not found | Unknown method |
| `-32602` | Invalid params | Missing or invalid parameters |
| `-32603` | Internal error | Server-side error |
| `-32000` | Memory not found | Requested memory does not exist |
| `-32001` | Memory already exists | Duplicate memory ID |
| `-32002` | Permission denied | Agent lacks required permissions |
| `-32003` | Rate limited | Too many requests |
| `-32004` | Memory too large | Content exceeds max size |
| `-32005` | Batch limit exceeded | Too many operations in batch |
| `-32006` | Namespace not found | Unknown namespace |
| `-32007` | Conflict | Memory update conflict detected |

### 12.2 Retry Strategy

Clients should implement exponential backoff for retryable errors:

- **429 (Rate Limited)**: Retry after `Retry-After` header.
- **500 (Internal Error)**: Retry with backoff (1s, 2s, 4s, 8s, max 60s).
- **503 (Service Unavailable)**: Retry with backoff.

---

## 13. Versioning & Evolution

### 13.1 Protocol Versioning

The protocol uses **semantic versioning** (`MAJOR.MINOR.PATCH`):

- **MAJOR**: Breaking changes to message format or semantics.
- **MINOR**: Backward-compatible additions (new methods, fields).
- **PATCH**: Backward-compatible bug fixes.

### 13.2 Backward Compatibility

- Servers must support clients at the same MAJOR version.
- Unknown fields in requests/responses must be ignored (not rejected).
- New methods must not break existing clients.

### 13.3 Deprecation Policy

- Deprecated features are announced with a `deprecated` flag in server capabilities.
- Deprecated features are supported for at least 2 MINOR versions.
- Removal is communicated via a `sunset` field with a target date.

---

## 14. Appendix

### 14.1 Quick Start Example

**Client Initialization (stdio):**

```json
→ {"jsonrpc":"2.0","id":"1","method":"initialize","params":{"protocol_version":"1.0.0","client_info":{"name":"my-agent","version":"1.0.0"},"capabilities":{"memory_types":["episodic","semantic"]}}}
← {"jsonrpc":"2.0","id":"1","result":{"server_info":{"name":"mem-mcp-server","version":"1.0.0"},"capabilities":{"memory_types":["episodic","semantic","procedural"],"supports_vector_search":true}}}
```

**Create a Memory:**

```json
→ {"jsonrpc":"2.0","id":"2","method":"memories/create","params":{"memory_type":"episodic","content":{"summary":"First memory","details":"Hello world"},"tags":["test"],"importance":0.5},"meta":{"agent_id":"agent-1","namespace":"default"}}
← {"jsonrpc":"2.0","id":"2","result":{"memory_id":"mem-001","created_at":"2025-01-17T12:00:00Z","version":1}}
```

**Search Memories:**

```json
→ {"jsonrpc":"2.0","id":"3","method":"memories/search","params":{"query":{"text":"hello"},"options":{"limit":10}}}
← {"jsonrpc":"2.0","id":"3","result":{"results":[{"memory_id":"mem-001","memory_type":"episodic","content":{"summary":"First memory","details":"Hello world"},"importance":0.5,"score":0.85}],"total":1,"has_more":false}}
```

### 14.2 Glossary

| Term | Definition |
|------|------------|
| **Agent** | An AI entity that interacts with the memory server |
| **Embedding** | A vector representation of memory content for similarity search |
| **JSON-RPC** | A remote procedure call protocol encoded in JSON |
| **Memory** | A discrete unit of stored information |
| **Namespace** | A logical partition for multi-tenant isolation |
| **Session** | A continuous interaction period between agent and server |
| **Vector Clock** | A mechanism for tracking causality in distributed systems |

### 14.3 References

- [JSON-RPC 2.0 Specification](https://www.jsonrpc.org/specification)
- [Model Context Protocol (MCP)](https://modelcontextprotocol.io/)
- [Semantic Versioning 2.0.0](https://semver.org/)

---

> **License:** MIT  
> **Maintainer:** UnionAgents Team  
> **Repository:** [https://github.com/***REMOVED***/mem-mcp](https://github.com/***REMOVED***/mem-mcp)
