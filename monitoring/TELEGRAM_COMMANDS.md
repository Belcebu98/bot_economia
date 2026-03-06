# 🤖 Comandos de Telegram - Sistema de Monitoreo

## 📋 Descripción

`tg_commands.js` es un script independiente que implementa comandos para el bot de Telegram utilizado en monitoreo. Utiliza **polling** (no webhooks) para detectar mensajes y responder.

## 🎯 Comandos Disponibles

| Comando | Descripción | Ejemplo |
|---------|-------------|---------|
| `/help` | Ver lista de comandos | `/help` |
| `/stats` | Resumen de usuarios/grupos/bans | `/stats` |
| `/groups [n]` | Listar grupos activos | `/groups 10` |
| `/grup nombre` | Ver detalles de un grupo | `/grup Grupo Principal` |
| `/bans [n]` | Usuarios baneados | `/bans 20` |
| `/warns [n]` | Top usuarios con warns | `/warns 10` |
| `/mutes [n]` | Usuarios muteados | `/mutes 15` |

## ⚙️ Configuración

### 1. Monitor.env
Asegúrate de que `monitoring/config/monitor.env` tenga:
```env
TG_TOKEN=tu_token_bot_telegram
TG_CHAT_ID=tu_chat_id_telegram
```

### 2. Instalación de dependencias
```bash
npm install better-sqlite3
```

## 🚀 Uso

### En VPS (via cron)
El script se ejecuta automáticamente cada minuto:
```bash
# /etc/cron.d/botwhatsapp
* * * * * /home/botwhatsapp/monitoring/scripts/tg_commands.sh
```

### Localmente (desarrollo)
```bash
node monitoring/scripts/tg_commands.js
```

### Test de comandos
```bash
node monitoring/scripts/test_commands.js
```

## 📊 Estructura de Datos

### Fuentes de datos
- **Users**: Tabla `users_v2` (jid, name, ban, warn, countMsg, lastMsg)
- **Groups**: Tabla `groups_v2` (id, name, antigp, antilink, mutedUsers JSON, warns JSON)
- **Mutes**: Array JSON en `groups_v2.mutedUsers`
- **Warns**: Objeto JSON en `groups_v2.warns` con structure `{userJid: count}`

## 🔍 Troubleshooting

### Los comandos no responden
1. **Verifica la ruta**: El script debe estar en `/home/botwhatsapp/monitoring/scripts/tg_commands.js` en VPS
2. **Verifica monitor.env**: Ejecuta `cat monitoring/config/monitor.env` (sin .example)
3. **Verifica token**: El token debe ser válido en Telegram BotFather
4. **Verifica chat ID**: Debe ser el chat correcto donde ejecutas los comandos
5. **Verifica logs**: `tail -f monitoring/logs/tg_commands.log` (si existen)

### Error de base de datos
- Asegúrate de que `src/database/database.db` existe en VPS
- Que tiene las tablas `users_v2` y `groups_v2`

### Comandos no reconocidos
- El script solo responde en el chat configurado (TG_CHAT_ID)
- Verifica que estés escribiendo en el chat correcto
- Usa `/help` para ver comandos disponibles

## 🔧 Desarrollo

### Agregar nuevo comando
1. Crea función `buildNombreComando(db, limite)` en `tg_commands.js`
2. Agrega caso en `routeCommand()`:
```javascript
if (cmd.startsWith('/comando')) return buildNombreComando(db, parseLimit(text));
```
3. Actualiza `buildHelp()` con la documentación

### Testing de funciones
Edita `test_commands.js` y agrega:
```javascript
console.log('✅ /comando');
console.log(buildNombreComando(db, 5));
```

## 📝 Logs

Logs almacenados en: `monitoring/logs/tg_commands.log`

Formato:
```
2024-03-06T15:30:45Z command=/stats user=123456789 status=ok
2024-03-06T15:31:02Z command=/groups user=123456789 status=ok
```

## 🔐 Seguridad

- **Token**: Almacenado en `monitor.env` (nunca en git)
- **Chat ID**: Solo el chat configurado recibe respuestas
- **Database**: Acceso read-only a la base de datos
- **HTML Escaping**: Previene inyecciones en Telegram

## 📌 Notas

- El polling es más seguro que webhooks (no expone puerto)
- Latencia típica: 30-60 segundos entre comando y respuesta
- Máximo 50 resultados por comando (configurable)
- JSON parsing robusto (trata errores silenciosamente)
