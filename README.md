# 🚀 Bot WhatsApp Ultra-Fast (Baileys + SQLite)

[![JavaScript](https://img.shields.io/badge/Language-JavaScript-F7DF1E?logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![SQLite](https://img.shields.io/badge/Database-SQLite-07405E?logo=sqlite&logoColor=white)](https://sqlite.org/)
[![Baileys](https://img.shields.io/badge/Powered%20by-Baileys-blue)](https://github.com/WhiskeySockets/Baileys)
[![Status](https://img.shields.io/badge/Status-Production%20Ready-green)](#)

Un bot de WhatsApp de alto rendimiento desarrollado con **Node.js** y la librería **Baileys**. Diseñado específicamente para ser **ultra-rápido**, eficiente en recursos y con una arquitectura "Ultra-Clean". Ideal para grandes grupos o despliegues en PaaS como **Discloud**.

---

## ✨ Características Principales

### ⚡ Rendimiento Superior (RAM + SQLite)
A diferencia de otros bots que dependen de bases de datos lentas en red (como MongoDB), este bot utiliza una arquitectura híbrida:
*   **Data en RAM**: El estado del bot y los perfiles de usuario se cargan en memoria para respuestas instantáneas.
*   **Persistencia SQLite Síncrona**: Utiliza `better-sqlite3` para sincronizar los datos de la RAM al disco cada pocos segundos, garantizando seguridad sin sacrificar velocidad.
*   **Procesamiento Concurrente**: Los mensajes se manejan de forma asíncrona y paralela, evitando cuellos de botella.

### 🛡️ Seguridad y Resiliencia (Anti-Ban)
*   **Escudo de Privados**: Ignora automáticamente mensajes de extraños en chats privados para prevenir reportes de spam (causa #1 de baneos).
*   **Discovery de JIDs**: Resolución automática de identidades técnicas (LIDs) a números reales (PNs) para mantener la compatibilidad en todas las actualizaciones de WhatsApp.
*   **Task Queues**: Colas dedicadas para procesos pesados (Stickers, IA, Multimedia) para proteger la estabilidad del proceso principal.

### 🎮 Funcionalidades Integradas
*   **Economía RPG Completa**: Sistema de apuestas, bancos, trabajos, recompensas diarias y semanales.
*   **Inteligencia Artificial**: Integración profunda con **Google Gemini (IA)** para respuestas naturales y rápidas.
*   **Multimedia Pro**: Descarga de TikTok (sin marca de agua), YouTube (MP3/MP4), conversión de stickers nativa y más.
*   **Administración Avanzada**: Comandos de gestión de grupos (tags, avisos, antiflood, etc.).

---

## 🛠️ Instalación

### Requisitos Previos
*   **Node.js v20** o superior.
*   **FFmpeg** instalado en el sistema (requerido para stickers y conversión multimedia).

### Pasos
1.  **Clonar el repositorio**:
    ```bash
    git clone https://github.com/cortesano059-hue/botwhatsapp.git
    cd botwhatsapp
    ```
2.  **Instalar dependencias**:
    ```bash
    npm install
    ```
3.  **Configurar entorno**:
    Crea un archivo `.env` en la raíz basado en `.env.example`.
4.  **Iniciar el bot**:
    ```bash
    npm start
    ```
5.  **Vincular**: Escanea el código QR que aparecerá en la terminal con tu WhatsApp.

---

## ⚙️ Configuración (.env)

| Variable | Descripción |
| :--- | :--- |
| `OWNER_NUMBER` | Tu número de WhatsApp (ej: 34600112233) |
| `GEMINI_KEY` | Tu API Key de Google Gemini (opcional para funciones de IA) |
| `PREFIX` | Prefijo para los comandos (ej: `.`) |

---

## 📋 Comandos Disponibles (Resumen)

| Categoría | Ejemplo de Comandos |
| :--- | :--- |
| **💰 Economía** | `.bank`, `.work`, `.daily`, `.bet`, `.ruleta`, `.slots`, `.top` |
| **🛠️ Herramientas** | `.sticker`, `.play`, `.tiktok`, `.toimg`, `.reporte` |
| **🎮 Diversión** | `.ia`, `.gay`, `.love`, `.patada`, `.abrazo`, `.casar` |
| **🛡️ Admin** | `.kick`, `.ban`, `.mute`, `.warn`, `.hidetag`, `.antilink` |
| **👑 Owner** | `.cleanup`, `.estado`, `.eval`, `.restart`, `.addmoney` |

---

## 📂 Estructura del Proyecto

*   `src/index.js`: Punto de entrada y gestión de procesos.
*   `src/core/`: Motores de conexión y cargadores.
*   `src/messageHandler.js`: Lógica de enrutamiento y concurrencia.
*   `src/database/`: Persistencia local SQLite.
*   `src/utils/db.js`: API de acceso a datos en RAM/Disco.

---

## 📜 Licencia
Este proyecto está bajo la licencia **MIT**. Consulta el archivo `LICENSE` para más detalles.

---
*Desarrollado para ser el bot de WhatsApp definitivo en velocidad y limpieza.*
