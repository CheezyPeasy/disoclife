// Socket connection
const socket = io();

// State management
const state = {
    currentUser: null,
    currentServer: null,
    currentChannel: null,
    currentDMUser: null,
    servers: [],
    channels: [],
    messages: [],
    dmMessages: {},
    onlineUsers: [],
    isDMMode: false
};

// Elements
const loginScreen = document.getElementById('login-screen');
const chatScreen = document.getElementById('chat-screen');
const usernameInput = document.getElementById('username-input');
const joinBtn = document.getElementById('join-btn');
const serversList = document.getElementById('servers-list');
const channelsList = document.getElementById('channels-list');
const messagesContainer = document.getElementById('messages-container');
const messageInput = document.getElementById('message-input');
const sendBtn = document.getElementById('send-btn');
const currentUsernameEl = document.getElementById('current-username');
const createServerBtn = document.getElementById('create-server-btn');
const createServerModal = document.getElementById('create-server-modal');
const createChannelBtn = document.getElementById('create-channel-btn');
const createChannelModal = document.getElementById('create-channel-modal');
const directMessagesBtn = document.getElementById('direct-messages-btn');
const dmList = document.getElementById('dm-list');
const channelsHeader = document.getElementById('channels-header');
const channelName = document.getElementById('channel-name');
const serverName = document.getElementById('server-name');
const onlineUsersEl = document.getElementById('online-users');
const startDMModal = document.getElementById('start-dm-modal');

// Event listeners
joinBtn.addEventListener('click', joinChat);
usernameInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') joinChat();
});

createServerBtn.addEventListener('click', () => {
    openModal('create-server-modal');
});

createChannelBtn.addEventListener('click', () => {
    if (!state.currentServer) {
        alert('Please select a server first');
        return;
    }
    openModal('create-channel-modal');
});

directMessagesBtn.addEventListener('click', showDirectMessages);

// Join chat with username
function joinChat() {
    const username = usernameInput.value.trim();
    if (!username) {
        alert('Please enter a username');
        return;
    }

    if (username.length > 20) {
        alert('Username must be 20 characters or less');
        return;
    }

    state.currentUser = username;
    socket.emit('join', username);

    // Switch screens
    loginScreen.classList.remove('active');
    chatScreen.classList.add('active');
    currentUsernameEl.textContent = username;
}

// Socket events

// Receive servers list
socket.on('servers_list', (serverList) => {
    state.servers = serverList;
    renderServers();
});

// Receive new server
socket.on('server_created', (newServer) => {
    state.servers.push(newServer);
    renderServers();
});

// Receive new channel
socket.on('channel_created', (data) => {
    const server = state.servers.find(s => s.id === data.serverId);
    if (server) {
        server.channels.push(data.channel);
        if (state.currentServer && state.currentServer.id === data.serverId) {
            renderChannels(server);
        }
    }
});

// Receive messages for a channel
socket.on('channel_messages', (data) => {
    state.messages = data.messages;
    renderMessages();
});

// Receive new message
socket.on('new_message', (data) => {
    if (state.currentChannel && state.currentChannel.id === data.channelId) {
        state.messages.push(data.message);
        renderMessages();
    }
});

// Receive direct message
socket.on('new_dm', (message) => {
    if (!state.dmMessages[message.author]) {
        state.dmMessages[message.author] = [];
    }
    state.dmMessages[message.author].push(message);

    if (state.isDMMode && state.currentDMUser === message.author) {
        renderMessages();
    }
});

// Receive DM sent confirmation
socket.on('dm_sent', (message) => {
    if (!state.dmMessages[message.recipient]) {
        state.dmMessages[message.recipient] = [];
    }
    state.dmMessages[message.recipient].push(message);

    if (state.isDMMode && state.currentDMUser === message.recipient) {
        renderMessages();
    }
});

// Receive users list
socket.on('users_list', (users) => {
    state.onlineUsers = users;
    renderUsersList();
});

// Update user list
socket.on('user_list_update', (users) => {
    state.onlineUsers = users;
    renderOnlineUsers();
});

