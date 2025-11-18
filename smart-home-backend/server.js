const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const cors = require('cors');

const app = express();
const server = http.createServer(app);

// WebSocket server
const wsServer = new WebSocket.Server({ server, path: '/ws' });

const connectedClients = new Set();
let arduinoConnection = null;
let lastArduinoState = {};
let isShuttingDown = false;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// REST API endpoints
app.get('/api/status', (req, res) => {
  res.json({
    arduinoConnected: arduinoConnection !== null,
    state: lastArduinoState,
    clients: connectedClients.size,
    timestamp: new Date().toISOString()
  });
});

app.post('/api/command', (req, res) => {
  const { action, value, ...params } = req.body;
  const command = {
    action,
    value,
    ...params
  };
  
  broadcastToArduino(command);
  broadcastToClients(command);
  res.json({ success: true, command });
});

// WebSocket connection handler
wsServer.on('connection', (ws, req) => {
  const clientId = Math.random().toString(36).substr(2, 9);
  const clientIP = req.socket.remoteAddress;
  
  // Check if this is Arduino or a web client
  const isArduino = clientIP === '::1' || clientIP === '127.0.0.1' || clientIP.includes('192.168');
  
  if (isArduino && !arduinoConnection) {
    console.log('[ARDUINO] Connected!');
    arduinoConnection = ws;
    
    // Send current state to Arduino
    if (Object.keys(lastArduinoState).length > 0) {
      ws.send(JSON.stringify(lastArduinoState));
    }
    
    ws.on('message', (data) => {
      try {
        const state = JSON.parse(data);
        lastArduinoState = state;
        console.log('[ARDUINO] State received:', state);
        
        // Broadcast to all web clients
        broadcastToClients(state);
      } catch (error) {
        console.error('[ARDUINO] Failed to parse message:', error);
      }
    });
    
    ws.on('close', () => {
      console.log('[ARDUINO] Disconnected');
      arduinoConnection = null;
    });
    
    ws.on('error', (error) => {
      console.error('[ARDUINO] Error:', error);
    });
  } else {
    // Web client connection
    connectedClients.add(ws);
    console.log(`[CLIENT] Connected: ${clientId} (Total: ${connectedClients.size})`);
    
    // Send current state to new client
    if (Object.keys(lastArduinoState).length > 0) {
      ws.send(JSON.stringify(lastArduinoState));
    }
    
    ws.on('message', (data) => {
      try {
        const command = JSON.parse(data);
        console.log(`[COMMAND] From ${clientId}:`, command);
        
        // Validate command
        if (!command.action) {
          ws.send(JSON.stringify({ error: 'Missing action' }));
          return;
        }
        
        // Forward to Arduino
        broadcastToArduino(command);
        
        // Broadcast to all clients
        broadcastToClients(command);
      } catch (error) {
        console.error(`[ERROR] Failed to parse message from ${clientId}:`, error);
        ws.send(JSON.stringify({ error: 'Invalid JSON' }));
      }
    });
    
    ws.on('close', () => {
      connectedClients.delete(ws);
      console.log(`[CLIENT] Disconnected: ${clientId} (Total: ${connectedClients.size})`);
    });
    
    ws.on('error', (error) => {
      console.error(`[ERROR] WebSocket error for ${clientId}:`, error);
    });
  }
});

// Send command to Arduino
function broadcastToArduino(command) {
  if (arduinoConnection && arduinoConnection.readyState === WebSocket.OPEN) {
    try {
      const message = JSON.stringify(command);
      arduinoConnection.send(message);
      console.log('[ARDUINO] Command sent:', command);
    } catch (error) {
      console.error('[ARDUINO] Failed to send command:', error);
    }
  } else {
    console.warn('[ARDUINO] Not connected, command not sent');
  }
}

// Broadcast to all web clients
function broadcastToClients(data) {
  const message = JSON.stringify(data);
  connectedClients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

// Start server
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`\n🏠 Smart Home Server running on http://localhost:${PORT}`);
  console.log(`📡 WebSocket available at ws://localhost:${PORT}/ws\n`);
});

// Graceful shutdown
function gracefulShutdown() {
  if (isShuttingDown) return;
  isShuttingDown = true;
  
  console.log('\n[SERVER] Shutting down gracefully...');
  
  // Close all web client connections
  connectedClients.forEach(client => {
    client.close(1000, 'Server shutting down');
  });
  connectedClients.clear();
  
  // Close Arduino connection
  if (arduinoConnection) {
    arduinoConnection.close(1000, 'Server shutting down');
    arduinoConnection = null;
  }
  
  // Close the WebSocket server
  wsServer.close(() => {
    console.log('[SERVER] WebSocket server closed');
  });
  
  // Close the HTTP server
  server.close(() => {
    console.log('[SERVER] HTTP server closed');
    process.exit(0);
  });
  
  // Force exit after 10 seconds if still running
  setTimeout(() => {
    console.error('[SERVER] Force closing after timeout');
    process.exit(1);
  }, 10000);
}

process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);