const STORAGE_KEY = 'xProgress_currentDay';
const HISTORY_KEY = 'xProgress_history';
const EXPIRY_MS   = 24 * 60 * 60 * 1000; // 24 hours

let state = {
    'single-post': false,
    threads:       false,
    opinion:       false,
    replies:       0,
    completed:     false,
    savedAt:       null,
    dateKey:       ''
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function getTodayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function fmtTime(ms) {
    const h = Math.floor(ms / 3_600_000);
    const m = Math.floor((ms % 3_600_000) / 60_000);
    const s = Math.floor((ms % 60_000) / 1_000);
    return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
}

// ── Storage ───────────────────────────────────────────────────────────────────

function loadFromStorage() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;

    const data = JSON.parse(raw);

    // Expired?
    if (data.savedAt && (Date.now() - data.savedAt) >= EXPIRY_MS) {
        localStorage.removeItem(STORAGE_KEY);
        return;
    }

    // Different calendar day (midnight roll)?
    if (data.dateKey !== getTodayKey()) {
        localStorage.removeItem(STORAGE_KEY);
        return;
    }

    state = data;
}

function saveToStorage() {
    state.savedAt  = Date.now();
    state.dateKey  = getTodayKey();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// Check expiry every minute and reset form if fired while page is open
function checkExpiry() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;

    const data = JSON.parse(raw);
    if (data.savedAt && (Date.now() - data.savedAt) >= EXPIRY_MS) {
        localStorage.removeItem(STORAGE_KEY);
        state = { 'single-post': false, threads: false, opinion: false,
                  replies: 0, completed: false, savedAt: null, dateKey: '' };
        renderForm();
        showToast('Form data cleared — new day, new goals!');
    }
}

// ── Clock ─────────────────────────────────────────────────────────────────────

function updateClock() {
    const now    = new Date();
    const DAYS   = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    const MONTHS = ['January','February','March','April','May','June',
                    'July','August','September','October','November','December'];

    document.getElementById('show-day').textContent       = DAYS[now.getDay()];
    document.getElementById('show-full-date').textContent =
        `${MONTHS[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()}`;

    const h = String(now.getHours()).padStart(2,'0');
    const m = String(now.getMinutes()).padStart(2,'0');
    const s = String(now.getSeconds()).padStart(2,'0');
    document.getElementById('show-time').textContent = `${h}:${m}:${s}`;

    updateExpiryCountdown();
}

// ── Expiry banner ─────────────────────────────────────────────────────────────

function updateExpiryCountdown() {
    const notice = document.getElementById('expiry-notice');

    if (!state.savedAt) {
        notice.style.display = 'none';
        return;
    }

    const remaining = EXPIRY_MS - (Date.now() - state.savedAt);

    if (remaining <= 0) {
        notice.style.display = 'none';
        return;
    }

    notice.style.display = 'flex';
    document.getElementById('expiry-countdown').textContent = fmtTime(remaining);

    // Warn orange when < 2 hours left
    notice.classList.toggle('expiring-soon', remaining < 2 * 3_600_000);
}

// ── Form interactions ─────────────────────────────────────────────────────────

function toggleTask(taskId) {
    if (state.completed) return;
    state[taskId] = !state[taskId];
    saveToStorage();
    renderForm();
}

function changeReplies(delta) {
    if (state.completed) return;
    state.replies = Math.max(0, state.replies + delta);
    saveToStorage();
    renderForm();
}

function submitDay() {
    if (state.completed) return;
    state.completed = true;
    saveToStorage();
    saveToHistory();
    renderForm();
    renderHistory();
    updateStats();
    showToast('Day marked complete! Keep it up 🚀');
}

// ── Render form ───────────────────────────────────────────────────────────────

function renderForm() {
    ['single-post', 'threads', 'opinion'].forEach(id => {
        const el = document.getElementById(`task-${id}`);
        el.classList.toggle('checked', !!state[id]);
        el.classList.toggle('locked',  state.completed);
    });

    // Replies
    const replies = state.replies;
    const pct     = Math.min(100, Math.round((replies / 50) * 100));
    document.getElementById('replies-display').textContent   = replies;
    document.getElementById('replies-pct').textContent       = `${pct}% of daily goal`;
    const bar = document.getElementById('replies-progress');
    bar.style.width = `${pct}%`;
    bar.classList.toggle('goal-met', pct >= 100);

    // Counter buttons
    ['btn-minus','btn-minus10','btn-plus','btn-plus10'].forEach(id => {
        document.getElementById(id).disabled = state.completed;
    });

    // Submit button
    const btn = document.getElementById('submit-btn');
    if (state.completed) {
        btn.textContent = '✓ Day Completed';
        btn.classList.add('completed');
        btn.disabled = true;
        document.getElementById('today-status').textContent = "Great job! Today's progress is saved.";
    } else {
        btn.textContent = 'Mark Day Complete ✓';
        btn.classList.remove('completed');
        btn.disabled = false;
        document.getElementById('today-status').textContent = 'Track what you did on X today';
    }

    updateExpiryCountdown();
}

