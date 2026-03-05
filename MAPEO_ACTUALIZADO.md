# Actualización del Sistema de Mapeo JID - 2026

## Problema Identificado

**127 usuarios tienen `LID === JID`** (el mismo valor en ambos campos)

Ejemplo:
- LID: `549123456@lid` 
- JID: `549123456@lid` ❌ (debería ser `549123456@s.whatsapp.net`)

## Solución

### Scripts Actualizados

#### 1. **validate_and_backup.js** (VPS)
Detecta correctamente los 127 usuarios con LID === JID:

```bash
node validate_and_backup.js
```

**Cambios:**
- ✅ Ahora busca: `WHERE lid = jid`
- ✅ Muestra estadísticas correctas
- ✅ Preview de primeros 20 usuarios a mapear
- ✅ Crea backup automático en `src/database/backups/`

#### 2. **fix_users_mapping.js** (VPS)
Convierte los 127 usuarios a JID válido:

```bash
node fix_users_mapping.js
```

**Cambios:**
- ✅ Extrae número limpio de LID/JID
- ✅ Convierte a formato `número@s.whatsapp.net`
- ✅ Mantiene intacto el campo LID
- ✅ Actualiza solo campo JID

**Antes:**
```
LID: 549123456@lid
JID: 549123456@lid ❌
```

**Después:**
```
LID: 549123456@lid ✅ (sin cambios)
JID: 549123456@s.whatsapp.net ✅ (arreglado)
```

#### 3. **restore_backup.js** (VPS)
Restaura backup si algo sale mal:

```bash
node restore_backup.js 0  # Restaura último backup
```

## Proceso Completo

### En la VPS (/home/botwhatsapp):

1. **Validar antes de mapear:**
   ```bash
   node validate_and_backup.js
   ```
   - Verifica: 127 usuarios con LID === JID
   - Crea backup automático
   - Muestra preview de cambios

2. **Ejecutar mapeo:**
   ```bash
   node fix_users_mapping.js
   ```
   - Mapea los 127 usuarios
   - Muestra progreso en tiempo real
   - Resultado final con estadísticas

3. **Verificar resultado:**
   ```bash
   node validate_and_backup.js
   ```
   - Debe mostrar: `LID === JID: 0` ✅

### En caso de error:

```bash
node restore_backup.js 0
```

## Estadísticas Esperadas

**Antes:**
```
Total usuarios: 1577
Con JID válido: 1575
LID === JID: 127 ⚠️
Sin JID: 2
```

**Después:**
```
Total usuarios: 1577
Con JID válido: 1702 (↑ +127)
LID === JID: 0 ✅
Sin JID: 2
```

## ¿Qué Cambió?

### Para el Bot:
- ✅ Las menciones ahora resolverán nombres correctamente
- ✅ Los 127 usuarios tendrán JID válido
- ✅ Estructura BD intacta, solo actualizado JID

### Campos Afectados:
- **Actualizado:** `users_v2.jid` (127 registros)
- **Sin cambios:** `users_v2.lid`, `users_v2.id`, `users_v2.name`
- **Sin cambios:** `users_v2.countMsg`, estadísticas, etc.

## Timeline

1. ✅ Identificado problema: 127 usuarios con LID === JID
2. ✅ Scripts actualizados
3. 🔄 Próximo: Ejecutar en VPS

## Notas Técnicas

- Los números se extraen limpiando caracteres no numéricos
- Se valida mínimo 7 dígitos para ser número válido de WhatsApp
- Mantiene los LIDs intactos (no son problem, JID era el problema)
- Backup creado automáticamente antes de cualquier cambio
- Rollback disponible en cualquier momento

## Validación

```javascript
// Validar después del mapeo
WHERE lid IS NOT NULL AND jid IS NOT NULL AND lid = jid
// Resultado esperado: 0 registros
```

---

**Actualizado:** 2026-03-05
**Estado:** Listo para ejecutar en VPS
