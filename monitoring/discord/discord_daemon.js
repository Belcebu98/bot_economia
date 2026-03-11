require('dotenv').config({ path: require('path').join(__dirname, '../config/monitor.env') });
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const { Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

// Configuración de rutas (Soporte VPS / Local)
const isVPS = /botwhatsapp/.test(process.cwd());
const baseDir = isVPS ? '/home/botwhatsapp' : path.join(__dirname, '../../..');
const dbPath = path.join(baseDir, 'src', 'database', 'database.db');
const logDir = path.join(__dirname, '../logs');
const STATE_FILE = path.join(__dirname, '../state/discord_state.json');

// Crear directorios de logs si no existen
[logDir, path.join(__dirname, '../state')].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});
const LOG_FILE = path.join(logDir, 'discord_daemon.log');

// Credenciales
const TOKEN = process.env.DISCORD_TOKEN;
const CHANNEL_ID = process.env.DISCORD_CHANNEL_ID;

if (!TOKEN || !CHANNEL_ID) {
  console.error('❌ ERROR: DISCORD_TOKEN o DISCORD_CHANNEL_ID no encontrados en monitor.env');
  process.exit(1);
}

// Utilidades
function log(msg) {
  const ts = new Date().toLocaleString('es-ES', { timeZone: 'Europe/Madrid' });
  const line = `[${ts}] ${msg}\n`;
  fs.appendFileSync(LOG_FILE, line);
  console.log(msg);
}

