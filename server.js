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
  
  // AFK DÜŞMEME MESAJI (5 dakikada bir çok yavaşça atar)
  autoChatMsg: '/is go',
  autoChatInterval: 300000      // 300000 ms = 5 Dakika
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
    console.log(`[${CONFIG.username}] Oyuna girdi! Ultra yavaş mod başladı...`);
    sendToWeb(`[Sistem] Oyuna girildi! Anti-Spam için komutlar 12'şer saniye arayla atılacak...`);

    // 1. Adım: 5. saniyede /login
    setTimeout(() => {
      if (bot) {
        bot.chat(`/login ${CONFIG.password}`);
        sendToWeb(`[Oto-Komut] /login atıldı.`);
      }
    }, 5000);

    // 2. Adım: 17. saniyede /skyblock (12 saniye mola)
    setTimeout(() => {
      if (bot) {
        bot.chat('/skyblock');
        sendToWeb(`[Oto-Komut] /skyblock atıldı.`);
      }
    }, 17000);

    // 3. Adım: 29. saniyede /is join (12 saniye mola)
    setTimeout(() => {
      if (bot) {
        bot.chat('/is join');
        sendToWeb(`[Oto-Komut] /is join atıldı.`);
      }
    }, 29000);

    // 4. Adım: 41. saniyede /is go (12 saniye mola)
    setTimeout(() => {
      if (bot) {
        bot.chat('/is go');
        sendToWeb(`[Oto-Komut] /is go atıldı.`);
      }
    }, 41000);

    // OTO AFK KORUMASI (5 dakikada bir tek komut)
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
    sendToWeb(`[Sistem] Bağlantı koptu! Güvenlik için 20 saniye sonra tekrar girilecek...`);
    if (chatTimer) clearInterval(chatTimer);
    setTimeout(startBot, 20000);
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
