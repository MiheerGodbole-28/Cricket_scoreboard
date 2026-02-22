// ========================================
// SUPABASE CONFIGURATION
// Replace the two values below with your
// own from Supabase → Settings → API
// ========================================
const SUPABASE_URL = 'https://vovtrxohcbwrjejywshn.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZvdnRyeG9oY2J3cmplanl3c2huIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE3NjQ2OTYsImV4cCI6MjA4NzM0MDY5Nn0.6jXzrcZcxJ8kXvWwfxuRu7LJ2-RwjWpqDfxrCcjKj6U';

const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ========================================
// GLOBAL VARIABLES
// ========================================
let currentUser = null;
let isAdmin = false;
let currentMatchId = null;
let currentScoringMatch = null;
let lastBalls = [];

// Realtime subscription references
let liveMatchesSubscription = null;
let currentMatchSubscription = null;
let commentaryLoaded = false;

// ========================================
// INITIALIZATION
// ========================================
document.addEventListener('DOMContentLoaded', async function () {
    console.log('Cricket Tournament App Initialized — Supabase');

    // Check if already logged in
    const { data: { session } } = await db.auth.getSession();
    if (session) {
        currentUser = session.user;
        isAdmin = true;
        showAdminUI();
        stopLiveListeners();
        loadAllData();
    } else {
        currentUser = null;
        isAdmin = false;
        hideAdminUI();
        startLiveListeners();
    }

    // Listen for auth state changes
    db.auth.onAuthStateChange((_event, session) => {
        if (session) {
            currentUser = session.user;
            isAdmin = true;
            showAdminUI();
            stopLiveListeners();
            loadAllData();
        } else {
            currentUser = null;
            isAdmin = false;
            hideAdminUI();
            startLiveListeners();
        }
    });

    setupEventListeners();
});

// ========================================
// EVENT LISTENERS SETUP
// ========================================
function setupEventListeners() {
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            switchTab(this.getAttribute('data-tab'));
        });
    });

    const mobileToggle = document.getElementById('mobileMenuToggle');
    if (mobileToggle) mobileToggle.addEventListener('click', toggleMobileMenu);

    document.getElementById('loginBtn').addEventListener('click', openLoginModal);
    document.getElementById('logoutBtn').addEventListener('click', logout);

    const closeModalBtn = document.querySelector('.close-modal');
    if (closeModalBtn) closeModalBtn.addEventListener('click', closeLoginModal);

    document.getElementById('loginForm').addEventListener('submit', handleLogin);
    document.getElementById('addTeamForm').addEventListener('submit', handleAddTeam);
    document.getElementById('addPlayerForm').addEventListener('submit', handleAddPlayer);
    document.getElementById('addMatchForm').addEventListener('submit', handleAddMatch);

    document.getElementById('scoringMatchSelect').addEventListener('change', handleScoringMatchSelect);
    document.getElementById('confirmTossBtn').addEventListener('click', confirmToss);
    document.getElementById('startInningsBtn').addEventListener('click', startInnings);
    document.getElementById('endInningsBtn').addEventListener('click', endInnings);
    document.getElementById('endMatchBtn').addEventListener('click', endMatch);
    document.getElementById('confirmBatsmenBtn').addEventListener('click', confirmBatsmen);
    document.getElementById('confirmBowlerBtn').addEventListener('click', confirmBowler);
    document.getElementById('strikeChangeBtn').addEventListener('click', changeStrike);
    document.getElementById('changeBowlerBtn').addEventListener('click', showChangeBowler);
    document.getElementById('wicketBtn').addEventListener('click', showWicketModal);
    document.getElementById('cancelWicketBtn').addEventListener('click', closeWicketModal);
    document.getElementById('wicketForm').addEventListener('submit', handleWicket);
    document.getElementById('undoBtn').addEventListener('click', undoLastBall);
    const commentaryBtn = document.getElementById('loadCommentaryBtn');
    if (commentaryBtn) commentaryBtn.addEventListener('click', toggleCommentary);
    document.querySelectorAll('.run-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            recordBall(parseInt(this.getAttribute('data-runs')), false, null);
        });
    });

    document.querySelectorAll('.extra-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            handleExtra(this.getAttribute('data-extra'));
        });
    });

    window.addEventListener('click', function (e) {
        if (e.target === document.getElementById('loginModal')) closeLoginModal();
        if (e.target === document.getElementById('wicketModal')) closeWicketModal();
    });
}

// ========================================
// UI UTILITIES
// ========================================
function toggleMobileMenu() {
    document.getElementById('mainNav').classList.toggle('mobile-open');
    document.getElementById('mobileMenuToggle').classList.toggle('active');
}

function switchTab(tabName) {
    document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));

    const selectedTab = document.getElementById(tabName + 'Tab');
    if (selectedTab) selectedTab.classList.add('active');

    const selectedBtn = document.querySelector(`[data-tab="${tabName}"]`);
    if (selectedBtn) selectedBtn.classList.add('active');

    document.getElementById('mainNav').classList.remove('mobile-open');
    document.getElementById('mobileMenuToggle').classList.remove('active');

    if (tabName !== 'live' && currentMatchSubscription) {
        currentMatchSubscription.unsubscribe();
        currentMatchSubscription = null;
        currentMatchId = null;
    }

    if (tabName === 'live') loadLiveMatchesOnce();
    else if (tabName === 'points') loadPointsTable();
    else if (tabName === 'stats') loadStats();
    else if (tabName === 'previous') loadPreviousMatches();
    else if (tabName === 'teams') loadTeamsManagement();
    else if (tabName === 'matches') loadMatchesManagement();
    else if (tabName === 'scoring') loadScoringInterface();
}

function showAdminUI() {
    document.getElementById('loginBtn')?.classList.add('hidden');
    document.getElementById('logoutBtn')?.classList.remove('hidden');
    document.querySelectorAll('.admin-only').forEach(el => el.classList.remove('hidden'));
    const indicator = document.getElementById('refreshIndicator');
    if (indicator) indicator.classList.add('hidden');
}

function hideAdminUI() {
    document.getElementById('loginBtn')?.classList.remove('hidden');
    document.getElementById('logoutBtn')?.classList.add('hidden');
    document.querySelectorAll('.admin-only').forEach(el => el.classList.add('hidden'));
    const indicator = document.getElementById('refreshIndicator');
    if (indicator) {
        indicator.innerHTML = '🟢 Live';
        indicator.classList.remove('hidden');
    }
}

function openLoginModal() {
    document.getElementById('loginModal').classList.remove('hidden');
}

function closeLoginModal() {
    document.getElementById('loginModal').classList.add('hidden');
    document.getElementById('loginForm')?.reset();
    const msg = document.getElementById('loginMessage');
    if (msg) msg.textContent = '';
}

async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;
    const messageEl = document.getElementById('loginMessage');

    const { error } = await db.auth.signInWithPassword({ email, password });

    if (error) {
        messageEl.style.color = 'red';
        messageEl.textContent = 'Login failed: ' + error.message;
    } else {
        messageEl.style.color = 'green';
        messageEl.textContent = 'Login successful!';
        setTimeout(closeLoginModal, 1000);
    }
}

async function logout() {
    stopLiveListeners();
    await db.auth.signOut();
    switchTab('live');
    startLiveListeners();
    alert('Logged out successfully.');
}

// ========================================
// REALTIME LISTENERS
// ========================================
function startLiveListeners() {
    attachLiveMatchesListener();
}

function stopLiveListeners() {
    if (liveMatchesSubscription) {
        liveMatchesSubscription.unsubscribe();
        liveMatchesSubscription = null;
    }
    if (currentMatchSubscription) {
        currentMatchSubscription.unsubscribe();
        currentMatchSubscription = null;
    }
}

