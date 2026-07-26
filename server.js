const express = require('express');
const mineflayer = require('mineflayer');

const app = express();
app.use(express.json());
app.use(express.static('public'));

const bots = {}; 
let webClients = [];

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Yiyecek, Balta, Fidan ve Odun Listeleri
const FOOD_ITEMS = [
  'cooked_beef', 'cooked_porkchop', 'cooked_chicken', 'cooked_mutton',
  'cooked_salmon', 'cooked_cod', 'bread', 'apple', 'golden_apple', 'baked_potato'
];

const AXES = ['diamond_axe', 'netherite_axe', 'iron_axe', 'stone_axe', 'golden_axe', 'wooden_axe'];

const SAPLINGS = [
  'oak_sapling', 'spruce_sapling', 'birch_sapling', 'jungle_sapling',
  'acacia_sapling', 'dark_oak_sapling', 'cherry_sapling', 'mangrove_propagule'
];

const LOGS = [
  'oak_log', 'spruce_log', 'birch_log', 'jungle_log',
  'acacia_log', 'dark_oak_log', 'cherry_log', 'mangrove_log',
  'oak_wood', 'spruce_wood', 'birch_wood', 'jungle_wood'
];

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

// Otomatik Yemek Yeme
async function checkAndEat(bot, username) {
  if (bot.food !== undefined && bot.food < 16) {
    const foodItem = bot.inventory.items().find(i => FOOD_ITEMS.includes(i.name));
    if (foodItem) {
      try {
        await bot.equip(foodItem, 'hand');
        await bot.consume();
        sendToWeb(username, `[Oto-Yemek] ${foodItem.displayName || foodItem.name} yendi! (Açlık: ${bot.food}/20)`, 'system');
      } catch (e) {}
    }
  }
}

