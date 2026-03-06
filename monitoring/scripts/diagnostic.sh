#!/usr/bin/env bash
# Script de diagnóstico completo del sistema de monitoring

echo "🔍 DIAGNÓSTICO COMPLETO - Sistema de Monitoring"
echo "═══════════════════════════════════════════════════"
echo ""

# 1. Verificar crontab
echo "📋 1. CRONTAB ACTUAL:"
crontab -l 2>/dev/null | grep -E "dashboard|tg_commands|monitoring" || echo "  ⚠️  No hay entradas de monitoring en cron"
echo ""

# 2. Verificar archivos de scripts
echo "📂 2. SCRIPTS DE MONITORING:"
for script in dashboard_live.sh tg_commands.sh tg_commands.js; do
    path="/home/botwhatsapp/monitoring/scripts/$script"
    if [ -f "$path" ]; then
        echo "  ✅ $script"
        if [ -x "$path" ]; then
            echo "     Ejecutable: ✅"
        else
            echo "     Ejecutable: ❌ (ejecuta: chmod +x $path)"
        fi
    else
        echo "  ❌ $script - NO EXISTE"
    fi
done
echo ""

# 3. Verificar logs
echo "📝 3. LOGS RECIENTES:"
if [ -d "/home/botwhatsapp/monitoring/logs" ]; then
    echo "  Dashboard:"
    tail -3 /home/botwhatsapp/monitoring/logs/dashboard_live.log 2>/dev/null || echo "    No hay logs"
    echo "  Comandos:"
    tail -3 /home/botwhatsapp/monitoring/logs/tg_commands.log 2>/dev/null || echo "    No hay logs"
else
    echo "  ⚠️  Directorio de logs no existe"
fi
echo ""

# 4. Verificar estado de archivos
echo "📊 4. ESTADO DE ARCHIVOS:"
if [ -f "/home/botwhatsapp/monitoring/state/dashboard_state.env" ]; then
    echo "  Dashboard state: ✅"
    cat /home/botwhatsapp/monitoring/state/dashboard_state.env 2>/dev/null
else
    echo "  Dashboard state: ❌"
fi

if [ -f "/home/botwhatsapp/monitoring/state/tg_commands_offset.env" ]; then
    echo "  Commands offset: ✅"
    cat /home/botwhatsapp/monitoring/state/tg_commands_offset.env 2>/dev/null
else
    echo "  Commands offset: ❌ (se creará en primera ejecución)"
fi
echo ""

# 5. Verificar configuración
echo "⚙️  5. CONFIGURACIÓN:"
if [ -f "/home/botwhatsapp/monitoring/config/monitor.env" ]; then
    echo "  ✅ monitor.env existe"
    if grep -q "TG_TOKEN=" /home/botwhatsapp/monitoring/config/monitor.env; then
        echo "     TG_TOKEN: ✅"
    else
        echo "     TG_TOKEN: ❌"
    fi
    if grep -q "TG_CHAT_ID=" /home/botwhatsapp/monitoring/config/monitor.env; then
        echo "     TG_CHAT_ID: ✅"
    else
        echo "     TG_CHAT_ID: ❌"
    fi
else
    echo "  ❌ monitor.env NO EXISTE"
fi
echo ""

# 6. Test manual del dashboard
echo "🧪 6. TEST MANUAL DE DASHBOARD:"
if [ -x "/home/botwhatsapp/monitoring/scripts/dashboard_live.sh" ]; then
    echo "  Ejecutando dashboard_live.sh..."
    /home/botwhatsapp/monitoring/scripts/dashboard_live.sh 2>&1 | tail -5
else
    echo "  ❌ dashboard_live.sh no es ejecutable"
fi
echo ""

# 7. Test manual de comandos
echo "🧪 7. TEST MANUAL DE COMANDOS:"
if command -v node &> /dev/null; then
    echo "  Node.js: ✅ $(node --version)"
    echo "  Ejecutando test rápido..."
    cd /home/botwhatsapp
    node -e "console.log('Node funciona')" 2>&1
else
    echo "  ❌ Node.js no encontrado"
fi
echo ""

# 8. Verificar PM2
echo "📦 8. ESTADO PM2:"
if command -v pm2 &> /dev/null; then
    pm2 list | grep -E "bot-wa|status"
else
    echo "  ⚠️  PM2 no instalado"
fi
echo ""

echo "═══════════════════════════════════════════════════"
echo "✅ Diagnóstico completo"
echo ""
echo "🔧 RECOMENDACIONES:"
echo "  1. Si faltan scripts en cron, ejecuta:"
echo "     crontab -e"
echo "     Agrega estas líneas:"
echo "     * * * * * /home/botwhatsapp/monitoring/scripts/dashboard_live.sh"
echo "     * * * * * /home/botwhatsapp/monitoring/scripts/tg_commands.sh"
echo ""
echo "  2. Si hay errores de permisos:"
echo "     chmod +x /home/botwhatsapp/monitoring/scripts/*.sh"
echo ""
echo "  3. Si no hay logs, espera 1 minuto y revisa:"
echo "     tail -f /home/botwhatsapp/monitoring/logs/dashboard_live.log"
