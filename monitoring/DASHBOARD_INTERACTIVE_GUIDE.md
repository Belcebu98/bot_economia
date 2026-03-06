# Dashboard Interactivo - Guía de Uso

## Descripción

El dashboard interactivo combina:
- **Auto-actualización**: Cada minuto, el mensaje se actualiza automáticamente
- **Botones interactivos**: Puedes hacer clic en los botones para cambiar la vista
- **Persistencia**: Recuerda la última vista que consultaste

## Botones Disponibles

```
[📊 Stats] [🚫 Bans] [⚠️ Warns]
[📁 Groups]
```

### 📊 Stats
Muestra estadísticas generales:
- Total de usuarios
- Grupos activos
- Usuarios baneados
- Usuarios con advertencias
- Usuarios muteados
- Uso de CPU y RAM del bot

### 🚫 Bans
Lista de los últimos 10 usuarios baneados con:
- JID (ID de Telegram)
- Nombre de usuario

### ⚠️ Warns
Top 10 usuarios con más advertencias:
- Número de warns
- Nombre de usuario
- Total con warns activos

### 📁 Groups
Lista de los 15 grupos activos:
- Nombre del grupo
- Total de grupos

## Características

✅ **Auto-actualización automática**: Se actualiza cada minuto sin tu intervención
✅ **Botones dinámicos**: El botón activo muestra un ✓
✅ **Cambios instantáneos**: Haz clic en un botón para cambiar la vista
✅ **Mismo mensaje**: Toda la información en UN SOLO mensaje (sin spam)
✅ **Estado persistente**: Recuerda tu última selección
✅ **Feedback visual**: Notificación cuando cambias de vista

## Instalación en VPS

1. El script ya está incluido: `monitoring/scripts/dashboard_interactive.js`
2. Wrapper disponible: `monitoring/scripts/dashboard_interactive.sh`
3. Estado se guarda en: `monitoring/state/dashboard_state.json`
4. Logs en: `monitoring/logs/dashboard_interactive.log`

## Configuración del Cron

Opción A: **Reemplazar el dashboard anterior** (Recomendado)
```bash
# Cambiar de:
* * * * * /home/botwhatsapp/monitoring/scripts/dashboard_live.sh
# A:
* * * * * /home/botwhatsapp/monitoring/scripts/dashboard_interactive.sh
```

Opción B: **Ejecutar ambos** (más carga)
```bash
# Agregar:
* * * * * /home/botwhatsapp/monitoring/scripts/dashboard_interactive.sh
```

## Flujo de Operación

```
┌─────────────────────────────────────────────┐
│  Cron ejecuta cada minuto                   │
└──────────────────┬──────────────────────────┘
                   │
        ┌──────────┴──────────┐
        │                     │
        ▼                     ▼
┌──────────────────┐  ┌──────────────────────┐
│ Procesar botones │  │ Auto-actualizar      │
│ (callback_query) │  │ mensaje cada minuto   │
└──────────────────┘  └──────────────────────┘
        │                     │
        └──────────┬──────────┘
                   │
                   ▼
        ┌──────────────────────┐
        │ Editar/Crear mensaje │
        │ en Telegram          │
        └──────────────────────┘
```

## Monitoreo

Ver logs en tiempo real:
```bash
tail -f /home/botwhatsapp/monitoring/logs/dashboard_interactive.log
```

Ejemplos de logs esperados:
```
2026-03-06T12:38:00Z OK auto_update mode=send msg_id=19 view=stats
2026-03-06T12:39:00Z OK auto_update mode=edit msg_id=19 view=stats
2026-03-06T12:39:15Z OK callback_click view=bans cbId=123456
2026-03-06T12:40:00Z OK auto_update mode=edit msg_id=19 view=bans
```

## Solución de Problemas

### No aparecen botones
- Verifica que `TG_TOKEN` y `TG_CHAT_ID` estén correctamente configurados
- Revisa `monitoring/logs/dashboard_interactive.log`

### Botones no responden
- Puede haber delay de 1-60 segundos (depende del cron)
- Revisa que `allowed_updates: ['callback_query']` esté configurado

### Mensaje no se actualiza
- Verifica permisos de `monitoring/state/` y `monitoring/logs/`
- Confirma que `db.sqlite3` sea accesible en read-only

## Mejoras Futuras (Opcionales)

- [ ] Agregar botón "Refrescar" manual
- [ ] Mostrar timestamp de última actualización
- [ ] Color/emojis para valores críticos
- [ ] Cambiar cada X segundos automáticamente
- [ ] Combinar con alertas basadas en umbrales

---

**Creado**: 2026-03-06  
**Versión**: 1.0  
**Estado**: Completamente funcional y listo para VPS