function attachLiveMatchesListener() {
    if (liveMatchesSubscription) {
        liveMatchesSubscription.unsubscribe();
        liveMatchesSubscription = null;
    }

    // Initial load
    loadLiveMatchesOnce();

    // Then subscribe to changes
    liveMatchesSubscription = db
        .channel('live-matches')
        .on('postgres_changes',
            { event: '*', schema: 'public', table: 'matches' },
            () => { loadLiveMatchesOnce(); }
        )
        .subscribe();
}

// ========================================
// LOAD FUNCTIONS
// ========================================
function loadPublicData() {
    loadLiveMatchesOnce();
    loadPointsTable();
}

function loadAllData() {
    loadLiveMatchesOnce();
    loadPointsTable();
    if (isAdmin) {
        loadTeamsManagement();
        loadMatchesManagement();
        loadScoringInterface();
    }
}

async function loadLiveMatchesOnce() {
    const { data, error } = await db
        .from('matches')
        .select('*')
        .in('status', ['live', 'upcoming'])
        .order('date_time', { ascending: true });

    if (error) { console.error('Error loading live matches:', error); return; }
    renderLiveMatchesList(data || []);
}

// ========================================
// UTILITY FUNCTIONS
// ========================================
function formatDate(dateStr) {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function calculateStrikeRate(runs, balls) {
    if (!balls) return '0.00';
    return ((runs / balls) * 100).toFixed(2);
}

function calculateEconomy(runs, balls) {
    if (!balls) return '0.00';
    return (runs / (balls / 6)).toFixed(2);
}

function formatOvers(balls) {
    return `${Math.floor(balls / 6)}.${balls % 6}`;
}

function showMessage(message) {
    alert(message);
}

// ========================================
// TEAM MANAGEMENT
// ========================================
async function handleAddTeam(e) {
    e.preventDefault();
    const name = document.getElementById('teamName').value;
    const short_name = document.getElementById('teamShortName').value.toUpperCase();

    const { error } = await db.from('teams').insert({ name, short_name, players: [] });

    if (error) { showMessage('Error adding team: ' + error.message); return; }
    showMessage('Team added successfully!');
    document.getElementById('addTeamForm').reset();
    loadTeamsManagement();
}

async function handleAddPlayer(e) {
    e.preventDefault();
    const teamId = document.getElementById('playerTeamSelect').value;
    const playerName = document.getElementById('playerName').value;
    const playerRole = document.getElementById('playerRole').value;

    // Fetch current players
    const { data: teamData, error: fetchError } = await db
        .from('teams').select('players').eq('id', teamId).single();

    if (fetchError) { showMessage('Error fetching team: ' + fetchError.message); return; }

    const updatedPlayers = [
        ...(teamData.players || []),
        { id: Date.now().toString(), name: playerName, role: playerRole }
    ];

    const { error } = await db.from('teams').update({ players: updatedPlayers }).eq('id', teamId);

    if (error) { showMessage('Error adding player: ' + error.message); return; }
    showMessage('Player added successfully!');
    document.getElementById('addPlayerForm').reset();
    loadTeamsManagement();
}

async function loadTeamsManagement() {
    const { data: teams, error } = await db.from('teams').select('*').order('name');
    if (error) { console.error('Error loading teams:', error); return; }

    const playerTeamSelect = document.getElementById('playerTeamSelect');
    const matchTeam1Select = document.getElementById('matchTeam1');
    const matchTeam2Select = document.getElementById('matchTeam2');

    playerTeamSelect.innerHTML = '<option value="">-- Select Team --</option>';
    matchTeam1Select.innerHTML = '<option value="">-- Select Team 1 --</option>';
    matchTeam2Select.innerHTML = '<option value="">-- Select Team 2 --</option>';

    const teamsList = document.getElementById('teamsList');
    teamsList.innerHTML = '';

    (teams || []).forEach(team => {
        playerTeamSelect.add(new Option(team.name, team.id));
        matchTeam1Select.add(new Option(team.name, team.id));
        matchTeam2Select.add(new Option(team.name, team.id));

        const teamItem = document.createElement('div');
        teamItem.className = 'team-item';
        teamItem.innerHTML = `
            <h4>${team.name} (${team.short_name})</h4>
            <div class="players-list">
                <strong>Players:</strong>
                ${team.players && team.players.length > 0
                    ? team.players.map(p => `<div class="player-name">• ${p.name} - ${p.role}</div>`).join('')
                    : '<div class="player-name">No players added yet</div>'
                }
            </div>
        `;
        teamsList.appendChild(teamItem);
    });
}

// ========================================
// MATCH MANAGEMENT
// ========================================
async function handleAddMatch(e) {
    e.preventDefault();
    const team1Id = document.getElementById('matchTeam1').value;
    const team2Id = document.getElementById('matchTeam2').value;
    const total_overs = parseInt(document.getElementById('matchOvers').value);
    const date_time = document.getElementById('matchDateTime').value;
    const venue = document.getElementById('matchVenue').value;

    if (team1Id === team2Id) { showMessage('Please select different teams!'); return; }

    const { data: teams, error: teamError } = await db
        .from('teams').select('*').in('id', [team1Id, team2Id]);

    if (teamError) { showMessage('Error fetching teams: ' + teamError.message); return; }

    const team1 = teams.find(t => t.id === team1Id);
    const team2 = teams.find(t => t.id === team2Id);

    const { error } = await db.from('matches').insert({
        team1: { id: team1.id, name: team1.name, shortName: team1.short_name },
        team2: { id: team2.id, name: team2.name, shortName: team2.short_name },
        total_overs, date_time, venue,
        status: 'upcoming', current_innings: 0, innings: []
    });

    if (error) { showMessage('Error creating match: ' + error.message); return; }
    showMessage('Match created successfully!');
    document.getElementById('addMatchForm').reset();
    loadMatchesManagement();
}

async function loadMatchesManagement() {
    const { data: matches, error } = await db.from('matches').select('*').order('date_time', { ascending: false });
    if (error) { console.error('Error loading matches:', error); return; }

    const matchesList = document.getElementById('matchesList');
    matchesList.innerHTML = '';

    if (!matches || matches.length === 0) {
        matchesList.innerHTML = '<p>No matches created yet</p>';
        return;
    }

    matches.forEach(match => {
        const matchItem = document.createElement('div');
        matchItem.className = 'match-item';

        let statusBadge = '';
        if (match.status === 'live') statusBadge = '<span class="match-status live">LIVE</span>';
        else if (match.status === 'completed') statusBadge = '<span class="match-status completed">COMPLETED</span>';
        else statusBadge = '<span class="match-status upcoming">UPCOMING</span>';

        matchItem.innerHTML = `
            <h4>${match.team1.name} vs ${match.team2.name}</h4>
            ${statusBadge}
            <p><strong>Venue:</strong> ${match.venue}</p>
            <p><strong>Date:</strong> ${formatDate(match.date_time)}</p>
            <p><strong>Overs:</strong> ${match.total_overs}</p>
        `;
        matchesList.appendChild(matchItem);
    });
}

// ========================================
// LIVE MATCHES
// ========================================
function renderLiveMatchesList(matches) {
    const liveMatchesList = document.getElementById('liveMatchesList');
    liveMatchesList.innerHTML = '';

    if (!matches || matches.length === 0) {
        liveMatchesList.innerHTML = '<p style="color:white;text-align:center;padding:20px;">No live or upcoming matches</p>';
        return;
    }

    matches.forEach(match => {
        const matchCard = document.createElement('div');
        matchCard.className = `match-card ${match.status === 'live' ? 'live' : ''}`;
        matchCard.onclick = () => showMatchDetails(match.id);

        const statusBadge = match.status === 'live'
            ? '<span class="match-status live">● LIVE</span>'
            : '<span class="match-status upcoming">UPCOMING</span>';

        let team1Score = '-', team2Score = '-';
        if (match.innings && match.innings.length > 0) {
            const inn1 = match.innings[0];
            team1Score = `${inn1.runs}/${inn1.wickets} (${formatOvers(inn1.balls)})`;
            if (match.innings.length > 1) {
                const inn2 = match.innings[1];
                team2Score = `${inn2.runs}/${inn2.wickets} (${formatOvers(inn2.balls)})`;
            }
        }

        matchCard.innerHTML = `
            ${statusBadge}
            <h4>${match.team1.name} vs ${match.team2.name}</h4>
            <div class="team-row">
                <span class="team-name">${match.team1.shortName}</span>
                <span class="team-score">${team1Score}</span>
            </div>
            <div class="team-row">
                <span class="team-name">${match.team2.shortName}</span>
                <span class="team-score">${team2Score}</span>
            </div>
            <p style="font-size:12px;color:#666;margin-top:10px;">${match.venue}</p>
        `;
        liveMatchesList.appendChild(matchCard);
    });
}

function showMatchDetails(matchId) {
    currentMatchId = matchId;

    if (currentMatchSubscription) {
        currentMatchSubscription.unsubscribe();
        currentMatchSubscription = null;
    }

    commentaryLoaded = false;
    const commentaryBtn = document.getElementById('loadCommentaryBtn');
    const commentaryList = document.getElementById('ballCommentary');
    commentaryList.innerHTML = '';
    commentaryList.classList.add('hidden');
    commentaryBtn.textContent = 'Show Commentary ▼';

    // Initial load
    db.from('matches').select('*').eq('id', matchId).single()
        .then(({ data, error }) => {
            if (error || !data) { showMessage('Match not found'); return; }
            renderMatchDetails(data);
        });

    // Realtime subscription for this match
    currentMatchSubscription = db
        .channel(`match-${matchId}`)
        .on('postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'matches', filter: `id=eq.${matchId}` },
            (payload) => { renderMatchDetails(payload.new); }
        )
        .subscribe();
}

function renderMatchDetails(match) {
    document.getElementById('matchDetails').classList.remove('hidden');
    document.getElementById('matchTitle').textContent = `${match.team1.name} vs ${match.team2.name}`;

    const statusEl = document.getElementById('matchStatus');
    statusEl.textContent = match.status.toUpperCase();
    statusEl.className = `match-status ${match.status}`;

    if (match.innings && match.innings.length > 0) {
        const inn1 = match.innings[0];
        document.getElementById('team1Name').textContent = inn1.battingTeamName || match.team1.name;
        document.getElementById('team1Score').textContent = `${inn1.runs}/${inn1.wickets}`;
        document.getElementById('team1Overs').textContent = `(${formatOvers(inn1.balls)} ov)`;

        if (match.innings.length > 1) {
            const inn2 = match.innings[1];
            document.getElementById('team2Name').textContent = inn2.battingTeamName || match.team2.name;
            document.getElementById('team2Score').textContent = `${inn2.runs}/${inn2.wickets}`;
            document.getElementById('team2Overs').textContent = `(${formatOvers(inn2.balls)} ov)`;
        } else {
            document.getElementById('team2Name').textContent = match.team2.name;
            document.getElementById('team2Score').textContent = '-';
            document.getElementById('team2Overs').textContent = '';
        }
    } else {
        document.getElementById('team1Name').textContent = match.team1.name;
        document.getElementById('team1Score').textContent = '-';
        document.getElementById('team1Overs').textContent = '';
        document.getElementById('team2Name').textContent = match.team2.name;
        document.getElementById('team2Score').textContent = '-';
        document.getElementById('team2Overs').textContent = '';
    }

    renderPartnership(match);
    loadBattingScorecard(match);
    loadBowlingScorecard(match);
    document.getElementById('matchDetails').scrollIntoView({ behavior: 'smooth' });
}

function renderPartnership(match) {
    const container = document.getElementById('partnershipDetails');
    if (!match.innings || match.current_innings === 0) { container.innerHTML = ''; return; }
    const inn = match.innings[match.current_innings - 1];
    if (!inn) { container.innerHTML = ''; return; }

    const striker = inn.batsmen?.find(b => b.id === inn.striker);
    const nonStriker = inn.batsmen?.find(b => b.id === inn.nonStriker);

    container.innerHTML = (striker && nonStriker)
        ? `<span>${striker.name}* ${striker.runs}(${striker.balls})</span> &nbsp;|&nbsp; <span>${nonStriker.name} ${nonStriker.runs}(${nonStriker.balls})</span>`
        : '';
}

function toggleCommentary() {
    const commentaryList = document.getElementById('ballCommentary');
    const btn = document.getElementById('loadCommentaryBtn');

    if (commentaryList.classList.contains('hidden')) {
        commentaryList.classList.remove('hidden');
        btn.textContent = 'Hide Commentary ▲';
        if (!commentaryLoaded && currentMatchId) loadBallCommentary(currentMatchId);
    } else {
        commentaryList.classList.add('hidden');
        btn.textContent = 'Show Commentary ▼';
    }
}

async function loadBallCommentary(matchId) {
    const { data, error } = await db
        .from('balls')
        .select('*')
        .eq('match_id', matchId)
        .order('created_at', { ascending: false })
        .limit(20);

    if (error) { console.error('Error loading commentary:', error); return; }

    const commentaryList = document.getElementById('ballCommentary');
    commentaryList.innerHTML = '';
    commentaryLoaded = true;

    if (!data || data.length === 0) {
        commentaryList.innerHTML = '<p>No balls bowled yet</p>';
        return;
    }

    data.forEach(ball => {
        const item = document.createElement('div');
        item.className = 'commentary-item';
        item.innerHTML = `<div class="ball-info">${formatOvers(ball.over_ball)}</div><div class="ball-desc">${ball.description}</div>`;
        commentaryList.appendChild(item);
    });
}

// ========================================
// SCORECARDS
// ========================================
function loadBattingScorecard(match) {
    const tableBody = document.getElementById('battingTableBody');
    tableBody.innerHTML = '';

    if (!match.innings || match.innings.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center">No batting data yet</td></tr>';
        return;
    }

    const inn = match.innings[match.current_innings - 1] || match.innings[match.innings.length - 1];
    if (!inn?.batsmen?.length) {
        tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center">No batting data yet</td></tr>';
        return;
    }

    inn.batsmen.forEach(batsman => {
        const row = document.createElement('tr');
        if (batsman.isStriker) row.classList.add('striker');
        row.innerHTML = `
            <td>${batsman.name}</td>
            <td>${batsman.runs}</td>
            <td>${batsman.balls}</td>
            <td>${batsman.fours || 0}</td>
            <td>${batsman.sixes || 0}</td>
            <td>${calculateStrikeRate(batsman.runs, batsman.balls)}</td>
            <td>${batsman.status || (batsman.isOut ? 'Out' : 'Not Out')}</td>
        `;
        tableBody.appendChild(row);
    });
}

function loadBowlingScorecard(match) {
    const tableBody = document.getElementById('bowlingTableBody');
    tableBody.innerHTML = '';

    if (!match.innings || match.innings.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center">No bowling data yet</td></tr>';
        return;
    }

    const inn = match.innings[match.current_innings - 1] || match.innings[match.innings.length - 1];
    if (!inn?.bowlers?.length) {
        tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center">No bowling data yet</td></tr>';
        return;
    }

    inn.bowlers.forEach(bowler => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${bowler.name}</td>
            <td>${formatOvers(bowler.balls)}</td>
            <td>${bowler.maidens || 0}</td>
            <td>${bowler.runs}</td>
            <td>${bowler.wickets}</td>
            <td>${bowler.extras || 0}</td>
            <td>${calculateEconomy(bowler.runs, bowler.balls)}</td>
        `;
        tableBody.appendChild(row);
    });
}

// ========================================
// POINTS TABLE
// ========================================
async function loadPointsTable() {
    const { data: teams } = await db.from('teams').select('*');
    const { data: matches } = await db.from('matches').select('*').eq('status', 'completed');

    if (!teams) return;

    const pointsData = {};
    teams.forEach(team => {
        pointsData[team.id] = {
            name: team.name, played: 0, won: 0, lost: 0, tied: 0,
            points: 0, nrr: 0,
            totalRunsScored: 0, totalBallsFaced: 0,
            totalRunsConceded: 0, totalBallsBowled: 0
        };
    });

    (matches || []).forEach(match => {
        if (!match.innings || match.innings.length < 2) return;
        const inn1 = match.innings[0];
        const inn2 = match.innings[1];
        const t1 = match.team1.id;
        const t2 = match.team2.id;
        if (!pointsData[t1] || !pointsData[t2]) return;

        pointsData[t1].played++;
        pointsData[t2].played++;

        const t1BattedFirst = inn1.battingTeamId === t1;
        if (t1BattedFirst) {
            pointsData[t1].totalRunsScored += inn1.runs; pointsData[t1].totalBallsFaced += inn1.balls;
            pointsData[t1].totalRunsConceded += inn2.runs; pointsData[t1].totalBallsBowled += inn2.balls;
            pointsData[t2].totalRunsScored += inn2.runs; pointsData[t2].totalBallsFaced += inn2.balls;
            pointsData[t2].totalRunsConceded += inn1.runs; pointsData[t2].totalBallsBowled += inn1.balls;
        } else {
            pointsData[t2].totalRunsScored += inn1.runs; pointsData[t2].totalBallsFaced += inn1.balls;
            pointsData[t2].totalRunsConceded += inn2.runs; pointsData[t2].totalBallsBowled += inn2.balls;
            pointsData[t1].totalRunsScored += inn2.runs; pointsData[t1].totalBallsFaced += inn2.balls;
            pointsData[t1].totalRunsConceded += inn1.runs; pointsData[t1].totalBallsBowled += inn1.balls;
        }

        if (match.result) {
            if (match.result.includes('Tied') || match.result.includes('tied')) {
                pointsData[t1].tied++; pointsData[t2].tied++;
                pointsData[t1].points += 1; pointsData[t2].points += 1;
            } else if (match.result.includes(match.team1.name)) {
                pointsData[t1].won++; pointsData[t2].lost++; pointsData[t1].points += 2;
            } else if (match.result.includes(match.team2.name)) {
                pointsData[t2].won++; pointsData[t1].lost++; pointsData[t2].points += 2;
            }
        }
    });

    Object.values(pointsData).forEach(team => {
        if (team.played > 0) {
            const rrFor = team.totalBallsFaced > 0 ? team.totalRunsScored / (team.totalBallsFaced / 6) : 0;
            const rrAgainst = team.totalBallsBowled > 0 ? team.totalRunsConceded / (team.totalBallsBowled / 6) : 0;
            team.nrr = rrFor - rrAgainst;
        }
    });

    const sorted = Object.values(pointsData).sort((a, b) => b.points - a.points || b.nrr - a.nrr);
    const tableBody = document.getElementById('pointsTableBody');
    tableBody.innerHTML = '';
    sorted.forEach((team, i) => {
        const row = document.createElement('tr');
        row.innerHTML = `<td>${i + 1}</td><td>${team.name}</td><td>${team.played}</td><td>${team.won}</td><td>${team.lost}</td><td>${team.tied}</td><td>${team.nrr.toFixed(3)}</td><td><strong>${team.points}</strong></td>`;
        tableBody.appendChild(row);
    });
}

// ========================================
// PREVIOUS MATCHES
// ========================================
async function loadPreviousMatches() {
    const { data: matches, error } = await db
        .from('matches').select('*').eq('status', 'completed')
        .order('completed_at', { ascending: false });

    if (error) { console.error(error); return; }

    const list = document.getElementById('previousMatchesList');
    list.innerHTML = '';

    if (!matches || matches.length === 0) {
        list.innerHTML = '<p style="color:white;text-align:center;padding:20px;">No completed matches yet</p>';
        return;
    }

    matches.forEach(match => {
        const card = document.createElement('div');
        card.className = 'match-card';
        card.onclick = () => showPreviousMatchDetails(match.id);

        let t1Score = '-', t2Score = '-';
        if (match.innings?.length > 0) {
            const i1 = match.innings[0];
            t1Score = `${i1.runs}/${i1.wickets} (${formatOvers(i1.balls)})`;
            if (match.innings.length > 1) {
                const i2 = match.innings[1];
                t2Score = `${i2.runs}/${i2.wickets} (${formatOvers(i2.balls)})`;
            }
        }

        card.innerHTML = `
            <span class="match-status completed">COMPLETED</span>
            <h4>${match.team1.name} vs ${match.team2.name}</h4>
            <div class="team-row"><span class="team-name">${match.team1.shortName}</span><span class="team-score">${t1Score}</span></div>
            <div class="team-row"><span class="team-name">${match.team2.shortName}</span><span class="team-score">${t2Score}</span></div>
            <p style="font-size:12px;color:#4CAF50;margin-top:10px;font-weight:600;">${match.result || 'Result pending'}</p>
        `;
        list.appendChild(card);
    });
}

async function showPreviousMatchDetails(matchId) {
    const { data: match, error } = await db.from('matches').select('*').eq('id', matchId).single();
    if (error || !match) { showMessage('Match not found'); return; }

    document.getElementById('previousMatchDetails').classList.remove('hidden');
    document.getElementById('prevMatchTitle').textContent = `${match.team1.name} vs ${match.team2.name}`;
    document.getElementById('prevMatchResult').textContent = match.result || 'Result pending';
    document.getElementById('prevMotm').textContent = match.man_of_the_match?.name || '-';
    document.getElementById('prevBestBat').textContent = match.best_batsman ? `${match.best_batsman.name} (${match.best_batsman.runs})` : '-';
    document.getElementById('prevBestBowl').textContent = match.best_bowler ? `${match.best_bowler.name} (${match.best_bowler.wickets}/${match.best_bowler.runs})` : '-';

    if (match.innings?.length >= 2) {
        const i1 = match.innings[0], i2 = match.innings[1];
        document.getElementById('prevTeam1Name').textContent = i1.battingTeamName;
        document.getElementById('prevTeam1Score').textContent = `${i1.runs}/${i1.wickets}`;
        document.getElementById('prevTeam1Overs').textContent = `(${formatOvers(i1.balls)} ov)`;
        document.getElementById('prevTeam2Name').textContent = i2.battingTeamName;
        document.getElementById('prevTeam2Score').textContent = `${i2.runs}/${i2.wickets}`;
        document.getElementById('prevTeam2Overs').textContent = `(${formatOvers(i2.balls)} ov)`;
        loadPreviousInningsScorecard(i1, 1);
        loadPreviousInningsScorecard(i2, 2);
    }
    document.getElementById('previousMatchDetails').scrollIntoView({ behavior: 'smooth' });
}

function loadPreviousInningsScorecard(innings, num) {
    const battingBody = document.getElementById(`prevInnings${num}BattingBody`);
    battingBody.innerHTML = '';
    if (innings.batsmen?.length > 0) {
        innings.batsmen.forEach(b => {
            const row = document.createElement('tr');
            row.innerHTML = `<td>${b.name}</td><td>${b.runs}</td><td>${b.balls}</td><td>${b.fours||0}</td><td>${b.sixes||0}</td><td>${calculateStrikeRate(b.runs,b.balls)}</td><td>${b.status||(b.isOut?'Out':'Not Out')}</td>`;
            battingBody.appendChild(row);
        });
    } else {
        battingBody.innerHTML = '<tr><td colspan="7" style="text-align:center">No data</td></tr>';
    }

    const bowlingBody = document.getElementById(`prevInnings${num}BowlingBody`);
    bowlingBody.innerHTML = '';
    if (innings.bowlers?.length > 0) {
        innings.bowlers.forEach(b => {
            const row = document.createElement('tr');
            row.innerHTML = `<td>${b.name}</td><td>${formatOvers(b.balls)}</td><td>${b.maidens||0}</td><td>${b.runs}</td><td>${b.wickets}</td><td>${b.extras||0}</td><td>${calculateEconomy(b.runs,b.balls)}</td>`;
            bowlingBody.appendChild(row);
        });
    } else {
        bowlingBody.innerHTML = '<tr><td colspan="7" style="text-align:center">No data</td></tr>';
    }
}

// ========================================
// STATS
// ========================================
async function loadStats() {
    const { data: matches } = await db.from('matches').select('*').eq('status', 'completed');
    const playerStats = {};

    (matches || []).forEach(match => {
        if (!match.innings) return;
        match.innings.forEach(innings => {
            innings.batsmen?.forEach(b => {
                const key = b.name + '||' + innings.battingTeamName;
                if (!playerStats[key]) playerStats[key] = { name: b.name, team: innings.battingTeamName, runs: 0, wickets: 0, wBalls: 0, wRuns: 0, motmCount: 0 };
                playerStats[key].runs += b.runs || 0;
            });
            innings.bowlers?.forEach(b => {
                const key = b.name + '||' + innings.fieldingTeamName;
                if (!playerStats[key]) playerStats[key] = { name: b.name, team: innings.fieldingTeamName, runs: 0, wickets: 0, wBalls: 0, wRuns: 0, motmCount: 0 };
                playerStats[key].wickets += b.wickets || 0;
                playerStats[key].wBalls += b.balls || 0;
                playerStats[key].wRuns += b.runs || 0;
            });
        });
        if (match.man_of_the_match) {
            Object.keys(playerStats).forEach(k => {
                if (playerStats[k].name === match.man_of_the_match.name) playerStats[k].motmCount++;
            });
        }
    });

    const all = Object.values(playerStats);

    const battingBody = document.getElementById('battingRankingsBody');
    battingBody.innerHTML = '';
    [...all].sort((a, b) => b.runs - a.runs).slice(0, 10).forEach((p, i) => {
        const row = document.createElement('tr');
        row.innerHTML = `<td>${i+1}</td><td>${p.name}</td><td>${p.team||'-'}</td><td><strong>${p.runs}</strong></td>`;
        battingBody.appendChild(row);
    });

    const bowlingBody = document.getElementById('bowlingRankingsBody');
    bowlingBody.innerHTML = '';
    [...all].sort((a, b) => b.wickets - a.wickets || (a.wRuns/(a.wBalls||1)) - (b.wRuns/(b.wBalls||1))).slice(0, 10).forEach((p, i) => {
        const row = document.createElement('tr');
        row.innerHTML = `<td>${i+1}</td><td>${p.name}</td><td>${p.team||'-'}</td><td><strong>${p.wickets}</strong></td>`;
        bowlingBody.appendChild(row);
    });

    const mvp = [...all].sort((a, b) => b.motmCount - a.motmCount || b.runs - a.runs)[0];
    document.getElementById('mvpName').textContent = (mvp && mvp.runs > 0) ? mvp.name : 'No data yet';
    document.getElementById('mvpPoints').textContent = (mvp && mvp.runs > 0) ? `${mvp.runs} runs | ${mvp.wickets} wickets | ${mvp.motmCount} MOTM award(s)` : '';
}

// ========================================
// SCORING INTERFACE
// ========================================
async function loadScoringInterface() {
    const { data: matches } = await db.from('matches').select('*').in('status', ['upcoming', 'live']);
    const select = document.getElementById('scoringMatchSelect');
    select.innerHTML = '<option value="">-- Select Match --</option>';
    (matches || []).forEach(m => select.add(new Option(`${m.team1.name} vs ${m.team2.name} (${m.status})`, m.id)));
}

async function handleScoringMatchSelect() {
    const matchId = document.getElementById('scoringMatchSelect').value;
    if (!matchId) {
        document.getElementById('scoringInterface').classList.add('hidden');
        currentScoringMatch = null;
        return;
    }

    const { data: match } = await db.from('matches').select('*').eq('id', matchId).single();
    if (!match) return;

    currentScoringMatch = match;
    document.getElementById('scoringInterface').classList.remove('hidden');
    document.getElementById('scoringMatchTitle').textContent = `${match.team1.name} vs ${match.team2.name}`;
    refreshScoringUI();
}

function refreshScoringUI() {
    if (!currentScoringMatch) return;
    const match = currentScoringMatch;

    const tossSelection = document.getElementById('tossSelection');
    const tossInfoDisplay = document.getElementById('tossInfoDisplay');
    const startInningsBtn = document.getElementById('startInningsBtn');
    const endInningsBtn = document.getElementById('endInningsBtn');
    const endMatchBtn = document.getElementById('endMatchBtn');
    const batsmenSelection = document.getElementById('batsmenSelection');
    const bowlerSelection = document.getElementById('bowlerSelection');
    const currentPlayers = document.getElementById('currentPlayers');
    const scoringControls = document.getElementById('scoringControls');

    [batsmenSelection, bowlerSelection, currentPlayers, scoringControls].forEach(el => el.classList.add('hidden'));
    [startInningsBtn, endInningsBtn, endMatchBtn].forEach(el => el.classList.add('hidden'));

    if (!match.toss) {
        tossSelection.classList.remove('hidden');
        tossInfoDisplay.classList.add('hidden');
        const tw = document.getElementById('tossWinnerSelect');
        tw.innerHTML = '<option value="">-- Select Toss Winner --</option>';
        tw.add(new Option(match.team1.name, match.team1.id));
        tw.add(new Option(match.team2.name, match.team2.id));
        return;
    }

    tossSelection.classList.add('hidden');
    tossInfoDisplay.classList.remove('hidden');
    document.getElementById('tossInfoText').textContent =
        `${match.toss.winnerName} won the toss and chose to ${match.toss.decision === 'bat' ? 'bat' : 'bowl'} first`;

    if (match.status === 'upcoming' || match.current_innings === 0) {
        startInningsBtn.classList.remove('hidden');
        return;
    }

    if (match.status === 'live') {
        const inn = match.innings[match.current_innings - 1];

        document.getElementById('scoringBattingTeam').textContent = inn.battingTeamName;
        document.getElementById('scoringScore').textContent = `${inn.runs}/${inn.wickets}`;
        document.getElementById('scoringOvers').textContent = `(${formatOvers(inn.balls)})`;

        if (!inn.striker || !inn.bowler) {
            if (!inn.striker) showBatsmenSelection();
            else showBowlerSelection();
            return;
        }

        const totalBalls = match.total_overs * 6;
        const oversComplete = inn.balls >= totalBalls;
        const allOut = inn.wickets >= 10;
        const inningsComplete = oversComplete || allOut;

        currentPlayers.classList.remove('hidden');

        const striker = inn.batsmen?.find(b => b.id === inn.striker);
        const nonStriker = inn.batsmen?.find(b => b.id === inn.nonStriker);
        const bowler = inn.bowlers?.find(b => b.id === inn.bowler);

        document.getElementById('currentStriker').textContent = striker?.name || '-';
        document.getElementById('strikerStats').textContent = striker ? `${striker.runs}(${striker.balls})` : '0(0)';
        document.getElementById('currentNonStriker').textContent = nonStriker?.name || '-';
        document.getElementById('nonStrikerStats').textContent = nonStriker ? `${nonStriker.runs}(${nonStriker.balls})` : '0(0)';
        document.getElementById('currentBowler').textContent = bowler?.name || '-';
        document.getElementById('bowlerStats').textContent = bowler ? `${bowler.wickets}-${bowler.runs} (${formatOvers(bowler.balls)})` : '0-0 (0.0)';

        if (inningsComplete) {
            scoringControls.classList.add('hidden');
            if (match.current_innings === 1) { endInningsBtn.classList.remove('hidden'); }
            else { endMatchBtn.classList.remove('hidden'); }

            const reason = oversComplete ? `All ${match.total_overs} overs completed` : 'All 10 wickets have fallen';
            const action = match.current_innings === 1 ? 'Click "End Innings" to start the second innings.' : 'Click "End Match" to finish the match.';
            let banner = document.getElementById('inningsCompleteBanner');
            if (!banner) {
                banner = document.createElement('div');
                banner.id = 'inningsCompleteBanner';
                banner.style.cssText = 'background:linear-gradient(135deg,#FF9800,#F57C00);color:white;padding:16px 20px;border-radius:10px;font-weight:700;font-size:16px;text-align:center;margin-bottom:20px;';
                currentPlayers.insertAdjacentElement('afterend', banner);
            }
            banner.textContent = `🏏 ${reason}. ${action}`;
        } else {
            scoringControls.classList.remove('hidden');
            endInningsBtn.classList.remove('hidden');
            endMatchBtn.classList.remove('hidden');
            const existingBanner = document.getElementById('inningsCompleteBanner');
            if (existingBanner) existingBanner.remove();
        }

        renderThisOver(inn);
        renderScoringCommentary(match.id);
    }
}

function renderThisOver(inn) {
    const container = document.getElementById('thisOverBalls');
    container.innerHTML = '';
    (inn.thisOver || []).forEach(ball => {
        const span = document.createElement('span');
        span.className = 'over-ball';
        if (ball.isWicket) { span.classList.add('wicket'); span.textContent = 'W'; }
        else if (ball.extraType) { span.classList.add('extra'); span.textContent = ball.extraType === 'wide' ? 'Wd' : ball.extraType === 'noball' ? 'Nb' : ball.runs || '0'; }
        else { if (ball.runs === 4) span.classList.add('four'); if (ball.runs === 6) span.classList.add('six'); span.textContent = ball.runs; }
        container.appendChild(span);
    });
}

async function renderScoringCommentary(matchId) {
    const { data } = await db.from('balls').select('*').eq('match_id', matchId).order('created_at', { ascending: false }).limit(10);
    const container = document.getElementById('scoringCommentary');
    container.innerHTML = '';
    (data || []).forEach(ball => {
        const item = document.createElement('div');
        item.className = 'commentary-item';
        item.innerHTML = `<div class="ball-info">${formatOvers(ball.over_ball)}</div><div class="ball-desc">${ball.description}</div>`;
        container.appendChild(item);
    });
}

async function confirmToss() {
    const winnerId = document.getElementById('tossWinnerSelect').value;
    const decision = document.getElementById('tossDecisionSelect').value;
    if (!winnerId || !decision) { showMessage('Please select toss winner and decision.'); return; }

    const match = currentScoringMatch;
    const winnerName = match.team1.id === winnerId ? match.team1.name : match.team2.name;
    const battingTeam = decision === 'bat' ? (match.team1.id === winnerId ? match.team1 : match.team2) : (match.team1.id === winnerId ? match.team2 : match.team1);
    const fieldingTeam = battingTeam.id === match.team1.id ? match.team2 : match.team1;

    const { error } = await db.from('matches').update({
        toss: { winnerId, winnerName, decision },
        batting_first_team: battingTeam,
        fielding_first_team: fieldingTeam
    }).eq('id', match.id);

    if (error) { showMessage('Error saving toss: ' + error.message); return; }
    currentScoringMatch = { ...match, toss: { winnerId, winnerName, decision }, batting_first_team: battingTeam, fielding_first_team: fieldingTeam };
    refreshScoringUI();
}

async function startInnings() {
    const match = currentScoringMatch;
    const inningsIndex = match.innings ? match.innings.length : 0;

    let battingTeam, fieldingTeam;
    if (inningsIndex === 0) {
        battingTeam = match.batting_first_team || match.team1;
        fieldingTeam = match.fielding_first_team || match.team2;
    } else {
        battingTeam = match.innings[0].battingTeamId === match.team1.id ? match.team2 : match.team1;
        fieldingTeam = match.innings[0].battingTeamId === match.team1.id ? match.team1 : match.team2;
    }

    const newInnings = {
        inningsNumber: inningsIndex + 1,
        battingTeamId: battingTeam.id, battingTeamName: battingTeam.name,
        fieldingTeamId: fieldingTeam.id, fieldingTeamName: fieldingTeam.name,
        runs: 0, wickets: 0, balls: 0,
        batsmen: [], bowlers: [],
        striker: null, nonStriker: null, bowler: null, thisOver: []
    };

    const updatedInnings = [...(match.innings || []), newInnings];

    const { error } = await db.from('matches').update({
        status: 'live', innings: updatedInnings, current_innings: inningsIndex + 1
    }).eq('id', match.id);

    if (error) { showMessage('Error starting innings: ' + error.message); return; }
    currentScoringMatch = { ...match, status: 'live', innings: updatedInnings, current_innings: inningsIndex + 1 };
    showBatsmenSelection();
    refreshScoringUI();
}

async function showBatsmenSelection() {
    const match = currentScoringMatch;
    const inn = match.innings[match.current_innings - 1];
    const { data: team } = await db.from('teams').select('players').eq('id', inn.battingTeamId).single();
    const players = team?.players || [];
    const usedIds = (inn.batsmen || []).map(b => b.id);

    const ss = document.getElementById('strikerSelect');
    const ns = document.getElementById('nonStrikerSelect');
    ss.innerHTML = '<option value="">-- Select Striker --</option>';
    ns.innerHTML = '<option value="">-- Select Non-Striker --</option>';
    players.filter(p => !usedIds.includes(p.id)).forEach(p => {
        ss.add(new Option(p.name, p.id + '||' + p.name));
        ns.add(new Option(p.name, p.id + '||' + p.name));
    });

    document.getElementById('batsmenSelection').classList.remove('hidden');
    document.getElementById('bowlerSelection').classList.add('hidden');
    document.getElementById('currentPlayers').classList.add('hidden');
    document.getElementById('scoringControls').classList.add('hidden');
}

async function showBowlerSelection() {
    const match = currentScoringMatch;
    const inn = match.innings[match.current_innings - 1];
    const { data: team } = await db.from('teams').select('players').eq('id', inn.fieldingTeamId).single();
    const players = team?.players || [];

    const bs = document.getElementById('bowlerSelect');
    bs.innerHTML = '<option value="">-- Select Bowler --</option>';
    players.forEach(p => bs.add(new Option(p.name, p.id + '||' + p.name)));

    document.getElementById('bowlerSelection').classList.remove('hidden');
    document.getElementById('batsmenSelection').classList.add('hidden');
}

async function confirmBatsmen() {
    const sv = document.getElementById('strikerSelect').value;
    const nv = document.getElementById('nonStrikerSelect').value;
    if (!sv || !nv || sv === nv) { showMessage('Please select two different batsmen.'); return; }

    const [sid, sname] = sv.split('||');
    const [nid, nname] = nv.split('||');
    const match = currentScoringMatch;
    const idx = match.current_innings - 1;
    const innings = [...match.innings];
    const inn = { ...innings[idx] };
    const batsmen = [...(inn.batsmen || [])];

    if (!batsmen.find(b => b.id === sid)) batsmen.push({ id: sid, name: sname, runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, isStriker: true, status: 'Not Out' });
    if (!batsmen.find(b => b.id === nid)) batsmen.push({ id: nid, name: nname, runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, isStriker: false, status: 'Not Out' });

    inn.batsmen = batsmen;
    inn.striker = sid;
    inn.nonStriker = nid;
    innings[idx] = inn;

    const { error } = await db.from('matches').update({ innings }).eq('id', match.id);
    if (error) { showMessage('Error confirming batsmen: ' + error.message); return; }
    currentScoringMatch = { ...match, innings };
    document.getElementById('batsmenSelection').classList.add('hidden');
    showBowlerSelection();
}

async function confirmBowler() {
    const bv = document.getElementById('bowlerSelect').value;
    if (!bv) { showMessage('Please select a bowler.'); return; }

    const [bid, bname] = bv.split('||');
    const match = currentScoringMatch;
    const idx = match.current_innings - 1;
    const innings = [...match.innings];
    const inn = { ...innings[idx] };
    const bowlers = [...(inn.bowlers || [])];

    if (!bowlers.find(b => b.id === bid)) bowlers.push({ id: bid, name: bname, balls: 0, runs: 0, wickets: 0, maidens: 0, extras: 0 });
    inn.bowlers = bowlers;
    inn.bowler = bid;
    innings[idx] = inn;

    const { error } = await db.from('matches').update({ innings }).eq('id', match.id);
    if (error) { showMessage('Error confirming bowler: ' + error.message); return; }
    currentScoringMatch = { ...match, innings };
    document.getElementById('bowlerSelection').classList.add('hidden');
    refreshScoringUI();
}

async function changeStrike() {
    const match = currentScoringMatch;
    const idx = match.current_innings - 1;
    const innings = [...match.innings];
    const inn = { ...innings[idx] };

    const temp = inn.striker;
    inn.striker = inn.nonStriker;
    inn.nonStriker = temp;
    inn.batsmen = inn.batsmen.map(b => ({ ...b, isStriker: b.id === inn.striker }));
    innings[idx] = inn;

    const { error } = await db.from('matches').update({ innings }).eq('id', match.id);
    if (error) { showMessage('Error changing strike: ' + error.message); return; }
    currentScoringMatch = { ...match, innings };
    refreshScoringUI();
}

function showChangeBowler() { showBowlerSelection(); }

async function showWicketModal() {
    const match = currentScoringMatch;
    const inn = match.innings[match.current_innings - 1];

    // Populate batsmen out dropdown
    const wbs = document.getElementById('wicketBatsmanSelect');
    wbs.innerHTML = '<option value="">-- Select --</option>';
    inn.batsmen?.filter(b => !b.isOut).forEach(b => wbs.add(new Option(b.name, b.id + '||' + b.name)));

    // Populate fielder dropdown
    const fs = document.getElementById('fielderSelect');
    fs.innerHTML = '<option value="">-- Select Fielder --</option>';
    const { data: fteam } = await db.from('teams').select('players').eq('id', inn.fieldingTeamId).single();
    fteam?.players?.forEach(p => fs.add(new Option(p.name, p.name)));

    // Populate new batsman dropdown
    const nbs = document.getElementById('newBatsmanSelect');
    nbs.innerHTML = '<option value="">-- Select --</option>';

    const { data: bteam } = await db.from('teams').select('players').eq('id', inn.battingTeamId).single();
    const usedIds = inn.batsmen?.map(b => b.id) || [];
    const availableBatsmen = bteam?.players?.filter(p => !usedIds.includes(p.id)) || [];
    availableBatsmen.forEach(p => nbs.add(new Option(p.name, p.id + '||' + p.name)));

    // ── FIX: if no batsmen left (last wicket), hide the field and remove required ──
    const newBatsmanGroup = nbs.closest('.form-group') || nbs.parentElement;
    if (availableBatsmen.length === 0) {
        nbs.removeAttribute('required');
        newBatsmanGroup.style.display = 'none';
    } else {
        nbs.setAttribute('required', 'required');
        newBatsmanGroup.style.display = '';
    }

    document.getElementById('wicketModal').classList.remove('hidden');
}

function closeWicketModal() {
    document.getElementById('wicketModal').classList.add('hidden');
    document.getElementById('wicketForm').reset();
    // Restore new batsman field visibility for next time
    const nbs = document.getElementById('newBatsmanSelect');
    const newBatsmanGroup = nbs.closest('.form-group') || nbs.parentElement;
    nbs.setAttribute('required', 'required');
    newBatsmanGroup.style.display = '';
}

async function handleWicket(e) {
    e.preventDefault();
    const bv = document.getElementById('wicketBatsmanSelect').value;
    const wicketType = document.getElementById('wicketType').value;
    const fielder = document.getElementById('fielderSelect').value;
    const nbv = document.getElementById('newBatsmanSelect').value;

    if (!bv || !wicketType) { showMessage('Please fill in all required fields.'); return; }

    const [outId, outName] = bv.split('||');
    const match = currentScoringMatch;
    const idx = match.current_innings - 1;
    const innings = [...match.innings];
    const inn = { ...innings[idx] };

    const totalBalls = match.total_overs * 6;
    if (inn.balls >= totalBalls) { showMessage(`All ${match.total_overs} overs complete. Click "End Innings".`); closeWicketModal(); return; }
    if (inn.wickets >= 10) { showMessage('All 10 wickets fallen. Click "End Innings".'); closeWicketModal(); return; }

    inn.batsmen = inn.batsmen.map(b => {
        if (b.id === outId) {
            let status = wicketType;
            if ((wicketType === 'Caught' || wicketType === 'Run Out') && fielder) status = `${wicketType} (${fielder})`;
            return { ...b, isOut: true, status };
        }
        return b;
    });

    inn.wickets = (inn.wickets || 0) + 1;

    const bowlerCredited = ['Bowled', 'Caught', 'LBW', 'Stumped', 'Hit Wicket'];
    if (bowlerCredited.includes(wicketType)) {
        inn.bowlers = inn.bowlers.map(b => b.id === inn.bowler ? { ...b, wickets: (b.wickets || 0) + 1 } : b);
    }

    // ── FIX: only add new batsman if one was actually selected ──
    if (nbv) {
        const [nid, nname] = nbv.split('||');
        inn.batsmen.push({ id: nid, name: nname, runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, isStriker: true, status: 'Not Out' });
        if (outId === inn.striker) inn.striker = nid;
        else inn.nonStriker = nid;
    } else {
        // Last wicket — clear striker/non-striker so UI doesn't show a ghost batsman
        if (outId === inn.striker) inn.striker = null;
        else inn.nonStriker = null;
    }

    inn.batsmen = inn.batsmen.map(b => ({ ...b, isStriker: b.id === inn.striker }));
    inn.balls = (inn.balls || 0) + 1;
    inn.bowlers = inn.bowlers.map(b => b.id === inn.bowler ? { ...b, balls: (b.balls || 0) + 1 } : b);
    inn.thisOver = [...(inn.thisOver || []), { runs: 0, isWicket: true }];
    innings[idx] = inn;

    const bowlerObj = inn.bowlers?.find(b => b.id === inn.bowler);
    const description = `${outName} ${wicketType}${fielder ? ' by ' + fielder : ''} - WICKET! b. ${bowlerObj?.name || 'Unknown'}`;

    const { error } = await db.from('matches').update({ innings }).eq('id', match.id);
    if (error) { showMessage('Error recording wicket: ' + error.message); return; }

    await db.from('balls').insert({
        match_id: match.id, type: 'wicket', runs: 0, is_extra: false,
        is_wicket: true, wicket_type: wicketType, batsman_out: outName,
        over_ball: inn.balls, description, innings_number: match.current_innings
    });

    lastBalls.push({ innings: JSON.parse(JSON.stringify(innings)) });
    currentScoringMatch = { ...match, innings };
    closeWicketModal();

    // ── FIX: auto-end innings when all out ──
    if (inn.wickets >= 10) {
        showMessage('All 10 wickets fallen! Innings complete.');
        // Mark innings as completed and show the end innings UI
        const completedInnings = [...innings];
        completedInnings[idx] = { ...inn, completed: true };
        await db.from('matches').update({ innings: completedInnings }).eq('id', match.id);
        currentScoringMatch = { ...match, innings: completedInnings };
        document.getElementById('startInningsBtn').classList.remove('hidden');
        document.getElementById('endInningsBtn').classList.add('hidden');
        document.getElementById('currentPlayers').classList.add('hidden');
        document.getElementById('scoringControls').classList.add('hidden');
        return;
    }

    refreshScoringUI();
}

async function recordBall(runs, isExtra, extraType) {
    const match = currentScoringMatch;
    if (!match) return;

    const idx = match.current_innings - 1;
    const innings = [...match.innings];
    const inn = { ...innings[idx] };

    const totalBalls = match.total_overs * 6;
    if (inn.balls >= totalBalls) { showMessage(`All ${match.total_overs} overs complete. Click "End Innings".`); return; }
    if (inn.wickets >= 10) { showMessage('All 10 wickets fallen. Click "End Innings".'); return; }

    const striker = inn.batsmen?.find(b => b.id === inn.striker);
    const bowler = inn.bowlers?.find(b => b.id === inn.bowler);
    if (!striker || !bowler) { showMessage('Please set batsmen and bowler first.'); return; }

    const overBall = (!isExtra || (extraType !== 'wide' && extraType !== 'noball'))
        ? inn.balls + 1
        : inn.balls;

    inn.runs = (inn.runs || 0) + runs;

    if (!isExtra) {
        inn.batsmen = inn.batsmen.map(b => {
            if (b.id === inn.striker) return { ...b, runs: (b.runs||0)+runs, balls: (b.balls||0)+1, fours: runs===4?(b.fours||0)+1:(b.fours||0), sixes: runs===6?(b.sixes||0)+1:(b.sixes||0) };
            return b;
        });
        inn.balls = (inn.balls || 0) + 1;
        inn.bowlers = inn.bowlers.map(b => b.id === inn.bowler ? { ...b, runs: (b.runs||0)+runs, balls: (b.balls||0)+1 } : b);
    } else {
        inn.bowlers = inn.bowlers.map(b => b.id === inn.bowler ? { ...b, runs: (b.runs||0)+runs, extras: (b.extras||0)+1 } : b);
        if (extraType !== 'wide' && extraType !== 'noball') inn.balls = (inn.balls || 0) + 1;
    }

    if (runs % 2 === 1) {
        const temp = inn.striker;
        inn.striker = inn.nonStriker;
        inn.nonStriker = temp;
    }

    inn.batsmen = inn.batsmen.map(b => ({ ...b, isStriker: b.id === inn.striker }));
    const overComplete = !isExtra && inn.balls % 6 === 0 && inn.balls > 0;

    let description = '';
    if (isExtra) description = `${extraType.toUpperCase()} + ${runs} runs`;
    else if (runs === 0) description = `Dot ball. ${striker.name} to ${bowler.name}`;
    else if (runs === 4) description = `FOUR! ${striker.name} hits ${bowler.name} for 4`;
    else if (runs === 6) description = `SIX! ${striker.name} hits ${bowler.name} for 6`;
    else description = `${runs} run(s). ${striker.name} off ${bowler.name}`;

    if (overComplete) {
        const temp = inn.striker;
        inn.striker = inn.nonStriker;
        inn.nonStriker = temp;
        inn.batsmen = inn.batsmen.map(b => ({ ...b, isStriker: b.id === inn.striker }));
        inn.thisOver = [];
        description += ' [End of Over]';
    } else {
        inn.thisOver = [...(inn.thisOver || []), { runs, isWicket: false, extraType: isExtra ? extraType : null }];
    }

    innings[idx] = inn;

    const { error } = await db.from('matches').update({ innings }).eq('id', match.id);
    if (error) { showMessage('Error recording ball: ' + error.message); return; }

    await db.from('balls').insert({
        match_id: match.id, type: isExtra ? 'extra' : 'normal',
        runs, is_extra: isExtra, extra_type: extraType,
        is_wicket: false, over_ball: overBall, description,
        innings_number: match.current_innings
    });

    lastBalls.push({ innings: JSON.parse(JSON.stringify(innings)) });
    currentScoringMatch = { ...match, innings };

    if (overComplete) showBowlerSelection();
    else refreshScoringUI();
}

function handleExtra(extraType) {
    let runs = 1;
    if (extraType === 'bye' || extraType === 'legbye') {
        const r = prompt(`Enter runs for ${extraType} (0-6):`, '1');
        if (r === null) return;
        runs = parseInt(r) || 0;
    }
    recordBall(runs, true, extraType);
}

async function endInnings() {
    if (!confirm('Are you sure you want to end this innings?')) return;
    const match = currentScoringMatch;
    const innings = [...match.innings];
    innings[match.current_innings - 1] = { ...innings[match.current_innings - 1], completed: true };

    const { error } = await db.from('matches').update({ innings }).eq('id', match.id);
    if (error) { showMessage('Error ending innings: ' + error.message); return; }
    currentScoringMatch = { ...match, innings };
    showMessage('Innings ended. Click "Start Innings" to begin the second innings.');
    document.getElementById('startInningsBtn').classList.remove('hidden');
    document.getElementById('endInningsBtn').classList.add('hidden');
    document.getElementById('currentPlayers').classList.add('hidden');
    document.getElementById('scoringControls').classList.add('hidden');
    const banner = document.getElementById('inningsCompleteBanner');
    if (banner) banner.remove();
}

async function endMatch() {
    if (!confirm('Are you sure you want to end this match?')) return;
    const match = currentScoringMatch;
    const innings = match.innings;

    let result = 'Match result pending';
    let man_of_the_match = null, best_batsman = null, best_bowler = null;

    if (innings?.length >= 2) {
        const i1 = innings[0], i2 = innings[1];
        if (i2.runs > i1.runs) result = `${i2.battingTeamName} won by ${10 - i2.wickets} wicket(s)`;
        else if (i1.runs > i2.runs) result = `${i1.battingTeamName} won by ${i1.runs - i2.runs} run(s)`;
        else result = 'Match Tied';

        const allBatsmen = {};
        [...(i1.batsmen||[]), ...(i2.batsmen||[])].forEach(b => {
            if (!allBatsmen[b.name]) allBatsmen[b.name] = { name: b.name, runs: 0, balls: 0 };
            allBatsmen[b.name].runs += b.runs; allBatsmen[b.name].balls += b.balls;
        });
        best_batsman = Object.values(allBatsmen).sort((a,b) => b.runs - a.runs)[0] || null;

        const allBowlers = {};
        [...(i1.bowlers||[]), ...(i2.bowlers||[])].forEach(b => {
            if (!allBowlers[b.name]) allBowlers[b.name] = { name: b.name, wickets: 0, runs: 0, balls: 0 };
            allBowlers[b.name].wickets += b.wickets; allBowlers[b.name].runs += b.runs; allBowlers[b.name].balls += b.balls;
        });
        best_bowler = Object.values(allBowlers).sort((a,b) => b.wickets - a.wickets || (a.runs/(a.balls||1)) - (b.runs/(b.balls||1)))[0] || null;
        man_of_the_match = best_batsman;
    }

    const { error } = await db.from('matches').update({
        status: 'completed', result, man_of_the_match, best_batsman, best_bowler,
        completed_at: new Date().toISOString()
    }).eq('id', match.id);

    if (error) { showMessage('Error ending match: ' + error.message); return; }
    currentScoringMatch = null;
    document.getElementById('scoringInterface').classList.add('hidden');
    document.getElementById('scoringMatchSelect').value = '';
    showMessage(`Match ended! Result: ${result}`);
    loadScoringInterface();
}

async function undoLastBall() {
    if (lastBalls.length === 0) { showMessage('Nothing to undo.'); return; }
    if (!confirm('Undo the last recorded ball?')) return;

    const last = lastBalls.pop();
    const match = currentScoringMatch;

    const { error } = await db.from('matches').update({ innings: last.innings }).eq('id', match.id);
    if (error) { showMessage('Error undoing: ' + error.message); return; }

    // Delete last ball record
    const { data } = await db.from('balls').select('id').eq('match_id', match.id).order('created_at', { ascending: false }).limit(1);
    if (data && data.length > 0) await db.from('balls').delete().eq('id', data[0].id);

    currentScoringMatch = { ...match, innings: last.innings };
    refreshScoringUI();
    showMessage('Last ball undone.');
}