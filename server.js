const express = require('express');
const mineflayer = require('mineflayer');

const app = express();
app.use(express.json());
app.use(express.static('public'));

const bots = {}; 
let webClients = [];

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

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

  if (bots[username] && bots[username].bot) {
    return { success: false, message: 'Bu kullanıcı adıyla zaten çalışan bir bot var!' };
  }

  sendToWeb(username, `[Sistem] Sunucuya bağlanılıyor: ${host}`, 'system');

  let bot;
  try {
    bot = mineflayer.createBot({
      host: host || 'tm.knightnw.com',
      port: parseInt(port) || 25565,
      username: username,
      auth: 'offline',
      version: version || '1.20.1',
      checkTimeoutInterval: 30 * 1000 // 30 sn sessiz kalan baglantiyi kopmus say
    });
  } catch (err) {
    sendToWeb(username, `[Hata] Bot başlatılamadı: ${err.message}`, 'error');
    return { success: false, message: err.message };
  }

  let chatTimer = null;
  let moveTimer = null;
  let isInitialSpawn = true;

  bot.on('spawn', () => {
    // Sadece ilk oyuna girişte giriş komutlarını çalıştır (her ışınlanmada tekrar çalışmasın)
    if (isInitialSpawn) {
      isInitialSpawn = false;
      sendToWeb(username, `[Sistem] Oyuna girildi! Giriş komutları başlatılıyor...`, 'system');

      if (password) {
        setTimeout(() => { if (bots[username]?.bot) bot.chat(`/login ${password}`); }, 4000);
      }
      setTimeout(() => { if (bots[username]?.bot) bot.chat('/skyblock'); }, 15000);
      setTimeout(() => { if (bots[username]?.bot) bot.chat('/is join'); }, 26000);
      setTimeout(() => { if (bots[username]?.bot) bot.chat('/is go'); }, 38000);

      // OTO-CHAT (3 Dakikada Bir) - Bağlantı Kontrollü
      if (chatTimer) clearInterval(chatTimer);
      chatTimer = setInterval(() => {
        if (bots[username]?.bot) {
          const b = bots[username].bot;
          // Botun gerçekten oyunda ve paket alıp verebilir durumda olduğunu doğrula
          if (b._client && b._client.state === 'play' && autoChatMsg) {
            try {
              b.chat(autoChatMsg);
              sendToWeb(username, `[Oto-Chat] AFK Yenileme: ${autoChatMsg}`, 'system');
            } catch (e) {
              sendToWeb(username, `[Oto-Chat Hata]: ${e.message}`, 'error');
            }
          } else {
            // Bağlantı koptu ama event tetiklenmediyse botu resetle
            sendToWeb(username, `[Sistem] Bağlantı dondu, bot yeniden başlatılıyor...`, 'error');
            try { b.end(); } catch(e){}
          }
        }
      }, 180000);

      // Fiziksel Hareket (15 Saniyede Bir)
      if (moveTimer) clearInterval(moveTimer);
      moveTimer = setInterval(() => {
        if (bots[username]?.bot && bot.entity) {
          try {
            bot.setControlState('jump', true);
            setTimeout(() => { if (bots[username]?.bot) bot.setControlState('jump', false); }, 500);
            const yaw = (bot.entity.yaw || 0) + 0.5;
            bot.look(yaw, bot.entity.pitch || 0, true);
          } catch(e) {}
        }
      }, 15000);
    }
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
    sendToWeb(username, `[Sistem] Bağlantı koptu! 10 saniye sonra tekrar bağlanılacak...`, 'error');
    if (chatTimer) clearInterval(chatTimer);
    if (moveTimer) clearInterval(moveTimer);
    delete bots[username];

    setTimeout(() => {
      if (!bots[username]) {
        createBotInstance(config);
      }
    }, 10000);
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
      displayName: item.displayName || item.name,
      count: item.count
    }));
    res.json({ success: true, items });
  } else {
    res.status(404).json({ error: 'Bot oyunda veya aktif değil!' });
  }
});

app.post('/api/drop-item', async (req, res) => {
  const { username, slot } = req.body;
  if (bots[username] && bots[username].bot) {
    const botInstance = bots[username].bot;

    if (botInstance.currentWindow) {
      try { botInstance.closeWindow(botInstance.currentWindow); } catch(e) {}
      await sleep(300);
    }

    const item = botInstance.inventory.items().find(i => i.slot === slot);
    if (!item) return res.status(400).json({ error: 'Eşya bulunamadı!' });

    try {
      await botInstance.tossStack(item);
      sendToWeb(username, `[Envanter] ${item.displayName || item.name} yere atıldı.`, 'system');
      res.json({ success: true });
    } catch (err) {
      try {
        await botInstance.clickWindow(slot, 1, 4);
        sendToWeb(username, `[Envanter] ${item.displayName || item.name} yere atıldı.`, 'system');
        res.json({ success: true });
      } catch (err2) {
        res.status(500).json({ error: 'Eşya atılamadı: ' + err2.message });
      }
    }
  } else {
    res.status(400).json({ error: 'Bot aktif değil!' });
  }
});

app.post('/api/drop-all', async (req, res) => {
  const { username } = req.body;
  if (bots[username] && bots[username].bot) {
    const botInstance = bots[username].bot;

    if (botInstance.currentWindow) {
      try { botInstance.closeWindow(botInstance.currentWindow); } catch(e) {}
      await sleep(300);
    }

    const items = botInstance.inventory.items();
    if (items.length === 0) return res.json({ success: true, message: 'Envanter zaten boş!' });

    try {
      for (const item of items) {
        try {
          await botInstance.tossStack(item);
        } catch (e) {
          await botInstance.clickWindow(item.slot, 1, 4);
        }
        await sleep(350);
      }
      sendToWeb(username, `[Envanter] Tüm eşyalar yere atıldı!`, 'system');
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: 'Eşyalar atılırken hata: ' + err.message });
    }
  } else {
    res.status(400).json({ error: 'Bot aktif değil!' });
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

// Render için Ping
app.get('/ping', (req, res) => res.send('Bot canlı!'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Web Sunucusu Aktif: ${PORT}`);
});
