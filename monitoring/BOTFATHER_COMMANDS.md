# Comandos para configurar en BotFather

## Pasos para configurar comandos en Telegram:

1. Abre Telegram y busca **@BotFather**
2. Envía `/setcommands`
3. Selecciona tu bot: **@inmortales_alerts_bot**
4. Copia y pega esta lista:

```
help - Ver lista de comandos
stats - Resumen general del bot
groups - Listar grupos activos
grup - Ver detalles de un grupo
bans - Ver usuarios baneados
warns - Ver top usuarios con warns
mutes - Ver usuarios muteados
```

## Descripciones completas (opcional):

Si quieres más detalle, usa `/setcommands` y pega esto:

```
help - Ver ayuda y ejemplos de uso
stats - Estadísticas: usuarios, grupos, bans, warns
groups - Listar grupos (ej: /groups 20)
grup - Info de grupo (ej: /grup Administradores)
bans - Usuarios baneados con warns
warns - Top usuarios con advertencias
mutes - Usuarios muteados por grupo
```

## Verificar comandos funcionan:

En el chat del bot, envía:
- `/help` → Debe mostrar la ayuda completa
- `/stats` → Debe mostrar estadísticas del bot
- `/groups` → Debe listar los grupos
- `/bans` → Debe listar baneados

## Ejecutar manualmente en VPS:

```bash
# Ver si hay nuevos mensajes
node /home/botwhatsapp/monitoring/scripts/test_tg_full.js

# Procesar comandos pendientes
node /home/botwhatsapp/monitoring/scripts/tg_commands.js

# Ver logs
tail -f /home/botwhatsapp/monitoring/logs/tg_commands.log
```

## Configurar ejecución automática (cron):

```bash
# Editar crontab
crontab -e

# Agregar línea (cada minuto):
* * * * * /home/botwhatsapp/monitoring/scripts/tg_commands.sh

# Verificar cron
crontab -l
```
