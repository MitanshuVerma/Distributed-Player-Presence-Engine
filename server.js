const http = require('http');
const WebSocket = require('ws');
const { Client } = require('pg');
const { createClient } = require('redis');

// Initialize database client
const dbClient = new Client({
  user: 'presence_user',
  host: process.env.DB_HOST || 'localhost',
  database: 'presence_db',
  password: 'presence_password',
  port: 5432,
});

dbClient.connect().catch(err => {
  console.error('Database connection error:', err);
  process.exit(1);
});

// Initialize Redis clients (we need two: one for publishing, one for subscribing)
const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
const redisPub = createClient({ url: redisUrl });
const redisSub = createClient({ url: redisUrl });

Promise.all([redisPub.connect(), redisSub.connect()])
  .then(() => {
    console.log('Connected to Redis for Pub/Sub');
    
    // Subscribe to the global presence updates channel
    redisSub.subscribe('presence_updates', (message) => {
      try {
        const { userId, status } = JSON.parse(message);
        
        // Let's see if any of their friends are connected to OUR node.
        dbClient.query('SELECT user_id FROM friendships WHERE friend_id = $1', [userId])
          .then(res => {
            const friendsOfUser = res.rows.map(r => r.user_id);
            
            // Push the update to any of those friends who are connected locally
            for (const friendId of friendsOfUser) {
              const friendWs = activeConnections.get(friendId);
              if (friendWs && friendWs.readyState === WebSocket.OPEN) {
                friendWs.send(JSON.stringify({
                  type: 'status_update',
                  user_id: userId,
                  status: status
                }));
              }
            }
          })
          .catch(err => console.error('Error fetching friends for broadcast:', err));
      } catch (err) {
        console.error('Error parsing Redis message:', err);
      }
    }).catch(err => console.error('Error subscribing to Redis channel:', err));
  })
  .catch(err => {
    console.error('Redis connection error:', err);
    process.exit(1);
  });

// Basic HTTP server for WS attachment
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Player Presence WebSocket Server\n');
});

const wss = new WebSocket.Server({ server });

// Map to track active user connections on THIS specific node: Map<UserId, WebSocket>
const activeConnections = new Map();



wss.on('connection', (ws) => {
  let authenticatedUserId = null;
  let authenticatedPlayerTag = null;

  console.log('New client connected. Waiting for authentication...');

  ws.on('message', async (message) => {
    try {
      const data = JSON.parse(message);

      // Handle Authentication
      if (data.type === 'authenticate') {
        const playerTag = data.player_tag; // Frontend now sends Player Tag
        
        if (!playerTag) {
          ws.send(JSON.stringify({ error: 'Missing player_tag in authentication payload.' }));
          return ws.close(1008, 'Policy Violation: Missing player_tag');
        }

        // Verify user exists in the database
        const userRes = await dbClient.query('SELECT user_id, username FROM users WHERE player_tag = $1', [playerTag]);
        
        if (userRes.rows.length === 0) {
          console.log(`Authentication failed for player_tag: ${playerTag}`);
          ws.send(JSON.stringify({ error: 'User not found.' }));
          return ws.close(1008, 'Policy Violation: Invalid player_tag');
        }

        authenticatedUserId = userRes.rows[0].user_id;
        authenticatedPlayerTag = playerTag;
        
        // Map the UUID to the websocket
        activeConnections.set(authenticatedUserId, ws);
        
        console.log(`User ${userRes.rows[0].username} (${authenticatedPlayerTag}) authenticated successfully.`);

        // Fetch user's friends list, returning both UUID and Player Tag so frontend can render correctly
        const friendsRes = await dbClient.query(`
          SELECT u.user_id, u.player_tag 
          FROM friendships f 
          JOIN users u ON f.friend_id = u.user_id 
          WHERE f.user_id = $1
        `, [authenticatedUserId]);
        
        const friendsList = await Promise.all(friendsRes.rows.map(async row => {
          const status = await redisPub.get(`presence:${row.user_id}`);
          return {
            user_id: row.user_id,
            player_tag: row.player_tag,
            status: status || 'Offline'
          };
        }));

        // Acknowledge connection and send friends list
        ws.send(JSON.stringify({
          type: 'authenticated',
          message: 'Successfully authenticated.',
          friends: friendsList
        }));

      // Handle Status Updates
      } else if (data.type === 'status_update') {
        if (!authenticatedUserId) {
          return ws.send(JSON.stringify({ error: 'Not authenticated. Please authenticate first.' }));
        }

        const newStatus = data.status; // e.g., 'In-Game', 'Online', 'In-Queue'
        console.log(`[Status Update] User ${authenticatedPlayerTag} is now: ${newStatus}`);
        
        // Persist to Redis
        await redisPub.set(`presence:${authenticatedUserId}`, newStatus);

        // Broadcast the update to Redis!
        // This distributes it to ALL nodes in the cluster
        redisPub.publish('presence_updates', JSON.stringify({
          userId: authenticatedUserId,
          status: newStatus
        }));
        
      } else {
         console.warn(`Unknown message type received: ${data.type}`);
      }
    } catch (err) {
      console.error('Error processing message:', err.message);
      ws.send(JSON.stringify({ error: 'Invalid payload format.' }));
    }
  });

  ws.on('close', async () => {
    if (authenticatedUserId) {
      console.log(`User ${authenticatedPlayerTag} disconnected.`);
      
      // Update state to Offline and broadcast
      await redisPub.set(`presence:${authenticatedUserId}`, 'Offline');
      redisPub.publish('presence_updates', JSON.stringify({
        userId: authenticatedUserId,
        status: 'Offline'
      }));

      activeConnections.delete(authenticatedUserId);
    } else {
      console.log('Unauthenticated client disconnected.');
    }
  });
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
  console.log(`WebSocket server listening on ws://localhost:${PORT}`);
});
