const GQL_ENDPOINT = 'https://01yessenov.yu.edu.kz/api/graphql-engine/v1/graphql';
const SIGNIN_URL = 'https://01yessenov.yu.edu.kz/api/auth/signin';

function showTab(tabName, btn) {
    document.querySelectorAll('.tab-pane').forEach(el => el.style.display = 'none');
    document.getElementById('view-' + tabName).style.display = 'block';
    document.querySelectorAll('.menu-item').forEach(el => el.classList.remove('active'));
    btn.classList.add('active');
}

async function handleLogin() {
    const user = document.getElementById('username').value;
    const pass = document.getElementById('password').value;
    const errorBox = document.getElementById('auth-error');

    if (!user || !pass) return;

    try {
        const authHeader = btoa(`${user}:${pass}`);
        const response = await fetch(SIGNIN_URL, {
            method: 'POST',
            headers: { 'Authorization': `Basic ${authHeader}` }
        });

        if (!response.ok) throw new Error('Ошибка безопасности: неверные данные');
        
        const jwt = await response.json();
        localStorage.setItem('session_jwt', jwt);
        startSystem();
    } catch (err) {
        errorBox.innerText = err.message;
    }
}

function logout() {
    localStorage.removeItem('session_jwt');
    location.reload();
}

async function startSystem() {
    const token = localStorage.getItem('session_jwt');
    if (!token) return;

    document.getElementById('auth-screen').style.display = 'none';
    document.getElementById('profile-screen').style.display = 'flex';

    const query = `
    {
        user { login auditRatio totalUp totalDown }
        transaction(where: {type: {_eq: "xp"}}, order_by: {createdAt: asc}) { amount createdAt path }
        skills: transaction(where: {type: {_like: "skill_%"}}) { type amount }
        level: transaction(where: {type: {_eq: "level"}}, order_by: {amount: desc}, limit: 1) { amount }
        progress(where: {object: {type: {_eq: "project"}}}, order_by: {updatedAt: desc}) {
            grade updatedAt object { name }
        }
    }`;

    try {
        const response = await fetch(GQL_ENDPOINT, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ query })
        });
        const result = await response.json();
        processData(result.data);
    } catch (e) {
        logout();
    }
}

function processData(data) {
    const user = data.user[0];
    const totalXP = data.transaction.reduce((acc, t) => acc + t.amount, 0);

    document.getElementById('full-name').innerText = user.login;
    document.getElementById('avatar').innerText = user.login[0].toUpperCase();
    document.getElementById('lvl-badge').innerText = data.level[0]?.amount || "0";
    document.getElementById('total-xp-display').innerText = `${Math.round(totalXP/1000)} KB`;
    
    const upMB = (user.totalUp / 1000000).toFixed(2);
    const downMB = (user.totalDown / 1000000).toFixed(2);
    document.getElementById('up-val').innerText = upMB + " MB";
    document.getElementById('down-val').innerText = downMB + " MB";
    document.getElementById('ratio-num').innerText = user.auditRatio.toFixed(1);
    
    const success = Math.round((user.totalUp / (user.totalUp + user.totalDown)) * 100) || 0;
    document.getElementById('ratio-percent').innerText = success + "%";

    renderProjectsList(data.progress);
    renderAuditsList(user);
    renderSkills(data.skills);
    renderSmoothChart(data.transaction);
    renderDonut(success);
}

function renderSmoothChart(txs) {
    const svg = document.getElementById('xp-chart');
    if (!txs || txs.length === 0) return;
    let cumulative = 0;
    const totalXPValue = txs.reduce((a,b)=>a+b.amount,0);
    
    const points = txs.map((t, i) => {
        cumulative += t.amount;
        return {
            x: (i / (txs.length - 1)) * 800,
            y: 320 - (cumulative / totalXPValue) * 260 - 30,
            date: new Date(t.createdAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }),
            added: Math.round(t.amount/1000) + " KB",
            total: Math.round(cumulative/1000) + " KB",
            projectName: t.path.split('/').pop()
        };
    });

    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
        const xc = (points[i].x + points[i + 1].x) / 2;
        d += ` Q ${points[i].x} ${points[i].y}, ${xc} ${(points[i].y + points[i + 1].y) / 2}`;
    }
    d += ` T ${points[points.length - 1].x} ${points[points.length - 1].y}`;

    svg.innerHTML = `
        <defs>
            <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="var(--blue)" stop-opacity="0.3"/>
                <stop offset="100%" stop-color="transparent" stop-opacity="0"/>
            </linearGradient>
        </defs>
        <path d="${d} L 800 320 L 0 320 Z" fill="url(#chartFill)" />
        <path d="${d}" fill="none" stroke="var(--blue)" stroke-width="4" stroke-linecap="round" />
        ${points.map(p => `
            <rect x="${p.x - 5}" y="0" width="10" height="320" fill="transparent" style="cursor:crosshair"
                onmouseover="showInfo(event, '${p.projectName}', '${p.date}', '${p.added}', '${p.total}')" 
                onmouseout="hideInfo()" />
        `).join('')}
    `;
}

function showInfo(e, project, date, added, total) {
    const t = document.getElementById('tooltip');
    t.innerHTML = `<strong>${project.toUpperCase()}</strong><br>Дата: ${date}<br>Получено: <span style="color:var(--green)">+${added}</span><br>Всего: ${total}`;
    t.style.display = 'block';
    t.style.left = (e.pageX - 150) + 'px';
    t.style.top = (e.pageY - 120) + 'px';
}
function hideInfo() { document.getElementById('tooltip').style.display = 'none'; }

function renderSkills(skills) {
    const container = document.getElementById('skills-container');
    const best = {};
    skills.forEach(s => {
        const name = s.type.replace('skill_', '').toUpperCase();
        if(!best[name] || s.amount > best[name]) best[name] = s.amount;
    });
    container.innerHTML = Object.entries(best).map(([k,v]) => `
        <div class="skill-box"><span>${k}</span><b>${v}%</b></div>
    `).join('');
}

function renderDonut(pct) {
    const circle = 15.9155;
    document.getElementById('donut-box').innerHTML = `
        <svg width="180" height="180" viewBox="0 0 42 42">
            <circle cx="21" cy="21" r="${circle}" fill="transparent" stroke="var(--border)" stroke-width="3"></circle>
            <circle cx="21" cy="21" r="${circle}" fill="transparent" stroke="var(--green)" stroke-width="3" 
                stroke-dasharray="${pct} ${100 - pct}" stroke-dashoffset="25" stroke-linecap="round"></circle>
        </svg>`;
}

function renderProjectsList(projects) {
    const list = document.getElementById('projects-list');
    list.innerHTML = projects.map(p => `
        <div style="display:flex; justify-content:space-between; padding:10px; border-bottom:1px solid var(--border)">
            <span>${p.object.name}</span>
            <span style="color:${p.grade >= 1 ? 'var(--green)' : '#f85149'}">${p.grade >= 1 ? 'УСПЕХ' : 'ПРОВАЛ'}</span>
        </div>
    `).join('');
}

function renderAuditsList(user) {
    const list = document.getElementById('audits-list');
    list.innerHTML = `
        <div style="padding:15px; background:var(--side); border-radius:10px;">
            <p>Выполненные аудиты: ${(user.totalUp / 1000000).toFixed(2)} MB</p>
            <p>Полученные аудиты: ${(user.totalDown / 1000000).toFixed(2)} MB</p>
            <p>Текущий коэффициент: <strong>${user.auditRatio.toFixed(2)}</strong></p>
        </div>
    `;
}

if (localStorage.getItem('session_jwt')) startSystem();