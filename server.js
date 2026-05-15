const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);
const fs = require('fs');
const path = require('path');

// Настройки
const PORT = process.env.PORT || 3000;
const USERS_FILE = './data/users.json';
const MESSAGES_FILE = './data/messages.json';

// Создаем файлы данных, если их нет
if (!fs.existsSync(USERS_FILE)) {
    fs.writeFileSync(USERS_FILE, JSON.stringify([]));
}
if (!fs.existsSync(MESSAGES_FILE)) {
    fs.writeFileSync(MESSAGES_FILE, JSON.stringify([]));
}

// Функции для работы с данными
function getUsers() {
    return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
}

function saveUser(username, password) {
    const users = getUsers();
    users.push({ username, password, id: Date.now() });
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

function getMessages() {
    return JSON.parse(fs.readFileSync(MESSAGES_FILE, 'utf8'));
}

function saveMessage(message) {
    const messages = getMessages();
    messages.push(message);
    fs.writeFileSync(MESSAGES_FILE, JSON.stringify(messages, null, 2));
}

// Раздача статических файлов
app.use(express.static('public'));
app.use(express.json());

// API для регистрации
app.post('/register', (req, res) => {
    const { username, password } = req.body;
    const users = getUsers();
    
    if (users.find(u => u.username === username)) {
        return res.json({ success: false, message: 'Пользователь уже существует' });
    }
    
    saveUser(username, password);
    res.json({ success: true });
});

// API для входа
app.post('/login', (req, res) => {
    const { username, password } = req.body;
    const users = getUsers();
    const user = users.find(u => u.username === username && u.password === password);
    
    if (user) {
        res.json({ success: true, username: user.username });
    } else {
        res.json({ success: false, message: 'Неверный логин или пароль' });
    }
});

// API для получения сообщений
app.get('/messages', (req, res) => {
    res.json(getMessages());
});

// WebSocket соединения
io.on('connection', (socket) => {
    console.log('Пользователь подключился');
    
    // Отправка нового сообщения
    socket.on('sendMessage', (data) => {
        const message = {
            username: data.username,
            text: data.text,
            time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
            id: Date.now()
        };
        
        saveMessage(message);
        io.emit('newMessage', message); // Отправляем всем
    });
    
    socket.on('disconnect', () => {
        console.log('Пользователь отключился');
    });
});

// Запуск сервера
http.listen(PORT, () => {
    console.log(`Сервер запущен на http://localhost:${PORT}`);
});