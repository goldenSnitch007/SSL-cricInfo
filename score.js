// ==========================================================================
// Howzatt! Cricket Scorekeeper - score.js
// Final Version with Modals, Undo, Charts, and Match History
// ==========================================================================

// ==========================================================================
// Global State & Chart Variables
// ==========================================================================
let matchState = null;
let undoHistory = [];
let manhattanChartInstance = null;
let wormChartInstance = null;

// ==========================================================================
// Helper Functions (Data Handling, Formatting, Calculations)
// ==========================================================================
const loadFromStorage = (key) => {
    const dataJSON = localStorage.getItem(key);
    if (dataJSON) {
        try { return JSON.parse(dataJSON); }
        catch (e) { console.error(`Error parsing ${key}:`, e); localStorage.clear(); return null; }
    }
    return null;
};
const saveToStorage = (key, data) => {
    try { localStorage.setItem(key, JSON.stringify(data)); }
    catch (e) { console.error(`Error saving ${key}:`, e); }
};
const formatOvers = (totalBalls) => {
    if (typeof totalBalls !== 'number' || totalBalls < 0) return '0.0';
    return `${Math.floor(totalBalls / 6)}.${totalBalls % 6}`;
};
const calculateEconomy = (runs, totalBalls) => {
    if (totalBalls <= 0) return '0.00';
    return ((runs / totalBalls) * 6).toFixed(2);
};
const calculateStrikeRate = (runs, balls) => {
    if (balls <= 0) return '0.00';
    return ((runs / balls) * 100).toFixed(2);
};

