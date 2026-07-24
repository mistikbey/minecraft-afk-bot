const express = require('express');
const mineflayer = require('mineflayer');

const app = express();
app.use(express.json());
app.use(express.static('public'));

const activeBots = {};

// UptimeRobot'un siteyi uyutmaması için canlılık sinyali
app.get('/ping', (req, res) => {
  res.send('Bot canlı!');
});

app.post('/api/start-bot', (req, res) => {
  const { host, port, username, auth } = req.body;

  if (!host || !username) {
    return res.status(400).json({ error: 'Sunucu IP ve kullanıcı adı şart!' });
  }

  const botKey = `${username}@${host}:${port || 25565}`;

  if (activeBots[botKey]) {
    return res.json({ message: 'Bu bot zaten aktif!' });
  }

  try {
    const bot = mineflayer.createBot({
      host: host,
      port: parseInt(port) || 25565,
      username: username,
      auth: auth || 'offline'
    });

    bot.on('spawn', () => {
      console.log(`[${username}] Oyuna girdi ve AFK!`);
    });

    bot.on('end', () => { delete activeBots[botKey]; });
    bot.on('error', (err) => { delete activeBots[botKey]; });

    activeBots[botKey] = bot;
    res.json({ message: 'Bot sunucuya bağlanıyor...' });

  } catch (error) {
    res.status(500).json({ error: 'Hata: ' + error.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Sunucu aktif: ${PORT}`));
