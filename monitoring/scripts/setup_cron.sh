#!/usr/bin/env bash
# Script para configurar cron de tg_commands automáticamente

echo "🔧 Configurando cron para comandos de Telegram..."

# Verificar si ya existe en cron
if crontab -l 2>/dev/null | grep -q "tg_commands.sh"; then
    echo "⚠️  La entrada ya existe en cron:"
    crontab -l | grep "tg_commands.sh"
    read -p "¿Quieres reemplazarla? (y/n): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo "❌ Cancelado"
        exit 0
    fi
    # Remover entrada existente
    crontab -l | grep -v "tg_commands.sh" | crontab -
    echo "🗑️  Entrada anterior removida"
fi

# Agregar nueva entrada
(crontab -l 2>/dev/null; echo "* * * * * /home/botwhatsapp/monitoring/scripts/tg_commands.sh") | crontab -

echo "✅ Cron configurado exitosamente!"
echo ""
echo "📋 Cron actual:"
crontab -l | grep "tg_commands"
echo ""
echo "✅ El bot ahora responderá automáticamente cada minuto"
echo "📱 Prueba enviando: /help o /groups en Telegram"
echo "⏰ Espera hasta 60 segundos para la respuesta"
