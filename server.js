const express = require('express');
const mineflayer = require('mineflayer');

const app = express();
app.use(express.json());
app.use(express.static('public'));

// ===================================================
// SUNUCU VE BOT AYARLARIN
// ===================================================
const CONFIG = {
  host: 'tm.knightnw.com',      // Sunucu IP
  port: 25565,                  // Port
  username: 'mistikhanim',      // Botun nicki
  password: 'salakmustafa',     // Şifre
  auth: 'offline',
  
  // AFK DÜŞMEME MESAJI (4 dakikada bir yavaşça atar)
  autoChatMsg: '/is go',
  autoChatInterval: 240000      // 240000 ms = 4 Dakika
};

let bot = null;
let chatTimer = null;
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

function startBot() {
  console.log(`[${CONFIG.username}] Sunucuya bağlanılıyor: ${CONFIG.host}`);
  sendToWeb(`[Sistem] Sunucuya bağlanılıyor: ${CONFIG.host}`);

  bot = mineflayer.createBot({
    host: CONFIG.host,
    port: parseInt(CONFIG.port),
    username: CONFIG.username,
    auth: CONFIG.auth
  });

  bot.on('spawn', () => {
    console.log(`[${CONFIG.username}] Oyuna girdi! Yavaş komut dizisi başladı...`);
    sendToWeb(`[Sistem] Oyuna girildi! Anti-Spam korumalı yavaş giriş yapılıyor...`);

    // 1. Adım: 4. saniyede /login
    setTimeout(() => {
      if (bot) {
        bot.chat(`/login ${CONFIG.password}`);
        sendToWeb(`[Oto-Komut] /login atıldı.`);
      }
    }, 4000);

    // 2. Adım: 10. saniyede /skyblock (6 saniye sonra)
    setTimeout(() => {
      if (bot) {
        bot.chat('/skyblock');
        sendToWeb(`[Oto-Komut] /skyblock atıldı.`);
      }
    }, 10000);

    // 3. Adım: 16. saniyede /is join (6 saniye sonra)
    setTimeout(() => {
      if (bot) {
        bot.chat('/is join');
        sendToWeb(`[Oto-Komut] /is join atıldı.`);
      }
    }, 16000);

    // 4. Adım: 22. saniyede /is go (6 saniye sonra)
    setTimeout(() => {
      if (bot) {
        bot.chat('/is go');
        sendToWeb(`[Oto-Komut] /is go atıldı.`);
      }
    }, 22000);

    // OTO AFK KORUMASI (4 dakikada bir tek komut)
    if (chatTimer) clearInterval(chatTimer);
    chatTimer = setInterval(() => {
      if (bot && bot.entity) {
        bot.chat(CONFIG.autoChatMsg);
        sendToWeb(`[Oto-Chat] AFK Yenileme: ${CONFIG.autoChatMsg}`);
      }
    }, CONFIG.autoChatInterval);
  });

  bot.on('message', (jsonMsg) => {
    const text = jsonMsg.toString().trim();
    if (text) {
      console.log(`[MC] ${text}`);
      sendToWeb(text);
    }
  });

  bot.on('end', () => {
    sendToWeb(`[Sistem] Bağlantı koptu! 15 saniye sonra tekrar girilecek...`);
    if (chatTimer) clearInterval(chatTimer);
    setTimeout(startBot, 15000);
  });

  bot.on('error', (err) => {
    sendToWeb(`[Hata] ${err.message}`);
    if (chatTimer) clearInterval(chatTimer);
  });
}

app.get('/ping', (req, res) => res.send('Bot canlı!'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Web Sunucusu Aktif: ${PORT}`);
  startBot();
});
