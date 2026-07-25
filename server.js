const express = require('express');
const mineflayer = require('mineflayer');

const app = express();
app.use(express.json());
app.use(express.static('public'));

const bots = {}; 
let webClients = [];

// SSE - Canlı Chat Akışı
app.get('/api/chat-stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  webClients.push(res);

  req.on('close', () => {
    webClients = webClients.filter(client => client !== res);
  });
});

function sendToWeb(botName, message, type = 'normal') {
  webClients.forEach(client => {
    client.write(`data: ${JSON.stringify({ botName, message, type })}\n\n`);
  });
}

function createBotInstance(config) {
  const { username, host, port, password, version, autoChatMsg } = config;

  if (bots[username]) {
    return { success: false, message: 'Bu kullanıcı adıyla zaten çalışan bir bot var!' };
  }

  sendToWeb(username, `[Sistem] Sunucuya bağlanılıyor: ${host}`, 'system');

  const bot = mineflayer.createBot({
    host: host || 'tm.knightnw.com',
    port: parseInt(port) || 25565,
    username: username,
    auth: 'offline',
    version: version || '1.20.1'
  });

  let chatTimer = null;
  let moveTimer = null;

  bot.on('spawn', () => {
    sendToWeb(username, `[Sistem] Oyuna girildi! Giriş komutları başlatılıyor...`, 'system');

    if (password) {
      setTimeout(() => { if (bots[username]) bot.chat(`/login ${password}`); }, 5000);
    }
    setTimeout(() => { if (bots[username]) bot.chat('/skyblock'); }, 17000);
    setTimeout(() => { if (bots[username]) bot.chat('/is join'); }, 29000);
    setTimeout(() => { if (bots[username]) bot.chat('/is go'); }, 41000);

    if (chatTimer) clearInterval(chatTimer);
    chatTimer = setInterval(() => {
      if (bots[username] && autoChatMsg) {
        try {
          bot.chat(autoChatMsg);
          sendToWeb(username, `[Oto-Chat] AFK Yenileme: ${autoChatMsg}`, 'system');
        } catch (e) {}
      }
    }, 180000);

    if (moveTimer) clearInterval(moveTimer);
    moveTimer = setInterval(() => {
      if (bots[username] && bot.entity) {
        bot.setControlState('jump', true);
        setTimeout(() => { if (bots[username] && bot) bot.setControlState('jump', false); }, 500);
        const yaw = (bot.entity.yaw || 0) + 0.5;
        bot.look(yaw, bot.entity.pitch || 0, true);
      }
    }, 15000);
  });

  bot.on('message', (jsonMsg) => {
    const text = jsonMsg.toString().trim();
    if (text) {
      sendToWeb(username, text, 'chat');
    }
  });

  bot.on('kicked', (reason) => {
    let kickReason = typeof reason === 'string' ? reason : JSON.stringify(reason);
    sendToWeb(username, `[ATILDI / KICK] ${kickReason}`, 'error');
  });

  bot.on('end', () => {
    sendToWeb(username, `[Sistem] Bağlantı koptu!`, 'error');
    if (chatTimer) clearInterval(chatTimer);
    if (moveTimer) clearInterval(moveTimer);
  });

  bot.on('error', (err) => {
    sendToWeb(username, `[Hata] ${err.message}`, 'error');
  });

  bots[username] = { bot, config, chatTimer, moveTimer };
  return { success: true };
}

// Varsayılan Bot
createBotInstance({
  username: 'mistikhanim',
  password: 'salakmustafa',
  host: 'tm.knightnw.com',
  port: 25565,
  version: '1.20.1',
  autoChatMsg: '/is go'
});

app.get('/api/bots', (req, res) => {
  const list = Object.keys(bots).map(name => ({ username: name }));
  res.json(list);
});

// API: Bot Envanteri Getir
app.get('/api/inventory/:username', (req, res) => {
  const { username } = req.params;
  if (bots[username] && bots[username].bot) {
    const botInstance = bots[username].bot;
    if (!botInstance.inventory) {
      return res.status(400).json({ error: 'Envanter henüz yüklenemedi!' });
    }
    const items = botInstance.inventory.items().map(item => ({
      slot: item.slot,
      name: item.name,
      displayName: item.displayName,
      count: item.count
    }));
    res.json({ success: true, items });
  } else {
    res.status(404).json({ error: 'Bot bulunamadı veya oyunda değil!' });
  }
});

app.post('/api/add-bot', (req, res) => {
  const { username, password, host, port, version, autoChatMsg } = req.body;
  if (!username) {
    return res.status(400).json({ error: 'Kullanıcı adı gerekli!' });
  }

  const result = createBotInstance({
    username,
    password,
    host: host || 'tm.knightnw.com',
    port: port || 25565,
    version: version || '1.20.1',
    autoChatMsg: autoChatMsg || '/is go'
  });

  if (result.success) {
    res.json({ success: true, message: `${username} botu başlatıldı!` });
  } else {
    res.status(400).json({ error: result.message });
  }
});

app.post('/api/remove-bot', (req, res) => {
  const { username } = req.body;
  if (bots[username]) {
    try {
      if (bots[username].chatTimer) clearInterval(bots[username].chatTimer);
      if (bots[username].moveTimer) clearInterval(bots[username].moveTimer);
      bots[username].bot.quit();
    } catch(e) {}
    delete bots[username];
    sendToWeb(username, `[Sistem] Bot panelden kapatıldı.`, 'system');
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'Bot bulunamadı!' });
  }
});

app.post('/api/send-chat', (req, res) => {
  const { username, message } = req.body;
  if (bots[username] && bots[username].bot) {
    try {
      bots[username].bot.chat(message);
      sendToWeb(username, `[Siteden Gönderildi]: ${message}`, 'user-sent');
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  } else {
    res.status(400).json({ error: 'Seçili bot aktif değil!' });
  }
});

app.get('/ping', (req, res) => res.send('Bot canlı!'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Web Sunucusu Aktif: ${PORT}`);
});
