const fs = require('fs');
const path = require('path');

const cmdDir = path.join(__dirname, 'src', 'commands');

function walkDir(dir) {
    let res = [];
    fs.readdirSync(dir).forEach(f => {
        const full = path.join(dir, f);
        if (fs.statSync(full).isDirectory()) res = res.concat(walkDir(full));
        else if (full.endsWith('.js')) res.push(full);
    });
    return res;
}

const files = walkDir(cmdDir);
let count = 0;

files.forEach(file => {
    const content = fs.readFileSync(file, 'utf8');

    // El string de reemplazo literal, sin problemas de interpolación de la consola
    const newContent = content.replace(
        /professionalResponse\(([^,\n]+),\s*([^,\n]+),\s*(.+?),\s*\[\s*\]\s*,\s*\{\s*(.*?quoted.*?)\s*\}\)/g,
        'professionalResponse($1, $2, $3, [m.sender || m.key.participant || m.participant], {$4})'
    );

    if (content !== newContent) {
        fs.writeFileSync(file, newContent, 'utf8');
        count++;
    }
});

console.log('Fixed ' + count + ' files SAFELY.');
