const fs = require('fs');
const path = require('path');

const cmdDir = path.join(__dirname, 'src', 'commands');

const categories = {
    owner: [],
    admin: [],
    sec: [],
    tools: [],
    fun: [],
    economy: []
};

function processFile(filePath, categoryFolder) {
    if (!filePath.endsWith('.js') || filePath.endsWith('menu.js')) return;
    try {
        const cmd = require(filePath);
        if (cmd && cmd.name) {
            let name = '.' + cmd.name;
            let usage = name;

            const code = fs.readFileSync(filePath, 'utf8');
            if (code.includes('getTarget') || code.includes('(!victim)')) {
                usage += ' @user';
            } else if (code.includes('!text') || code.includes('(!text)')) {
                usage += ' (texto)';
            } else if (code.includes('on/off')) {
                usage += ' (on/off)';
            }

            // Mapeo manual para los sufijos de género
            if (cmd.name === 'castrar') usage = '.castrado/a @user';
            if (cmd.name === 'borracho') usage = '.borracho/a @user';
            // Dejar el menu limpio

            if (categoryFolder === 'owner') {
                categories.owner.push(usage);
            } else if (categoryFolder === 'admin') {
                if (['antigp', 'antilink', 'antiviewonce', 'forceviewonce'].includes(cmd.name)) {
                    categories.sec.push(usage);
                } else {
                    categories.admin.push(usage);
                }
            } else if (categoryFolder === 'fun') {
                categories.fun.push(usage);
            } else if (categoryFolder === 'economy') {
                categories.economy.push(usage);
            } else {
                categories.tools.push(usage);
            }
        }
    } catch (e) {
        // Ignorar fallos de require
    }
}

function walkDir(dir, category) {
    const files = fs.readdirSync(dir);
    for (const f of files) {
        const full = path.join(dir, f);
        if (fs.statSync(full).isDirectory()) {
            walkDir(full, category || f);
        } else {
            processFile(full, category);
        }
    }
}

walkDir(cmdDir, null);

console.log('--- ADMIN ---');
console.log(categories.admin.sort().join('\\n'));
console.log('--- SEC ---');
console.log(categories.sec.sort().join('\\n'));
console.log('--- TOOLS ---');
console.log(categories.tools.sort().join('\\n'));
console.log('--- OWNER ---');
console.log(categories.owner.sort().join('\\n'));
console.log('--- FUN ---');
console.log(categories.fun.sort().join('\\n'));
console.log('--- ECONOMY ---');
console.log(categories.economy.sort().join('\\n'));
