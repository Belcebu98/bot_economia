# 🛡️ Guía Segura: Mapeo de Usuarios LID → JID

## ⚠️ Antes de Empezar

**NUNCA ejecutes mapeos directo sin validar primero.**

Sigue estos pasos para estar 100% seguro:

---

## 📋 PASO 1: Validar y Hacer Backup

```bash
cd /ruta/del/bot
node validate_and_backup.js
```

Este script:
- ✅ **Hace backup automático** de la BD (en `backups/`)
- 🔎 **Valida la integridad** (PRAGMA integrity_check)
- 📊 **Muestra estadísticas actuales**
- 👀 **Previsualizá los cambios** (sin ejecutarlos)
- ✨ **Predice el resultado final**

**Output esperado:**
```
✅ Backup creado: database_backup_2026-03-05T14-32-15.db
✅ Integridad: OK
📊 Total usuarios: 1234
   Con JID: 1110
   Sin JID: 124
   Con LID: 124

📋 PREVIEW DE CAMBIOS:
Mostrando los primeros 20 de 124 usuarios...
1. ✅ Usuario1
   (sin JID) → 5491234567@s.whatsapp.net
```

**Si todo se ve bien → Continúa al Paso 2**

**Si algo se ve raro → NO continues, contacta soporte**

---

## 🚀 PASO 2: Ejecutar Mapeo

```bash
node fix_users_mapping.js
```

Este script:
- 🗺️ **Mapea LID a JID** usando jidMap y números limpios
- 📝 **Muestra cada cambio** en tiempo real
- 📊 **Verifica el resultado**
- ✨ **Confirma progreso**

**Output esperado:**
```
✅ Usuarios mapeados: 124
❌ No pudieron resolverse: 0

📈 Resultado final:
   • Con JID: 1234/1234
   • Sin JID: 0
   • Progreso: 100%

✨ ✅ TODOS LOS USUARIOS MAPEADOS
```

---

## 🔄 PASO 3: Verificar en el Bot

En WhatsApp:
```
!fixusers stats
```

**Output esperado:**
```
📈 ESTADÍSTICAS DE MAPEO

Total usuarios: 1234
✅ Con JID: 1234
❌ Sin JID: 0
🗺️  Con LID: 1234

Progress: 100% completado
```

---

## 🆘 Si Algo Sale Mal: Restaurar

**Si necesitas revertir los cambios:**

```bash
# Ver backups disponibles
node restore_backup.js

# Restaurar el backup más reciente
node restore_backup.js 0

# Restaurar un backup específico (por índice)
node restore_backup.js 1
```

---

## 📊 Comparativa: Antes y Después

### ANTES (Sin Mapear)
```
Usuario: Juan
LID:  549123456789@lid
JID:  (NULL)
Mención: @549123456789 (solo número)
```

### DESPUÉS (Mapeado)
```
Usuario: Juan
LID:  549123456789@lid
JID:  549123456789@s.whatsapp.net
Mención: Juan (nombre real)
```

---

## ✅ Validaciones de Seguridad

La BD está segura si:

- ✅ `PRAGMA integrity_check` devuelve `ok`
- ✅ Todos los JID tienen formato `549...@s.whatsapp.net`
- ✅ No hay NULL en campos críticos
- ✅ El progreso va de 0% a 100%
- ✅ Backup creado exitosamente

---

## 📝 Estructura de Backups

```
database/
  ├── database.db (actual)
  └── backups/
      ├── database_backup_2026-03-05T14-32-15.db
      ├── database_backup_2026-03-05T14-35-22.db
      └── database_broken_1741098735000.db (si hay error)
```

---

## 🎯 Proceso Seguro Resumido

```
1. node validate_and_backup.js    ← Ver cambios (SEGURO)
2. Revisar preview y confirmar
3. node fix_users_mapping.js      ← Aplicar cambios
4. !fixusers stats                ← Verificar en bot
5. ✨ Listo
```

**Si algo sale mal en el paso 3:**
```
node restore_backup.js 0          ← Restaurar
```

---

## 🔗 Comandos del Bot

```
!fixusers analizar    ← Ver usuarios sin JID (dentro del bot)
!fixusers mapear      ← Mapear dentro del bot
!fixusers stats       ← Ver estadísticas
```

---

## ❓ FAQ

**P: ¿Puede borrarse la BD?**
R: No, todos los comandos validan antes de cambiar. El backup es automático.

**P: ¿Qué pasa si no se puede resolver un usuario?**
R: Se muestra en el preview, y el script no los modifica.

**P: ¿Puedo ejecutar esto varias veces?**
R: Sí, es seguro. Si un usuario ya tiene JID, no se modifica.

**P: ¿Se pierden datos?**
R: No, solo se agregan/actualizan JIDs. Todos los datos se conservan.

---

**Creado: 2026-03-05**
**Versión: 1.0**