function getState() {
  try {
    if (fs.existsSync(STATE_FILE)) return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch (e) {
    log(`WARNING: State error: ${e.message}`);
  }
  return { message_id: null, view: 'stats' };
}

function setState(state) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

// Inicializar cliente de Discord
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

// ======================= RECOPILACIÓN DE DATOS =======================

function getSystemMetrics() {
  let cpu = 0, mem = 0, status = '🔴 Offline';
  let color = 0xFF0000;
  try {
    const { execSync } = require('child_process');
    const pm2_out = execSync('pm2 jlist 2>/dev/null || echo "[]"', { encoding: 'utf8', timeout: 3000 });
    const pm2_data = JSON.parse(pm2_out);
    const bot = pm2_data.find(p => p.name === 'bot-wa');
    if (bot) {
      cpu = bot.monit?.cpu || 0;
      mem = Math.round((bot.monit?.memory || 0) / 1048576);
      if (bot.pm2_env?.status === 'online') {
        status = '🟢 Online';
        color = 0x00FF00;
      }
    }
  } catch(e) {}
  return { cpu, mem, status, color };
}

function fetchStats() {
  let db;
  try {
    db = new Database(dbPath, { readonly: true });
    // Use proper null handling for queries that might return undefined
    const usersObj = db.prepare('SELECT COUNT(DISTINCT jid) as count FROM users_v2').get();
    const users = usersObj ? usersObj.count : 0;
    
    const groupsObj = db.prepare('SELECT COUNT(*) as count FROM groups_v2').get();
    const groups = groupsObj ? groupsObj.count : 0;
    
    const bansObj = db.prepare('SELECT COUNT(*) as count FROM users_v2 WHERE ban = 1').get();
    const bans = bansObj ? bansObj.count : 0;
    
    const warnsObj = db.prepare('SELECT COALESCE(SUM(warn),0) as total FROM users_v2').get();
    const warns = warnsObj ? warnsObj.total : 0;
    
    const warnsUsersObj = db.prepare('SELECT COUNT(DISTINCT jid) as count FROM users_v2 WHERE warn > 0').get();
    const warnsUsers = warnsUsersObj ? warnsUsersObj.count : 0;

    let mutedCount = 0;
    try {
      const gList = db.prepare('SELECT mutedUsers FROM groups_v2 WHERE mutedUsers IS NOT NULL').all() || [];
      const mSet = new Set();
      gList.forEach(row => {
        try { JSON.parse(row.mutedUsers || '[]').forEach(j => mSet.add(j)); } catch(e){}
      });
      mutedCount = mSet.size;
    } catch(e) {}
    
    db.close();
    return { users, groups, bans, warns, warnsUsers, mutedCount };
  } catch (err) {
    if(db) db.close();
    return null;
  }
}

function fetchList(type) {
  let db;
  try {
    db = new Database(dbPath, { readonly: true });
    let res = [];
    if (type === 'bans') {
      res = db.prepare('SELECT jid, name FROM users_v2 WHERE ban = 1 ORDER BY jid DESC LIMIT 15').all();
    } else if (type === 'warns') {
      res = db.prepare('SELECT jid, name, warn FROM users_v2 WHERE warn > 0 ORDER BY warn DESC LIMIT 15').all();
    } else if (type === 'groups') {
      res = db.prepare('SELECT id, name FROM groups_v2 ORDER BY name ASC LIMIT 20').all();
    }
    db.close();
    return res;
  } catch (err) {
    if(db) db.close();
    return [];
  }
}

// ======================= GENERACIÓN DE EMBEDS =======================

function buildDashboard(view = 'stats') {
  const metrics = getSystemMetrics();
  const embed = new EmbedBuilder()
    .setTitle('🚀 BOT WA · Dashboard de Control')
    .setColor(metrics.color)
    .setTimestamp()
    .setFooter({ text: 'Actualizado en tiempo real' });

  if (view === 'stats') {
    const stats = fetchStats();
    if (!stats) {
      embed.setDescription('❌ Error cargando base de datos SQLite.');
      return embed;
    }

    embed.addFields(
      { name: '📡 Estado', value: `\`${metrics.status}\`\n**CPU:** ${metrics.cpu}%\n**RAM:** ${metrics.mem} MB`, inline: true },
      { name: '📈 Actividad', value: `**👥 Usuarios:** ${stats.users}\n**📁 Grupos:** ${stats.groups}`, inline: true },
      { name: '🛡️ Moderación', value: `**🚫 Baneados:** ${stats.bans}\n**⚠️ Warns Totales:** ${stats.warns} (${stats.warnsUsers} pers.)\n**🔇 Muteados:** ${stats.mutedCount}`, inline: false }
    );
  } else {
    // Listas
    const list = fetchList(view);
    embed.setTitle(`🚀 BOT WA · ${view.toUpperCase()}`);
    if (list.length === 0) {
      embed.setDescription(`✅ Elementos vacíos o no hay nada que mostrar en **${view.toUpperCase()}**.`);
    } else {
      let content = '';
      if (view === 'bans') {
        list.forEach((u, i) => content += `**${i+1}.** \`${u.jid}\` - ${u.name || '*Sin nombre*'}\n`);
      } else if (view === 'warns') {
        list.forEach((u, i) => content += `**${i+1}.** \`${u.warn}x\` ⚠️ - ${u.name || '*Sin nombre*'} (\`${u.jid}\`)\n`);
      } else if (view === 'groups') {
        list.forEach((g, i) => content += `**${i+1}.** **${g.name || '*Sin nombre*'}**\n`);
      }
      embed.setDescription(content);
    }
  }

  return embed;
}

function buildButtons(currentView) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('view_stats')
      .setLabel('📊 Estadísticas')
      .setStyle(currentView === 'stats' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('view_bans')
      .setLabel('🚫 Baneados')
      .setStyle(currentView === 'bans' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('view_warns')
      .setLabel('⚠️ Warns')
      .setStyle(currentView === 'warns' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('view_groups')
      .setLabel('📁 Grupos')
      .setStyle(currentView === 'groups' ? ButtonStyle.Primary : ButtonStyle.Secondary)
  );
  return [row];
}

// ======================= MAGIA DEL DAEMON =======================

async function refreshDashboard() {
  try {
    const state = getState();
    const channel = await client.channels.fetch(CHANNEL_ID);
    if (!channel) throw new Error('Canal no encontrado');

    const embed = buildDashboard(state.view);
    const components = buildButtons(state.view);

    // Intentar editar mensaje existente
    if (state.message_id) {
      try {
        const msg = await channel.messages.fetch(state.message_id);
        await msg.edit({ embeds: [embed], components });
        return; // Editado exitosamente
      } catch (e) {
        log(`⚠️ Mensaje base borrado o inaccesible, regenerando...`);
        state.message_id = null;
      }
    }

    // Si no hay mensaje o fue borrado, crear uno nuevo
    const message = await channel.send({ embeds: [embed], components });
    state.message_id = message.id;
    setState(state);
    log('✓ Dashboard generado desde cero en Discord');

  } catch (e) {
    log(`✗ Error refrescando dashboard: ${e.message}`);
  }
}

// ======================= EVENTOS DISCORD =======================

client.once('ready', () => {
  log(`🤖 Bot conectado a Discord como ${client.user.tag}`);
  
  // Ejecutar primera actualización al instante
  refreshDashboard();

  // Bucle infinito: refrescar cada 15 segundos (Totalmente seguro con API Limits de Discord)
  setInterval(() => {
    refreshDashboard();
  }, 15000);
});

client.on('interactionCreate', async interaction => {
  if (!interaction.isButton()) return;
  
  const viewMap = {
    'view_stats': 'stats',
    'view_bans': 'bans',
    'view_warns': 'warns',
    'view_groups': 'groups'
  };

  const newView = viewMap[interaction.customId];
  if (!newView) return;

  const state = getState();
  state.view = newView;
  setState(state);

  // Generar embed para esta vista y actualizar el mensaje INMEDIATAMENTE al clickear
  const embed = buildDashboard(state.view);
  const components = buildButtons(state.view);

  try {
    // deferUpdate confirma la pulsación, luego .editReply muta silenciosamente el mensaje
    await interaction.update({ embeds: [embed], components });
    log(`» Cambio de vista a: ${state.view}`);
  } catch (e) {
    log(`Error en interacción: ${e.message}`);
  }
});

// Arrancar Bot
client.login(TOKEN);
