const express = require('express');
const mineflayer = require('mineflayer');

const app = express();
app.use(express.json());
app.use(express.static('public'));

// ===================================================
// BURA SENİN BİLGİLERİN (SİTEYE GİRMEDEN OTOMATİK BAĞLANIR)
// ===================================================
const CONFIG = {
  host: 'play.ornek.com',      // Sunucu IP adresini yaz
  port: 25565,                 // Port (Varsayılan: 25565)
  username: 'AFK_Botun',       // Botun kullanıcı adı
  auth: 'offline',             // 'offline' veya 'microsoft'
  
  // OTO CHAT AYARLARI:
  autoChatMsg: 'AFK Bot aktif!', // Chate yazılacak mesaj
  autoChatInterval: 180000     // Kaç milisaniyede bir yazsın? (180000 ms = 3 dakika)
};

let bot = null;
let chatTimer = null;

function startBot() {
  console.log(`[${CONFIG.username}] Sunucuya bağlanılıyor... (${CONFIG.host})`);

  bot = mineflayer.createBot({
    host: CONFIG.host,
    port: parseInt(CONFIG.port),
    username: CONFIG.username,
    auth: CONFIG.auth
  });

  // Oyuna Başarıyla Girince
  bot.on('spawn', () => {
    console.log(`[${CONFIG.username}] Oyuna başarıyla girdi ve AFK!`);

    // Eski zamanlayıcı varsa temizle
    if (chatTimer) clearInterval(chatTimer);

    // OTO CHAT: Belirlenen sürede bir chate mesaj atar
    chatTimer = setInterval(() => {
      if (bot && bot.entity) {
        bot.chat(CONFIG.autoChatMsg);
        console.log(`[Oto-Chat] Mesaj atıldı: ${CONFIG.autoChatMsg}`);
      }
    }, CONFIG.autoChatInterval);
  });

  // Bağlantı Koparsa Veya Atılırsa (OTOMATİK TEKRAR BAĞLANMA)
  bot.on('end', () => {
    console.log('Bağlantı koptu! 10 saniye sonra otomatik tekrar bağlanılıyor...');
    if (chatTimer) clearInterval(chatTimer);
    setTimeout(startBot, 10000); // 10 saniye sonra tekrar dene
  });

  // Hata Alınırsa
  bot.on('error', (err) => {
    console.error('Bot Hatası:', err.message);
    if (chatTimer) clearInterval(chatTimer);
  });
}

// UptimeRobot'un siteyi uyanık tutması için canlılık kontrolü
app.get('/ping', (req, res) => {
  res.send('Bot canlı ve çalışıyor!');
});

// Manuel başlatmak isteyenler için API (Yine de çalışır)
app.post('/api/start-bot', (req, res) => {
  startBot();
  res.json({ message: 'Bot başlatma isteği alındı!' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Web Sunucusu Aktif: ${PORT}`);
  
  // SUNUCU AÇILDIĞI AN SEN HİÇBİR ŞEY YAPMADAN BOTU BAŞLATIR!
  startBot();
});
