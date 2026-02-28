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

function processCmdObject(cmd, filePath, categoryFolder) {
    if (!cmd || !cmd.name) return;
    if (cmd.name === 'menu') return;

    let usage = '.' + cmd.name;
    try {
        const code = fs.readFileSync(filePath, 'utf8');
        if (code.includes('getTarget') || code.includes('(!victim)')) {
            usage += ' @user';
        } else if (code.includes('(!text)') || code.includes('!text')) {
            usage += ' (texto)';
        } else if (code.includes('on/off')) {
            usage += ' (on/off)';
        }

        // Correcciones visuales igual que en la versión original del usuario
        if (cmd.name === 'castrar') usage = '.castrado/a @user';
        if (cmd.name === 'borrachos') usage = '.borracho/a @user';
        if (cmd.name === 'adictos') usage = '.adicto/a @user';
        if (cmd.name === 'babosos') usage = '.baboso/a @user';
        if (cmd.name === 'cagon') usage = '.cagón/a @user';
        if (cmd.name === 'carroneros') usage = '.carroñero/a @user';
        if (cmd.name === 'folladores') usage = '.follador/a @user';
        if (cmd.name === 'huevones') usage = '.huevón/a @user';
        if (cmd.name === 'lloron') usage = '.llorón/a @user';
        if (cmd.name === 'mentirosas') usage = '.mentiroso/a @user';
        if (cmd.name === 'maltratadores') usage = '.maltratador/a @user';
        if (cmd.name === 'payasos') usage = '.payaso/a @user';
        if (cmd.name === 'toxicos') usage = '.tóxico/a @user';
        if (cmd.name === 'vagos') usage = '.vago/a @user';
        if (cmd.name === 'puta') usage = '.puta/o @user';
        if (cmd.name === 'gordo') usage = '.gordo/a @user';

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
    } catch (e) { }
}

function processFile(filePath, categoryFolder) {
    if (!filePath.endsWith('.js') || filePath.endsWith('menu.js')) return;
    try {
        const exported = require(filePath);
        if (Array.isArray(exported)) {
            exported.forEach(cmd => processCmdObject(cmd, filePath, categoryFolder));
        } else {
            processCmdObject(exported, filePath, categoryFolder);
        }
    } catch (e) {
        console.error('Failed to parse', filePath, e.message);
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

const output = `--- ADMIN ---
${categories.admin.sort().join('\\n')}
--- SEC ---
${categories.sec.sort().join('\\n')}
--- TOOLS ---
${categories.tools.sort().join('\\n')}
--- OWNER ---
${categories.owner.sort().join('\\n')}
--- FUN ---
${categories.fun.sort().join('\\n')}
--- ECONOMY ---
${categories.economy.sort().join('\\n')}`;

fs.writeFileSync('commands-output2.txt', output);
console.log('Done!');
