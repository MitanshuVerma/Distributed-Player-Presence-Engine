# Distributed Player Presence Engine

## Overview
The **Player Presence Engine** is a full-stack, real-time distributed system designed to track and broadcast player statuses (Online, In-Queue, In-Game) to their friends list. 

Built with the same architectural patterns used in modern game backend platforms (like Riot Games' Player Platform), this project leverages **Node.js WebSockets** for low-latency communication and **Redis Pub/Sub** for horizontally scalable, cross-server broadcasting.

## Architecture

```mermaid
graph TD
    Client1[Frontend Client A] <-->|WebSocket| Node1[Node.js Server Instance 1]
    Client2[Frontend Client B] <-->|WebSocket| Node2[Node.js Server Instance 2]
    
    Node1 -->|Query/Auth| PG[(PostgreSQL)]
    Node2 -->|Query/Auth| PG
    
    Node1 <-->|Pub/Sub Channel| Redis[(Redis Broker)]
    Node2 <-->|Pub/Sub Channel| Redis
```

### 1. The Database Layer (PostgreSQL)
We use PostgreSQL as our source of truth. It stores:
- **Users**: Identified by a secure `UUID` primary key, but authenticated using realistic `riot_id`s (e.g., `Faker#NA1`).
- **Friendships**: A mapping table (`user_id`, `friend_id`) to track who is allowed to receive whose presence updates.

### 2. The Real-Time Layer (Node.js & WebSockets)
The core of the engine. When a player logs in:
1. They establish a persistent `ws://` WebSocket connection to the Node.js server.
2. The server authenticates their `riot_id` against PostgreSQL.
3. The server fetches their friends list and sends an immediate acknowledgment.
4. The server keeps their socket connection alive in an in-memory `Map`.

### 3. The Distributed Broadcast Layer (Redis)
If we only had one Node.js server, an in-memory Map would be enough. But game servers need to handle millions of players, requiring multiple server instances. 
- **The Problem:** If Faker connects to Server A, and ShowMaker connects to Server B, how does Server B know when Faker changes his status?
- **The Solution:** Redis Pub/Sub! When Faker changes his status to "In-Game", Server A publishes a message to a global Redis channel called `presence_updates`. Server B is subscribed to that channel, receives the update instantly, realizes ShowMaker (Faker's friend) is connected locally, and pushes the update to ShowMaker's screen.

### 4. The Frontend Client (React + Vite)
A sleek, dark-themed React application built with Vanilla CSS and modern web design principles. It establishes the WebSocket connection, manages the local state of the friends list, and dynamically renders color-coded status badges as real-time updates flow in from the backend.

## Tech Stack Summary
- **Frontend**: React, Vite, Lucide Icons
- **Backend**: Node.js, `ws` (WebSockets)
- **Database**: PostgreSQL (Relational Data), Redis (In-Memory Pub/Sub)
- **Infrastructure**: Docker, Docker Compose

## Advanced Edge Cases Handled
This project handles real-world gaming edge cases out of the box:
- **State Persistence (The "Late Joiner")**: When a player logs in, the backend immediately queries Redis for the cached status of all their friends, ensuring they don't miss updates that happened while they were offline.
- **Disconnect Handling**: If a player's internet drops or they close their browser, the WebSocket `on('close')` event fires, immediately broadcasting an "Offline" status to their friends list to prevent them from appearing permanently "In-Game".

## What's Next (Future Improvements)
To take this project even closer to a production-ready system, consider adding:
1. **Heartbeats**: Implement a WebSocket ping/pong system to actively drop dead or zombie connections.
2. **Authentication**: Upgrade from raw `riot_id` login to a secure JWT-based authentication flow.
3. **Cloud Deployment**: Move the infrastructure from local Docker containers to a managed cloud provider (e.g. Render, AWS, or Railway).
