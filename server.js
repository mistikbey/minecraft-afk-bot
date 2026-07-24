const express = require('express');
const mineflayer = require('mineflayer');

const app = express();
app.use(express.json());
app.use(express.static('public'));

// ===================================================
// SUNUCU VE BOT AYARLARIN
// ===================================================
const CONFIG = {
  host: 'tm.knightnw.com',      // Sunucu IP adresi
  port: 25565,                  // Port
  username: 'mistikhanim',      // Botun kullanıcı adı
  password: 'salakmustafa',     // Giriş şifresi
  auth: 'offline',              // Offline / Crack mod
  
  // OTO CHAT/KOMUT (AFK düşmemek için 3 dakikada bir tekrarlanır)
  autoChatMsg: '/is go',        // 3 dakikada bir adaya ışınlanma komutu atar
  autoChatInterval: 180000      // 3 dakika (milisaniye)
};

let bot = null;
let chatTimer = null;
let webClients = [];

// Web canlı yayın bağlantısı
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

  // BOT OYUNA GİRDİĞİNDE OTOMATİK DİZİ
  bot.on('spawn', () => {
    console.log(`[${CONFIG.username}] Oyuna girdi! Giriş komutları sırayla başlatılıyor...`);
    sendToWeb(`[Sistem] Oyuna girildi! Otomatik komutlar başlatılıyor...`);

    // 1. Adım: 2 saniye sonra /login yap
    setTimeout(() => {
      if (bot) {
        bot.chat(`/login ${CONFIG.password}`);
        sendToWeb(`[Oto-Komut] /login komutu atıldı.`);
      }
    }, 2000);

    // 2. Adım: 4 saniye sonra /skyblock yaz
    setTimeout(() => {
      if (bot) {
        bot.chat('/skyblock');
        sendToWeb(`[Oto-Komut] /skyblock komutu atıldı.`);
      }
    }, 4000);

    // 3. Adım: 6 saniye sonra /is join yaz
    setTimeout(() => {
      if (bot) {
        bot.chat('/is join');
        sendToWeb(`[Oto-Komut] /is join komutu atıldı.`);
      }
    }, 6000);

    // 4. Adım: 8 saniye sonra /is go yaz
    setTimeout(() => {
      if (bot) {
        bot.chat('/is go');
        sendToWeb(`[Oto-Komut] /is go komutu atıldı.`);
      }
    }, 8000);

    // OTO CHAT: AFK kalıp oyundan düşmemek için her 3 dakikada bir /is go atar
    if (chatTimer) clearInterval(chatTimer);
    chatTimer = setInterval(() => {
      if (bot && bot.entity) {
        bot.chat(CONFIG.autoChatMsg);
        sendToWeb(`[Oto-Chat] AFK koruması çalıştı: ${CONFIG.autoChatMsg}`);
      }
    }, CONFIG.autoChatInterval);
  });

  // OYUNDAKİ CHATİ CANLI İZLE
  bot.on('message', (jsonMsg) => {
    const text = jsonMsg.toString().trim();
    if (text) {
      console.log(`[MC] ${text}`);
      sendToWeb(text);
    }
  });

  // BAĞLANTI KOPARSA OTOMATİK TEKRAR BAĞLAN
  bot.on('end', () => {
    sendToWeb(`[Sistem] Bağlantı koptu! 10 saniye sonra tekrar girilecek...`);
    if (chatTimer) clearInterval(chatTimer);
    setTimeout(startBot, 10000);
  });

  bot.on('error', (err) => {
    sendToWeb(`[Hata] ${err.message}`);
    if (chatTimer) clearInterval(chatTimer);
  });
}

// UptimeRobot Canlılık Kontrolü
app.get('/ping', (req, res) => res.send('Bot canlı!'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Web Sunucusu Aktif: ${PORT}`);
  startBot();
});