// ── History ───────────────────────────────────────────────────────────────────

function saveToHistory() {
    const history  = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    const todayKey = getTodayKey();

    if (history.find(h => h.dateKey === todayKey)) return; // already saved

    const now    = new Date();
    const DAYS   = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

    history.unshift({
        dateKey:     todayKey,
        displayDate: `${DAYS[now.getDay()]}, ${MONTHS[now.getMonth()]} ${now.getDate()} ${now.getFullYear()}`,
        'single-post': state['single-post'],
        threads:       state.threads,
        opinion:       state.opinion,
        replies:       state.replies,
        completedAt:   Date.now()
    });

    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

function renderHistory() {
    const history   = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    const container = document.getElementById('history-container');

    if (history.length === 0) {
        container.innerHTML = `
            <div class="empty-history">
                <div class="empty-icon">📊</div>
                <div class="empty-title">No completed days yet</div>
                <div class="empty-sub">Fill in today's form and hit "Mark Day Complete"</div>
            </div>`;
        return;
    }

    const TASK_META = [
        { key: 'single-post', label: 'Single Post', icon: '📝' },
        { key: 'threads',     label: 'Threads',     icon: '🧵' },
        { key: 'opinion',     label: 'Opinion',     icon: '💡' },
    ];

    container.innerHTML = `<div class="history-list">${
        history.map(entry => {
            const doneCount = TASK_META.filter(t => entry[t.key]).length;
            // Score: 70% from tasks (each = 23.3%), 30% from replies (capped at 50)
            const score = Math.round((doneCount / 3) * 70 + Math.min(entry.replies, 50) / 50 * 30);

            const tags = TASK_META.map(t =>
                `<span class="tag ${entry[t.key] ? 'done' : 'skipped'}">${t.icon} ${t.label}</span>`
            ).join('');

            return `
                <div class="history-item">
                    <div class="history-item-header">
                        <span class="history-date">${entry.displayDate}</span>
                        <span class="history-score">${score}% done</span>
                    </div>
                    <div class="history-tags">
                        ${tags}
                        <span class="tag replies">💬 ${entry.replies} replies</span>
                    </div>
                </div>`;
        }).join('')
    }</div>`;
}

function clearHistory() {
    if (!confirm('Clear all progress history? This cannot be undone.')) return;
    localStorage.removeItem(HISTORY_KEY);
    renderHistory();
    updateStats();
    showToast('History cleared');
}

// ── Stats ─────────────────────────────────────────────────────────────────────

function updateStats() {
    const history = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');

    document.getElementById('stat-total').textContent =
        history.length;

    document.getElementById('stat-replies').textContent =
        history.reduce((sum, e) => sum + (e.replies || 0), 0);

    // Streak: count consecutive days ending today (or yesterday if today not done)
    const dateSet    = new Set(history.map(h => h.dateKey));
    const todayKey   = getTodayKey();
    const todayDone  = dateSet.has(todayKey);
    let   check      = new Date();
    if (!todayDone) check.setDate(check.getDate() - 1);

    let streak = 0;
    while (true) {
        const key = `${check.getFullYear()}-${String(check.getMonth()+1).padStart(2,'0')}-${String(check.getDate()).padStart(2,'0')}`;
        if (dateSet.has(key)) { streak++; check.setDate(check.getDate() - 1); }
        else break;
    }

    document.getElementById('stat-streak').textContent = streak;
}

// ── Toast ─────────────────────────────────────────────────────────────────────

function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 3000);
}

// ── Boot ──────────────────────────────────────────────────────────────────────

function init() {
    loadFromStorage();
    renderForm();
    renderHistory();
    updateStats();
    updateClock();
    setInterval(updateClock, 1000);  // live clock + expiry countdown
    setInterval(checkExpiry, 60_000); // auto-clear check every minute
}

init();
