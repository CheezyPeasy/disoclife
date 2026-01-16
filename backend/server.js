const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

// In-memory storage
const users = new Map(); // userId -> { username, id, status }
const servers = new Map(); // serverId -> { id, name, owner, channels }
const channels = new Map(); // channelId -> { id, name, serverId, messages }
const messages = new Map(); // messageId -> { id, content, author, timestamp, channelId, serverId }
const dmConversations = new Map(); // conversationId -> { id, users, messages }
const directMessages = new Map(); // messageId -> { id, content, author, recipient, timestamp }

let userCounter = 0;
let serverCounter = 0;
let channelCounter = 0;
let messageCounter = 0;
let dmCounter = 0;

// Default server and channels
const createDefaultServer = () => {
  const serverId = `server_${serverCounter++}`;
  const generalChannelId = `channel_${channelCounter++}`;
  const randomChannelId = `channel_${channelCounter++}`;

  channels.set(generalChannelId, {
    id: generalChannelId,
    name: 'general',
    serverId: serverId,
    messages: []
  });

  channels.set(randomChannelId, {
    id: randomChannelId,
    name: 'random',
    serverId: serverId,
    messages: []
  });

  servers.set(serverId, {
    id: serverId,
    name: 'Main Server',
    owner: 'system',
    channels: [generalChannelId, randomChannelId]
  });

  return serverId;
};

const defaultServerId = createDefaultServer();

// Socket.io events
io.on('connection', (socket) => {
  console.log('New client connected:', socket.id);

  // User joins with username
  socket.on('join', (username) => {
    const userId = `user_${userCounter++}`;
    users.set(userId, {
      id: userId,
      username: username,
      status: 'online',
      socketId: socket.id
    });
    socket.userId = userId;
    socket.username = username;

    console.log(`${username} joined with id ${userId}`);

    // Notify all clients about user list update
    io.emit('user_list_update', Array.from(users.values()));
    io.emit('user_joined', { username: username, userId: userId });

    // Send current servers and channels to the user
    const serverList = Array.from(servers.values()).map(server => ({
      ...server,
      channels: server.channels.map(cId => channels.get(cId))
    }));
    socket.emit('servers_list', serverList);
  });

  // Get all messages from a channel
  socket.on('get_channel_messages', (channelId) => {
    const channel = channels.get(channelId);
    if (channel) {
      socket.emit('channel_messages', {
        channelId: channelId,
        messages: channel.messages || []
      });
    }
  });

  // Send message to channel
  socket.on('send_message', (data) => {
    const { content, channelId, serverId } = data;
    const channel = channels.get(channelId);

    if (channel) {
      const messageId = `msg_${messageCounter++}`;
      const message = {
        id: messageId,
        content: content,
        author: socket.username,
        authorId: socket.userId,
        timestamp: new Date(),
        channelId: channelId,
        serverId: serverId
      };

      if (!channel.messages) channel.messages = [];
      channel.messages.push(message);

      // Emit to all clients in the server
      io.emit('new_message', {
        channelId: channelId,
        message: message
      });
    }
  });

  // Create a new server
  socket.on('create_server', (serverName) => {
    const serverId = `server_${serverCounter++}`;
    const generalChannelId = `channel_${channelCounter++}`;

    channels.set(generalChannelId, {
      id: generalChannelId,
      name: 'general',
      serverId: serverId,
      messages: []
    });

    servers.set(serverId, {
      id: serverId,
      name: serverName,
      owner: socket.username,
      channels: [generalChannelId]
    });

    const newServer = {
      id: serverId,
      name: serverName,
      owner: socket.username,
      channels: [channels.get(generalChannelId)]
    };

    io.emit('server_created', newServer);
  });

  // Create a new channel in a server
  socket.on('create_channel', (data) => {
    const { serverId, channelName } = data;
    const server = servers.get(serverId);

    if (server) {
      const channelId = `channel_${channelCounter++}`;
      channels.set(channelId, {
        id: channelId,
        name: channelName,
        serverId: serverId,
        messages: []
      });

      server.channels.push(channelId);

      io.emit('channel_created', {
        serverId: serverId,
        channel: channels.get(channelId)
      });
    }
  });

  // Send direct message
  socket.on('send_dm', (data) => {
    const { content, recipientUsername } = data;
    const messageId = `dm_${messageCounter++}`;

    const dmMessage = {
      id: messageId,
      content: content,
      author: socket.username,
      authorId: socket.userId,
      recipient: recipientUsername,
      timestamp: new Date()
    };

    // Find recipient by username
    let recipientSocketId = null;
    for (let user of users.values()) {
      if (user.username === recipientUsername) {
        recipientSocketId = user.socketId;
        break;
      }
    }

    if (recipientSocketId) {
      io.to(recipientSocketId).emit('new_dm', dmMessage);
      socket.emit('dm_sent', dmMessage);
    }
  });

  // Get all users for DM selection
  socket.on('get_users', () => {
    const userList = Array.from(users.values()).filter(u => u.id !== socket.userId);
    socket.emit('users_list', userList);
  });

  // User disconnect
  socket.on('disconnect', () => {
    if (socket.userId) {
      users.delete(socket.userId);
      io.emit('user_list_update', Array.from(users.values()));
      console.log(`${socket.username} disconnected`);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
