const express = require('express');
const mineflayer = require('mineflayer');

const app = express();
app.use(express.json());
app.use(express.static('public'));

// ===================================================
// SUNUCU VE BOT AYARLARIN
// ===================================================
const CONFIG = {
  host: 'tm.knightnw.com',
  port: 25565,
  username: 'mistikhanim',
  password: 'salakmustafa',
  auth: 'offline',
  version: '1.20.1',             // Paket uyumu için 1.20.1
  
  autoChatMsg: '/is go',
  autoChatInterval: 180000      // 3 Dakikada bir (AFK kalmamak için en güvenli süre)
};

let bot = null;
let chatTimer = null;
let moveTimer = null;
let webClients = [];

app.get('/api/chat-stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  webClients.push(res);

  req.on('close', () => {
    webClients = webClients.filter(client => client !== res);
  });
});

function sendToWeb(message) {
  webClients.forEach(client => {
    client.write(`data: ${JSON.stringify(message)}\n\n`);
  });
}

// WEB SİTESİNDEN OYUNA MESAJ / KOMUT GÖNDERME ENDPOINTI
app.post('/api/send-chat', (req, res) => {
  const { message } = req.body;
  if (bot && message) {
    try {
      bot.chat(message);
      sendToWeb(`[Siteden Gönderildi]: ${message}`);
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  } else {
    res.status(400).json({ error: 'Bot henüz oyunda değil!' });
  }
});

function startBot() {
  console.log(`[${CONFIG.username}] Sunucuya 1.20.1 sürümüyle bağlanılıyor: ${CONFIG.host}`);
  sendToWeb(`[Sistem] Sunucuya 1.20.1 sürümüyle bağlanılıyor: ${CONFIG.host}`);

  if (chatTimer) clearInterval(chatTimer);
  if (moveTimer) clearInterval(moveTimer);

  bot = mineflayer.createBot({
    host: CONFIG.host,
    port: parseInt(CONFIG.port),
    username: CONFIG.username,
    auth: CONFIG.auth,
    version: CONFIG.version
  });

  bot.on('spawn', () => {
    sendToWeb(`[Sistem] Oyuna başarıyla girildi! Komutlar başlatılıyor...`);

    // 1. Adım: 5. saniyede /login
    setTimeout(() => {
      if (bot) {
        bot.chat(`/login ${CONFIG.password}`);
        sendToWeb(`[Oto-Komut] /login atıldı.`);
      }
    }, 5000);

    // 2. Adım: 17. saniyede /skyblock
    setTimeout(() => {
      if (bot) {
        bot.chat('/skyblock');
        sendToWeb(`[Oto-Komut] /skyblock atıldı.`);
      }
    }, 17000);

    // 3. Adım: 29. saniyede /is join
    setTimeout(() => {
      if (bot) {
        bot.chat('/is join');
        sendToWeb(`[Oto-Komut] /is join atıldı.`);
      }
    }, 29000);

    // 4. Adım: 41. saniyede /is go
    setTimeout(() => {
      if (bot) {
        bot.chat('/is go');
        sendToWeb(`[Oto-Komut] /is go atıldı.`);
      }
    }, 41000);

    // OTO AFK MESAJI (3 dakikada bir kesintisiz çalışır)
    if (chatTimer) clearInterval(chatTimer);
    chatTimer = setInterval(() => {
      if (bot) {
        try {
          bot.chat(CONFIG.autoChatMsg);
          sendToWeb(`[Oto-Chat] AFK Yenileme: ${CONFIG.autoChatMsg}`);
        } catch (e) {
          console.log('Oto chat hatası:', e);
        }
      }
    }, CONFIG.autoChatInterval);

    // FİZİKSEL ANTİ-AFK (15 saniyede bir hafif hareket)
    if (moveTimer) clearInterval(moveTimer);
    moveTimer = setInterval(() => {
      if (bot && bot.entity) {
        bot.setControlState('jump', true);
        setTimeout(() => { if (bot) bot.setControlState('jump', false); }, 500);
        
        const yaw = bot.entity.yaw + 0.5;
        const pitch = bot.entity.pitch;
        bot.look(yaw, pitch, true);
      }
    }, 15000);
  });

  // CHAT MESAJLARI
  bot.on('message', (jsonMsg) => {
    const text = jsonMsg.toString().trim();
    if (text) {
      sendToWeb(text);
    }
  });

  bot.on('kicked', (reason) => {
    let kickReason = reason;
    try {
      kickReason = typeof reason === 'string' ? reason : JSON.stringify(reason);
    } catch (e) {}
    sendToWeb(`[ATILDI / KICK] Sunucu nedeni: ${kickReason}`);
  });

  bot.on('end', () => {
    sendToWeb(`[Sistem] Bağlantı koptu! 20 saniye sonra tekrar denecek...`);
    if (chatTimer) clearInterval(chatTimer);
    if (moveTimer) clearInterval(moveTimer);
    setTimeout(startBot, 20000);
  });

  bot.on('error', (err) => {
    sendToWeb(`[Hata] ${err.message}`);
    if (chatTimer) clearInterval(chatTimer);
    if (moveTimer) clearInterval(moveTimer);
  });
}

app.get('/ping', (req, res) => res.send('Bot canlı!'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Web Sunucusu Aktif: ${PORT}`);
  startBot();
});