// OYUNCU TAKİP VE AĞAÇ FARMI DÖNGÜSÜ
async function runTreeFarmLoop(username) {
  const bData = bots[username];
  if (!bData || !bData.bot) return;

  const bot = bData.bot;

  while (bData.isTreeFarming) {
    try {
      if (!bot.entity) { await sleep(1000); continue; }

      // 1. Envanterde Balta ve Kemik Tozu Var Mı?
      const boneMeal = bot.inventory.items().find(i => i.name === 'bone_meal');
      const axe = bot.inventory.items().find(i => AXES.includes(i.name));

      const nearestPlayer = bot.nearestEntity(e => e.type === 'player' && e.username !== username);

      // Balta veya Kemik Tozu Yoksa Oyuncuyu Takip Et ve Bekle
      if (!boneMeal || !axe) {
        if (nearestPlayer && bot.entity.position.distanceTo(nearestPlayer.position) > 2.5) {
          bot.lookAt(nearestPlayer.position.offset(0, 1.6, 0));
          bot.setControlState('forward', true);
          await sleep(400);
          bot.setControlState('forward', false);
        } else {
          await sleep(1000);
        }
        continue;
      }

      // 2. Etrafta Fidan Arama
      const mcData = require('minecraft-data')(bot.version || '1.20.1');
      const saplingIds = SAPLINGS.map(s => mcData.blocksByName[s]?.id).filter(Boolean);
      const saplingBlock = bot.findBlock({ matching: saplingIds, maxDistance: 8 });

      if (saplingBlock) {
        // Fidana Doğru Bak ve Kemik Tozu Bas
        await bot.lookAt(saplingBlock.position.offset(0.5, 0.5, 0.5));
        await bot.equip(boneMeal, 'hand');
        await bot.activateBlock(saplingBlock);
        sendToWeb(username, `[Ağaç Farmı] Fidana kemik tozu basıldı! 🌱`, 'system');
        await sleep(1000);

        // Büyüyen Odunları Arama & Kırma
        const logIds = LOGS.map(l => mcData.blocksByName[l]?.id).filter(Boolean);
        let logBlock = bot.findBlock({ matching: logIds, maxDistance: 6 });

        if (logBlock) {
          await bot.equip(axe, 'hand');
          while (logBlock && bData.isTreeFarming) {
            await bot.lookAt(logBlock.position.offset(0.5, 0.5, 0.5));
            try {
              await bot.dig(logBlock);
              sendToWeb(username, `[Ağaç Farmı] Odun kırıldı! 🪓`, 'system');
            } catch(e) {}
            await sleep(350);
            logBlock = bot.findBlock({ matching: logIds, maxDistance: 6 });
          }
        }
      } else {
        // Fidan yoksa oyuncuyu takip et
        if (nearestPlayer && bot.entity.position.distanceTo(nearestPlayer.position) > 2.5) {
          bot.lookAt(nearestPlayer.position.offset(0, 1.6, 0));
          bot.setControlState('forward', true);
          await sleep(400);
          bot.setControlState('forward', false);
        } else {
          await sleep(1000);
        }
      }
    } catch (err) {
      await sleep(1000);
    }
    await sleep(400);
  }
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
      checkTimeoutInterval: 30 * 1000
    });
  } catch (err) {
    sendToWeb(username, `[Hata] Bot başlatılamadı: ${err.message}`, 'error');
    return { success: false, message: err.message };
  }

  let chatTimer = null;
  let moveTimer = null;
  let attackTimer = null;
  let isInitialSpawn = true;

  bot.on('spawn', () => {
    if (isInitialSpawn) {
      isInitialSpawn = false;
      sendToWeb(username, `[Sistem] Oyuna girildi! Giriş komutları başlatılıyor...`, 'system');

      if (password) {
        setTimeout(() => { if (bots[username]?.bot) bot.chat(`/login ${password}`); }, 4000);
      }
      setTimeout(() => { if (bots[username]?.bot) bot.chat('/skyblock'); }, 15000);
      setTimeout(() => { if (bots[username]?.bot) bot.chat('/is join'); }, 26000);
      setTimeout(() => { if (bots[username]?.bot) bot.chat('/is go'); }, 38000);

      if (chatTimer) clearInterval(chatTimer);
      chatTimer = setInterval(() => {
        if (bots[username]?.bot) {
          const b = bots[username].bot;
          if (b._client && b._client.state === 'play' && autoChatMsg) {
            try {
              b.chat(autoChatMsg);
              sendToWeb(username, `[Oto-Chat] AFK Yenileme: ${autoChatMsg}`, 'system');
            } catch (e) {}
          } else {
            sendToWeb(username, `[Sistem] Bağlantı dondu, bot yeniden başlatılıyor...`, 'error');
            try { b.end(); } catch(e){}
          }
        }
      }, 180000);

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

  bot.on('health', () => {
    checkAndEat(bot, username);
  });

  bot.on('death', () => {
    sendToWeb(username, `[ÖLÜM] Bot öldü! 2 saniye içinde otomatik doğulacak...`, 'error');
    setTimeout(() => {
      if (bots[username]?.bot) {
        try {
          bots[username].bot.respawn();
          sendToWeb(username, `[Sistem] Yeniden doğuldu! Adaya dönülüyor...`, 'system');
          setTimeout(() => {
            if (bots[username]?.bot) bots[username].bot.chat('/is go');
          }, 3000);
        } catch(e) {}
      }
    }, 2000);
  });

  bot.on('message', (jsonMsg) => {
    const text = jsonMsg.toString().trim();
    if (text) sendToWeb(username, text, 'chat');
  });

  bot.on('kicked', (reason) => {
    let kickReason = typeof reason === 'string' ? reason : JSON.stringify(reason);
    sendToWeb(username, `[ATILDI / KICK] ${kickReason}`, 'error');
  });

  bot.on('end', () => {
    sendToWeb(username, `[Sistem] Bağlantı koptu! 10 saniye sonra tekrar bağlanılacak...`, 'error');
    if (chatTimer) clearInterval(chatTimer);
    if (moveTimer) clearInterval(moveTimer);
    if (attackTimer) clearInterval(attackTimer);
    delete bots[username];

    setTimeout(() => {
      if (!bots[username]) createBotInstance(config);
    }, 10000);
  });

  bot.on('error', (err) => {
    sendToWeb(username, `[Hata] ${err.message}`, 'error');
  });

  bots[username] = { bot, config, chatTimer, moveTimer, attackTimer, isAttacking: false, isTreeFarming: false };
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

// API: Canlı Durum & Oyuncu Radarı
app.get('/api/status/:username', (req, res) => {
  const { username } = req.params;
  if (bots[username] && bots[username].bot) {
    const b = bots[username].bot;
    const pos = b.entity ? {
      x: Math.round(b.entity.position.x),
      y: Math.round(b.entity.position.y),
      z: Math.round(b.entity.position.z)
    } : { x: 0, y: 0, z: 0 };

    let nearbyPlayers = [];
    if (b.entities) {
      nearbyPlayers = Object.values(b.entities)
        .filter(e => e.type === 'player' && e.username !== username)
        .map(e => ({
          username: e.username,
          distance: Math.round(b.entity.position.distanceTo(e.position))
        }))
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 5);
    }

    res.json({
      success: true,
      health: b.health !== undefined ? Math.round(b.health) : 20,
      food: b.food !== undefined ? Math.round(b.food) : 20,
      level: b.experience?.level || 0,
      pos: pos,
      isAttacking: bots[username].isAttacking,
      isTreeFarming: bots[username].isTreeFarming,
      nearbyPlayers: nearbyPlayers
    });
  } else {
    res.status(404).json({ error: 'Bot aktif değil!' });
  }
});

// API: Mob Farm Modu
app.post('/api/toggle-attack', (req, res) => {
  const { username } = req.body;
  if (bots[username] && bots[username].bot) {
    const bData = bots[username];
    bData.isAttacking = !bData.isAttacking;

    if (bData.isAttacking) {
      bData.attackTimer = setInterval(() => {
        if (bots[username]?.bot) {
          try {
            const bot = bots[username].bot;
            const target = bot.nearestEntity(e => (e.type === 'mob' || e.type === 'player') && e.username !== username);
            if (target && bot.entity.position.distanceTo(target.position) <= 3.8) {
              bot.attack(target);
            } else {
              bot.swingArm('mainhand');
            }
          } catch(e) {}
        }
      }, 1000);
      sendToWeb(username, `[Sistem] Mob Farm Modu AÇILDI ⚔️`, 'system');
    } else {
      if (bData.attackTimer) clearInterval(bData.attackTimer);
      sendToWeb(username, `[Sistem] Mob Farm Modu KAPATILDI 🛑`, 'system');
    }
    res.json({ success: true, isAttacking: bData.isAttacking });
  } else {
    res.status(400).json({ error: 'Bot aktif değil!' });
  }
});

// API: Oyuncu Takip & Ağaç Farmı Modu
app.post('/api/toggle-treefarm', (req, res) => {
  const { username } = req.body;
  if (bots[username] && bots[username].bot) {
    const bData = bots[username];
    bData.isTreeFarming = !bData.isTreeFarming;

    if (bData.isTreeFarming) {
      sendToWeb(username, `[Sistem] Takip & Ağaç Farmı Modu AÇILDI 🌳🪓 (Kemik tozu ve balta verince fidan büyütüp kıracak...)`, 'system');
      runTreeFarmLoop(username);
    } else {
      sendToWeb(username, `[Sistem] Ağaç Farmı Modu KAPATILDI! /is go çekiliyor... 🏝️`, 'system');
      try {
        bots[username].bot.chat('/is go');
      } catch(e) {}
    }
    res.json({ success: true, isTreeFarming: bData.isTreeFarming });
  } else {
    res.status(400).json({ error: 'Bot aktif değil!' });
  }
});

app.get('/api/inventory/:username', (req, res) => {
  const { username } = req.params;
  if (bots[username] && bots[username].bot) {
    const botInstance = bots[username].bot;
    if (!botInstance.inventory) return res.status(400).json({ error: 'Envanter henüz yüklenemedi!' });

    const items = botInstance.inventory.items().map(item => ({
      slot: item.slot,
      name: item.name,
      displayName: item.displayName || item.name,
      count: item.count
    }));
    res.json({ success: true, items });
  } else {
    res.status(404).json({ error: 'Bot aktif değil!' });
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
        res.status(500).json({ error: 'Eşya atılamadı!' });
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
        try { await botInstance.tossStack(item); } catch (e) { await botInstance.clickWindow(item.slot, 1, 4); }
        await sleep(350);
      }
      sendToWeb(username, `[Envanter] Tüm eşyalar yere atıldı!`, 'system');
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: 'Eşyalar atılamadı!' });
    }
  } else {
    res.status(400).json({ error: 'Bot aktif değil!' });
  }
});

app.post('/api/add-bot', (req, res) => {
  const { username, password, host, port, version, autoChatMsg } = req.body;
  if (!username) return res.status(400).json({ error: 'Kullanıcı adı gerekli!' });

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
      if (bots[username].attackTimer) clearInterval(bots[username].attackTimer);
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