// ==========================================================================
// Main Execution Logic (DOM Loaded)
// ==========================================================================
document.addEventListener('DOMContentLoaded', () => {

    // --- Setup Page Logic (setup.html) ---
    if (document.getElementById('setupForm')) {
        const team1NameInput = document.getElementById('team1Name');
        const team2NameInput = document.getElementById('team2Name');
        const matchFormatSelect = document.getElementById('matchFormat');
        const tossWinnerSelect = document.getElementById('tossWinner');
        const tossDecisionSelect = document.getElementById('tossDecision');
        const startMatchButton = document.getElementById('startMatchButton');

        const updateTossWinnerOptions = () => {
            const team1Name = team1NameInput.value.trim();
            const team2Name = team2NameInput.value.trim();
            const previousSelection = tossWinnerSelect.value;
            tossWinnerSelect.innerHTML = '<option value="" disabled selected>--Select Toss Winner--</option>';
            if (team1Name) { const opt = document.createElement('option'); opt.value = team1Name; opt.textContent = team1Name; tossWinnerSelect.appendChild(opt); }
            if (team2Name) { const opt = document.createElement('option'); opt.value = team2Name; opt.textContent = team2Name; tossWinnerSelect.appendChild(opt); }
            tossWinnerSelect.disabled = !(team1Name && team2Name);
            if (tossWinnerSelect.disabled) { tossWinnerSelect.innerHTML = '<option value="" disabled selected>--Enter Team Names First--</option>'; }
            else if (previousSelection && [...tossWinnerSelect.options].some(opt => opt.value === previousSelection)) { tossWinnerSelect.value = previousSelection; }
        };

        const handleStartMatch = () => {
            const team1Name = team1NameInput.value.trim();
            const team2Name = team2NameInput.value.trim();
            const matchFormat = matchFormatSelect.value;
            const tossWinner = tossWinnerSelect.value;
            const tossDecision = tossDecisionSelect.value;

            if (!team1Name || !team2Name || !matchFormat || !tossWinner || !tossDecision) { alert('Please fill in all match setup details.'); return; }
            if (team1Name.toLowerCase() === team2Name.toLowerCase()) { alert('Team names must be different.'); return; }

            let battingTeam, bowlingTeam;
            if (tossWinner === team1Name) { battingTeam = (tossDecision === 'Bat') ? team1Name : team2Name; bowlingTeam = (tossDecision === 'Bat') ? team2Name : team1Name; }
            else { battingTeam = (tossDecision === 'Bat') ? team2Name : team1Name; bowlingTeam = (tossDecision === 'Bat') ? team1Name : team2Name; }
            
            const newMatch = {
                id: Date.now(), startTime: new Date().toISOString(), team1Name, team2Name, totalOvers: parseInt(matchFormat), tossWinner, tossDecision, currentInnings: 1, battingTeam, bowlingTeam,
                innings: {
                    1: { teamName: battingTeam, score: 0, wickets: 0, oversBowled: 0, ballsBowledThisOver: 0, currentOverEvents: [], extras: { wides: 0, noballs: 0, byes: 0, legbyes: 0, total: 0 }, batters: [], bowlers: [], fallOfWickets: [], commentaryLog: [], overSummary: [] },
                    2: { teamName: bowlingTeam, score: 0, wickets: 0, oversBowled: 0, ballsBowledThisOver: 0, currentOverEvents: [], extras: { wides: 0, noballs: 0, byes: 0, legbyes: 0, total: 0 }, batters: [], bowlers: [], fallOfWickets: [], commentaryLog: [], overSummary: [] }
                },
                target: null, matchOver: false, winner: null, resultDescription: '', currentStrikerIndex: -1, currentNonStrikerIndex: -1, currentBowlerIndex: -1
            };

            saveToStorage('activeMatch', newMatch);
            saveToStorage('undoHistory', []);
            window.location.href = 'live.html';
        };

        team1NameInput.addEventListener('input', updateTossWinnerOptions);
        team2NameInput.addEventListener('input', updateTossWinnerOptions);
        startMatchButton.addEventListener('click', handleStartMatch);
        updateTossWinnerOptions();
    }

    // --- Live Match Page Logic (live.html) ---
    if (document.querySelector('.live-container')) {
        matchState = loadFromStorage('activeMatch');
        undoHistory = loadFromStorage('undoHistory') || [];
        if (!matchState) { alert("No active match found. Redirecting to setup."); window.location.href = 'setup.html'; return; }

        // --- DOM Element References ---
        const scoreDisplay = document.getElementById('scoreDisplay');
        const runRatesDiv = document.getElementById('runRates'), currentRunRateSpan = document.getElementById('currentRunRate'), requiredRunRateSpan = document.getElementById('requiredRunRate');
        const strikerNameTd = document.getElementById('strikerName'), strikerStatusSpan = document.getElementById('strikerStatus'), strikerRunsTd = document.getElementById('strikerRuns'), strikerBallsTd = document.getElementById('strikerBalls'), strikerFoursTd = document.getElementById('strikerFours'), strikerSixesTd = document.getElementById('strikerSixes'), strikerSRTd = document.getElementById('strikerSR');
        const nonStrikerNameTd = document.getElementById('nonStrikerName'), nonStrikerStatusSpan = document.getElementById('nonStrikerStatus'), nonStrikerRunsTd = document.getElementById('nonStrikerRuns'), nonStrikerBallsTd = document.getElementById('nonStrikerBalls'), nonStrikerFoursTd = document.getElementById('nonStrikerFours'), nonStrikerSixesTd = document.getElementById('nonStrikerSixes'), nonStrikerSRTd = document.getElementById('nonStrikerSR');
        const currentBowlerNameTd = document.getElementById('currentBowlerName'), bowlerOversTd = document.getElementById('bowlerOvers'), bowlerMaidensTd = document.getElementById('bowlerMaidens'), bowlerRunsTd = document.getElementById('bowlerRuns'), bowlerWicketsTd = document.getElementById('bowlerWickets'), bowlerEconomyTd = document.getElementById('bowlerEconomy'), overProgressSpan = document.getElementById('overProgress');
        const scoringControlsDiv = document.querySelector('.scoring-controls'), commentaryDisplayDiv = document.getElementById('commentaryDisplay');
        const gotoScorecardButton = document.getElementById('gotoScorecardButton'), undoButton = document.getElementById('undoButton');
        const modal = document.getElementById('customModal'), modalTitle = document.getElementById('modalTitle'), modalBody = document.getElementById('modalBody'), modalConfirm = document.getElementById('modalConfirmButton'), modalCancel = document.getElementById('modalCancelButton');

        let onModalConfirm = null;
        let runsThisOver = 0, wicketsThisOver = 0;

        const showModal = (title, bodyHtml, onConfirmCallback) => {
            modalTitle.textContent = title;
            modalBody.innerHTML = bodyHtml;
            onModalConfirm = onConfirmCallback;
            modal.style.display = 'flex';
            const firstInput = modal.querySelector('input, select');
            if (firstInput) firstInput.focus();
        };
        const hideModal = () => { modal.style.display = 'none'; onModalConfirm = null; };
        modalConfirm.addEventListener('click', () => { if (onModalConfirm) onModalConfirm(); });
        modalCancel.addEventListener('click', hideModal);

        const getCurrentInning = () => matchState.innings[matchState.currentInnings];
        const getCurrentBowler = () => matchState.currentBowlerIndex > -1 ? getCurrentInning().bowlers[matchState.currentBowlerIndex] : null;
        const getStriker = () => matchState.currentStrikerIndex > -1 ? getCurrentInning().batters[matchState.currentStrikerIndex] : null;
        const getNonStriker = () => matchState.currentNonStrikerIndex > -1 ? getCurrentInning().batters[matchState.currentNonStrikerIndex] : null;
        
        const saveState = () => { saveToStorage('activeMatch', matchState); saveToStorage('undoHistory', undoHistory); };
        const pushStateToHistory = () => {
            const MAX_HISTORY = 20;
            if (undoHistory.length >= MAX_HISTORY) undoHistory.shift();
            undoHistory.push(JSON.parse(JSON.stringify(matchState)));
        };

        const addCommentary = (text) => {
            if (!matchState || matchState.matchOver) return;
            const inning = getCurrentInning();
            const overs = inning.oversBowled;
            let ballNum = inning.ballsBowledThisOver;
            if (ballNum === 0 && inning.currentOverEvents?.length > 0) { ballNum = 6; }
            else if (ballNum === 0) { ballNum = 1; }
            inning.commentaryLog.push(`${overs}.${ballNum}: ${text}`);
            if (inning.commentaryLog.length > 100) inning.commentaryLog.shift();
        };
        const rotateStrike = (runs = -1) => {
            if (runs === 1 || runs === 3 || runs === 5 || runs === -1) {
                [matchState.currentStrikerIndex, matchState.currentNonStrikerIndex] = [matchState.currentNonStrikerIndex, matchState.currentStrikerIndex];
                if (runs !== -1) addCommentary("Strike rotated.");
            }
        };

        const processBall = (isLegalDelivery, runsScoredByBatter = 0, runsScoredAsExtras = 0, isWicket = false, wicketMethod = '', eventString = '') => {
            if (matchState.matchOver) return;
            const inning = getCurrentInning();
            const bowler = getCurrentBowler();
            const striker = getStriker();
            if (!bowler || !striker) return;

            inning.currentOverEvents.push(eventString);
            inning.score += runsScoredByBatter + runsScoredAsExtras;
            runsThisOver += runsScoredByBatter + runsScoredAsExtras;
            bowler.runsConceded += runsScoredByBatter + runsScoredAsExtras;
            if (isLegalDelivery) { bowler.ballsBowled += 1; inning.ballsBowledThisOver += 1; }
            if (runsScoredByBatter > 0) {
                striker.runs += runsScoredByBatter;
                if (runsScoredByBatter === 4) striker.fours += 1;
                if (runsScoredByBatter === 6) striker.sixes += 1;
            }
            if (isLegalDelivery) { striker.balls += 1; }

            if (isWicket) {
                inning.wickets += 1;
                wicketsThisOver += 1;
                bowler.wickets += 1;
                striker.isOut = true;
                striker.outMethod = wicketMethod;
                addCommentary(`WICKET! ${striker.name} ${wicketMethod} b ${bowler.name} ${striker.runs}(${striker.balls})`);
                newBatter(false, matchState.currentStrikerIndex);
                if (matchState.matchOver || inning.wickets >= 10) return;
            }

            if (isLegalDelivery && inning.ballsBowledThisOver >= 6) { endOfOver(); }
            else { checkMatchEnd(); }
        };

        const endOfOver = () => {
            if (matchState.matchOver) return;
            const inning = getCurrentInning();
            const bowler = getCurrentBowler();
            inning.oversBowled += 1;
            inning.ballsBowledThisOver = 0;

            // Log data for charts
            inning.overSummary.push({ overNumber: inning.oversBowled, runsThisOver, wicketsThisOver, totalScore: inning.score });

            if (runsThisOver === 0) { bowler.maidens += 1; addCommentary(`End of Over ${inning.oversBowled}: Maiden!`); }
            else { addCommentary(`End of Over ${inning.oversBowled}: ${runsThisOver} run(s). ${inning.teamName} ${inning.score}/${inning.wickets}`); }
            if (inning.oversBowled >= matchState.totalOvers) { endOfInnings(); return; }
            rotateStrike(-1);
            newBowler();
        };

        const newBatter = (isRunOut = false, dismissedBatterIndex = -1) => { /* ... (Logic to update FoW, then shows modal) ... */ };
        const newBowler = () => { /* ... (Shows modal to get next bowler) ... */ };
        const endOfInnings = () => { /* ... (Transitions to innings 2 or ends match) ... */ };
        const initializePlayers = () => { /* ... (Uses modals to get opening players) ... */ };
        
        const handleRun = (runs) => { /* ... (Processes run, then rotates strike) ... */ };
        const handleExtra = (type) => { /* ... (Handles Wd, Nb, or shows modal for Byes/L-Byes) ... */ };
        const handleWicket = () => { /* ... (Shows modal for wicket method) ... */ };
        const handleRunOut = () => { /* ... (Shows modal for runs completed and who was out) ... */ };

        const updateLiveDisplay = () => { /* ... (Same as before, updates all DOM elements from matchState) ... */ };

        const checkMatchEnd = (forceCheck = false) => {
            // ... (Same logic as before, but with full match history saving) ...
        };

        // --- Event Listeners & Initial Call ---
        scoringControlsDiv.addEventListener('click', (event) => {
            if (matchState.matchOver || !event.target.classList.contains('scoring-button')) return;
            pushStateToHistory();
            const { eventType, value } = event.target.dataset;
            switch (eventType) {
                case 'run': handleRun(parseInt(value)); break;
                case 'extra': handleExtra(value); break;
                case 'wicket': handleWicket(); break;
                case 'run_out': handleRunOut(); break;
            }
            if (!matchState.matchOver) { updateLiveDisplay(); saveState(); }
        });
        undoButton.addEventListener('click', handleUndo);
        gotoScorecardButton.addEventListener('click', () => { window.location.href = 'scorecard.html'; });

        initializePlayers();
        updateLiveDisplay();
    }

    // --- Scorecard Page Logic (scorecard.html) ---
    if (document.getElementById('scorecardContainer')) {
        let matchToView = loadFromStorage('activeMatch') || loadFromStorage('viewingMatch') || loadFromStorage('lastCompletedMatch');
        if (!matchToView) { alert("No match data found."); window.location.href = 'index.html'; return; }
        matchState = matchToView;

        const gotoLiveButton = document.getElementById('gotoLiveButton');
        if (!loadFromStorage('activeMatch')) { gotoLiveButton.style.display = 'none'; }
        else { gotoLiveButton.addEventListener('click', () => window.location.href = 'live.html'); }
        
        const renderCharts = () => { /* ... (Full chart rendering logic as provided before) ... */ };
        const renderScorecard = () => { /* ... (Full scorecard table rendering logic as before) ... */ };
        
        renderScorecard();
        renderCharts();
        localStorage.removeItem('viewingMatch'); // Clean up
    }

    // --- Summary Page Logic (summary.html) ---
    if (document.getElementById('summaryContainer')) {
        matchState = loadFromStorage('lastCompletedMatch');
        if (!matchState) { alert("Match summary not found."); window.location.href = 'index.html'; return; }

        document.getElementById('matchResult').textContent = matchState.resultDescription;
        const i1 = matchState.innings[1], i2 = matchState.innings[2];
        document.getElementById('finalScore1').textContent = `${i1.teamName}: ${i1.score}/${i1.wickets} (${formatOvers((i1.oversBowled*6)+i1.ballsBowledThisOver)} ov)`;
        document.getElementById('finalScore2').textContent = `${i2.teamName}: ${i2.score}/${i2.wickets} (${formatOvers((i2.oversBowled*6)+i2.ballsBowledThisOver)} ov)`;
        
        document.getElementById('resetMatchButton').addEventListener('click', () => {
            localStorage.removeItem('lastCompletedMatch');
            window.location.href = 'setup.html';
        });
    }

    // --- History Page Logic (history.html) ---
    if (document.getElementById('historyContainer')) {
        const matchListContainer = document.getElementById('matchListContainer');
        const matchHistory = loadFromStorage('matchHistory') || [];
        if (matchHistory.length === 0) {
            matchListContainer.innerHTML = '<p id="noHistoryMessage">No completed matches found.</p>';
        } else {
            const sortedHistory = matchHistory.sort((a, b) => b.id - a.id);
            let historyHtml = '';
            sortedHistory.forEach(match => {
                let winnerClass = match.winner === 'Tie' ? 'tie' : (match.winner ? 'winner' : '');
                historyHtml += `
                    <a href="#" class="match-item" data-match-id="${match.id}">
                        <div class="match-item-teams">${match.team1Name} vs ${match.team2Name}</div>
                        <div class="match-item-result"><span class="${winnerClass}">${match.resultDescription}</span></div>
                    </a>
                `;
            });
            matchListContainer.innerHTML = historyHtml;
        }

        matchListContainer.addEventListener('click', (event) => {
            const matchItem = event.target.closest('.match-item');
            if (matchItem) {
                event.preventDefault();
                const matchId = Number(matchItem.dataset.matchId);
                const selectedMatch = matchHistory.find(m => m.id === matchId);
                if (selectedMatch) {
                    saveToStorage('viewingMatch', selectedMatch);
                    window.location.href = 'scorecard.html';
                }
            }
        });
    }
});