// Render functions
function renderServers() {
    serversList.innerHTML = '';
    state.servers.forEach(server => {
        const div = document.createElement('div');
        div.className = 'server-item';
        if (state.currentServer && state.currentServer.id === server.id) {
            div.classList.add('active');
        }
        div.textContent = server.name;
        div.onclick = () => selectServer(server);
        serversList.appendChild(div);
    });
}

function selectServer(server) {
    state.currentServer = server;
    state.currentChannel = null;
    state.isDMMode = false;
    dmList.style.display = 'none';
    channelsList.style.display = 'block';

    serverName.textContent = server.name;
    channelName.textContent = server.name;
    renderServers();
    renderChannels(server);

    messageInput.disabled = false;
    sendBtn.disabled = false;
    messagesContainer.innerHTML = '<div class="welcome-message"><h2>' + server.name + '</h2><p>Select a channel to start chatting</p></div>';
}

function renderChannels(server) {
    channelsList.innerHTML = '';
    if (server.channels) {
        server.channels.forEach(channel => {
            const div = document.createElement('div');
            div.className = 'channel-item';
            if (state.currentChannel && state.currentChannel.id === channel.id) {
                div.classList.add('active');
            }
            div.textContent = channel.name;
            div.onclick = () => selectChannel(channel);
            channelsList.appendChild(div);
        });
    }
}

function selectChannel(channel) {
    state.currentChannel = channel;
    state.isDMMode = false;
    state.messages = [];

    channelName.textContent = channel.name;
    renderChannels(state.currentServer);

    // Request messages from server
    socket.emit('get_channel_messages', channel.id);

    renderMessages();
    messageInput.focus();
}

