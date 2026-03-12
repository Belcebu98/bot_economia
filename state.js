// Este archivo nos ayudará a manejar el estado del bot entre diferentes módulos.

// Usamos un Map para poder, en el futuro, manejar múltiples chats a la vez.
// La clave será el JID del chat y el valor será la función que resuelve la promesa.

export const einfoPromiseResolvers = new Map();
export const bankPromiseResolvers = new Map(); 
export const betPromiseResolvers = new Map(); // Nuevo: para esperar respuestas de .bet
