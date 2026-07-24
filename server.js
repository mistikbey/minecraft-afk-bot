const express = require('express');
const mineflayer = require('mineflayer');

const app = express();
app.use(express.json());
app.use(express.static('public'));

// ===================================================
// SUNUCU VE BOT AYARLARIN
// ===================================================
const CONFIG = {
  host: 'play.ornek.com',      // Sunucu IP adresin
  port: 25565,                 // Port
  username: 'AFK_Botun',       // Botun kullanıcı adı
  auth: 'offline',             // 'offline' veya 'microsoft'
  
  // OTO CHAT AYARLARI:
  autoChatMsg: 'AFK Bot aktif!', // Otomatik mesaj
  autoChatInterval: 180000     // 3 dakikada bir (milisaniye)
};

let bot = null;
let chatTimer = null;
let webClients = []; // Web sitesine bagli olan kullanicilar

// Web sitesine canlı chat akışı (SSE)
app.get('/api/chat-stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  webClients.push(res);

  req.on('close', () => {
    webClients = webClients.filter(client => client !== res);
  });
});

// Web sitesine mesaj gönderme fonksiyonu
function sendToWeb(message) {
  webClients.forEach(client => {
    client.write(`data: ${JSON.stringify(message)}\n\n`);
  });
}

function startBot() {
  console.log(`[${CONFIG.username}] Sunucuya bağlanılıyor...`);
  sendToWeb(`[Sistem] Sunucuya bağlanılıyor: ${CONFIG.host}`);

  bot = mineflayer.createBot({
    host: CONFIG.host,
    port: parseInt(CONFIG.port),
    username: CONFIG.username,
    auth: CONFIG.auth
  });

  bot.on('spawn', () => {
    console.log(`[${CONFIG.username}] Oyuna girdi!`);
    sendToWeb(`[Sistem] Oyuna başarıyla girildi! Bot AFK modunda.`);

    if (chatTimer) clearInterval(chatTimer);
    chatTimer = setInterval(() => {
      if (bot && bot.entity) {
        bot.chat(CONFIG.autoChatMsg);
      }
    }, CONFIG.autoChatInterval);
  });

  // OYUNDAKİ TÜM CHAT VE SUNUCU MESAJLARINI YAKALA
  bot.on('message', (jsonMsg) => {
    const text = jsonMsg.toString().trim();
    if (text) {
      console.log(`[MC] ${text}`);
      sendToWeb(text); // Web sitesine gönder
    }
  });

  bot.on('end', () => {
    sendToWeb(`[Sistem] Bağlantı koptu! 10 saniye sonra tekrar denecek...`);
    if (chatTimer) clearInterval(chatTimer);
    setTimeout(startBot, 10000);
  });

  bot.on('error', (err) => {
    sendToWeb(`[Hata] ${err.message}`);
    if (chatTimer) clearInterval(chatTimer);
  });
}

// UptimeRobot için canlılık kontrolü
app.get('/ping', (req, res) => res.send('Bot canlı!'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Web Sunucusu Aktif: ${PORT}`);
  startBot();
});