function renderMessages() {
    messagesContainer.innerHTML = '';

    if (state.isDMMode) {
        // Render DM messages
        const messages = state.dmMessages[state.currentDMUser] || [];
        if (messages.length === 0) {
            messagesContainer.innerHTML = '<div class="welcome-message"><h2>Direct Message with ' + state.currentDMUser + '</h2><p>Start the conversation</p></div>';
        } else {
            messages.forEach(msg => {
                const messageEl = createMessageElement(msg);
                messagesContainer.appendChild(messageEl);
            });
        }
    } else {
        // Render channel messages
        if (state.messages.length === 0) {
            messagesContainer.innerHTML = '<div class="welcome-message"><h2>No messages yet</h2><p>Be the first to send a message!</p></div>';
        } else {
            state.messages.forEach(msg => {
                const messageEl = createMessageElement(msg);
                messagesContainer.appendChild(messageEl);
            });
        }
    }

    // Scroll to bottom
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function createMessageElement(msg) {
    const div = document.createElement('div');
    div.className = 'message';

    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.textContent = msg.author.charAt(0).toUpperCase();
    avatar.style.background = generateColorFromName(msg.author);

    const content = document.createElement('div');
    content.className = 'message-content';

    const header = document.createElement('div');
    header.className = 'message-header';

    const authorEl = document.createElement('span');
    authorEl.className = 'message-author';
    authorEl.textContent = msg.author;

    const timeEl = document.createElement('span');
    timeEl.className = 'message-timestamp';
    timeEl.textContent = formatTime(new Date(msg.timestamp));

    header.appendChild(authorEl);
    header.appendChild(timeEl);

    const textEl = document.createElement('div');
    textEl.className = 'message-text';
    textEl.textContent = msg.content;

    content.appendChild(header);
    content.appendChild(textEl);

    div.appendChild(avatar);
    div.appendChild(content);

    return div;
}

function renderOnlineUsers() {
    onlineUsersEl.innerHTML = '';
    if (state.onlineUsers.length > 0) {
        const title = document.createElement('div');
        title.style.color = 'var(--text-secondary)';
        title.style.fontSize = '0.85em';
        title.textContent = `Online (${state.onlineUsers.length})`;
        onlineUsersEl.appendChild(title);

        state.onlineUsers.forEach(user => {
            if (user.username !== state.currentUser) {
                const badge = document.createElement('div');
                badge.className = 'user-badge';

                const indicator = document.createElement('div');
                indicator.className = 'online-indicator';

                const name = document.createElement('span');
                name.textContent = user.username;

                badge.appendChild(indicator);
                badge.appendChild(name);
                onlineUsersEl.appendChild(badge);
            }
        });
    }
}

function renderUsersList() {
    const usersList = document.getElementById('users-list');
    usersList.innerHTML = '';

    if (state.onlineUsers.length === 0) {
        usersList.innerHTML = '<p style="color: var(--text-secondary); text-align: center;">No other users online</p>';
        return;
    }

    state.onlineUsers.forEach(user => {
        if (user.username !== state.currentUser) {
            const div = document.createElement('div');
            div.className = 'user-list-item';

            const indicator = document.createElement('div');
            indicator.className = 'online-indicator';

            const name = document.createElement('span');
            name.textContent = user.username;

            div.appendChild(indicator);
            div.appendChild(name);
            div.onclick = () => startDMWithUser(user);

            usersList.appendChild(div);
        }
    });
}

function showDirectMessages() {
    state.isDMMode = true;
    dmList.style.display = 'block';
    channelsList.style.display = 'none';

    channelName.textContent = 'Direct Messages';
    serverName.textContent = 'Direct Messages';
    socket.emit('get_users');

    if (state.currentDMUser) {
        renderMessages();
    } else {
        messagesContainer.innerHTML = '<div class="welcome-message"><h2>Direct Messages</h2><p>Select a user to message</p></div>';
    }
}

function startDMWithUser(user) {
    state.currentDMUser = user.username;
    state.isDMMode = true;

    channelName.textContent = user.username;

    // Initialize DM storage if needed
    if (!state.dmMessages[user.username]) {
        state.dmMessages[user.username] = [];
    }

    renderMessages();
    messageInput.focus();
    closeModal('start-dm-modal');
}

function sendMessage() {
    const content = messageInput.value.trim();
    if (!content) return;

    if (state.isDMMode) {
        if (!state.currentDMUser) {
            alert('Please select a user to message');
            return;
        }
        socket.emit('send_dm', {
            content: content,
            recipientUsername: state.currentDMUser
        });
    } else {
        if (!state.currentChannel) {
            alert('Please select a channel first');
            return;
        }
        socket.emit('send_message', {
            content: content,
            channelId: state.currentChannel.id,
            serverId: state.currentServer.id
        });
    }

    messageInput.value = '';
    messageInput.focus();
}

function createServer() {
    const name = document.getElementById('new-server-name').value.trim();
    if (!name) {
        alert('Please enter a server name');
        return;
    }

    socket.emit('create_server', name);
    document.getElementById('new-server-name').value = '';
    closeModal('create-server-modal');
}

function createChannel() {
    const name = document.getElementById('new-channel-name').value.trim();
    if (!name) {
        alert('Please enter a channel name');
        return;
    }

    socket.emit('create_channel', {
        serverId: state.currentServer.id,
        channelName: name
    });
    document.getElementById('new-channel-name').value = '';
    closeModal('create-channel-modal');
}

function logout() {
    if (confirm('Are you sure you want to logout?')) {
        state.currentUser = null;
        state.currentServer = null;
        state.currentChannel = null;
        state.messages = [];
        state.servers = [];

        loginScreen.classList.add('active');
        chatScreen.classList.remove('active');

        usernameInput.value = '';
        usernameInput.focus();
    }
}

// Modal functions
function openModal(modalId) {
    const modal = document.getElementById(modalId);
    modal.classList.add('active');

    if (modalId === 'start-dm-modal') {
        socket.emit('get_users');
    }
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    modal.classList.remove('active');
}

// Close modal when clicking outside
document.querySelectorAll('.modal').forEach(modal => {
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.classList.remove('active');
        }
    });
});

// Utility functions
function formatTime(date) {
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) return 'now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
    return date.toLocaleDateString();
}

function generateColorFromName(name) {
    const colors = [
        'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
        'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
        'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
        'linear-gradient(135deg, #fa709a 0%, #fee140 100%)',
        'linear-gradient(135deg, #30cfd0 0%, #330867 100%)',
        'linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)',
        'linear-gradient(135deg, #ff9a56 0%, #ff6a88 100%)',
    ];

    let hash = 0;
    for (let i = 0; i < name.length; i++) {
        hash = ((hash << 5) - hash) + name.charCodeAt(i);
        hash = hash & hash;
    }

    return colors[Math.abs(hash) % colors.length];
}

// Handle Enter key in message input
function handleKeyPress(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
}
