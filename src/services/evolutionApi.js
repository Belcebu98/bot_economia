class EvolutionApiService {
    constructor() {
        this.baseUrl = (process.env.API_URL || '').replace(/\/$/, '');
        this.apiKey = process.env.INSTANCE_TOKEN || process.env.GLOBAL_API_KEY;
        this.instanceName = encodeURIComponent(process.env.INSTANCE_NAME || '');
    }

    async sendMessage(remoteJid, text) {
        // Usamos fetch nativo (más rápido y ligero que axios)
        fetch(`${this.baseUrl}/message/sendText/${this.instanceName}`, {
            method: 'POST',
            headers: {
                'apikey': this.apiKey,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                number: remoteJid.split('@')[0],
                text: text,
                delay: 0
            })
        }).catch(() => { }); // Fuego y olvido para máxima velocidad
    }

    async registerWebhook(webhookUrl) {
        fetch(`${this.baseUrl}/webhook/set/${this.instanceName}`, {
            method: 'POST',
            headers: {
                'apikey': this.apiKey,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                webhook: { url: `${webhookUrl}/webhook`, enabled: true, events: ["MESSAGES_UPSERT"] }
            })
        }).catch(() => { });
    }
}

module.exports = new EvolutionApiService();
