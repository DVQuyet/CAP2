// Q-6: liệt kê mọi route của các router đang mount trong server.js (không mở cổng, không chạm DB).
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.VOICE_SCHEDULED_JOB_DISABLED = 'true';
process.env.VOICE_STORAGE_ROOT = process.env.VOICE_STORAGE_ROOT
    || require('path').join(require('os').tmpdir(), 'cap2-voice-test');

const path = require('path');
const fs = require('fs');

const SRC = path.join(__dirname, '..', 'src', 'modules');
// [tiền tố mount, đường dẫn module]; phải khớp các dòng app.use('/api/...') trong server.js (test đối chiếu).
const MOUNTS = [
    ['/api/media', path.join(SRC, 'media', 'media.routes')],
    ['/api/public', path.join(SRC, 'site-content', 'siteContent.routes'), 'publicRouter'],
    ['/api/calendar', path.join(SRC, 'calendar', 'calendar.routes')],
    ['/api/invitations', path.join(SRC, 'invitations', 'invitation.routes')],
    ['/api/me', path.join(SRC, 'me', 'me.routes')],
    ['/api/auth', path.join(SRC, 'auth', 'auth.routes')],
    ['/api/billing', path.join(SRC, 'billing', 'billing.routes')],
    ['/api/payments', path.join(SRC, 'payment', 'payment.routes')],
    ['/api', path.join(SRC, 'genealogy', 'tree.routes')],
    ['/api/manager', path.join(SRC, 'manager', 'manager.routes')],
    ['/api/member', path.join(SRC, 'member', 'member.routes')],
    ['/api/admin/landing', path.join(SRC, 'site-content', 'siteContent.routes'), 'adminRouter'],
    ['/api/admin', path.join(SRC, 'admin', 'admin.routes')],
    ['/api/ai', path.join(SRC, 'ai', 'ai.routes')],
    ['/api/chatbot', path.join(SRC, 'chatbot', 'chatbotRoutes')],
    ['/api/voice', path.join(__dirname, '..', '..', 'voice', 'backend', 'backendRoutes')],
];

const joinPath = (a, b) => (a + (b === '/' ? '' : b)).replace(/\/+/g, '/') || '/';

// Middleware gắn ở cấp router (router.use(verifyToken)) áp cho mọi route khai báo sau nó.
function walk(router, prefix, out, inherited = []) {
    const shared = [...inherited];
    for (const layer of router.stack) {
        if (layer.route) {
            const handlers = [...shared, ...layer.route.stack.map((l) => l.handle)];
            for (const method of Object.keys(layer.route.methods)) {
                out.push({ method: method.toUpperCase(), path: joinPath(prefix, String(layer.route.path)), handlers });
            }
        } else if (layer.handle && layer.handle.stack) {
            walk(layer.handle, prefix, out, shared);
        } else if (layer.slash) {
            shared.push(layer.handle);
        }
    }
}

function listRoutes() {
    const out = [];
    for (const [prefix, file, key] of MOUNTS) {
        const mod = require(file);
        const router = key ? mod[key] : mod;
        walk(router, prefix, out);
    }
    return out;
}

const serverMounts = () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    return [...src.matchAll(/^app\.use\('(\/api[^']*)',\s*[A-Za-z]/gm)].map((m) => m[1]);
};

module.exports = { MOUNTS, listRoutes, serverMounts };
