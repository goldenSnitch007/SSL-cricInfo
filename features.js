// ==========================================================================
// FILE 3: features.js
// The main controller. Handles events, game flow, and state persistence.
// Revised/corrected version.
// ==========================================================================

// --- Global State Variables ---
let matchState = null;
let undoHistory = [];
// Temporary variables for current over, reset on new bowler
let runsThisOver = 0;
let wicketsThisOver = 0;

// --- Helpers (normalise innings numbering, safe accessors) ---
/**
 * Returns the current innings number in 1-based human form (1, 2, ...),
 * tolerant of matchState.currentInnings being either 0-based or 1-based.
 * Returns null if unavailable.
 */
const getCurrentInningsNumber = () => {
    if (!matchState || !Array.isArray(matchState.innings)) return null;
    const idx = matchState.currentInnings;
    if (!Number.isInteger(idx)) return null;
    // If it's in human 1-based form (1..N)
    if (idx >= 1 && idx <= matchState.innings.length) return idx;
    // If it's 0-based (0..N-1), convert to 1-based
    if (idx >= 0 && idx < matchState.innings.length) return idx + 1;
    return null;
};

/**
 * Set the current innings number using a human 1-based value (1,2,...).
 * Internally we keep the same value the user code expects (we will store it
 * as 1-based to preserve the original code style). If you want 0-based
 * internally, change this behaviour consistently everywhere.
 */
const setCurrentInningsNumber = (n) => {
    if (!matchState || !Array.isArray(matchState.innings)) return;
    if (!Number.isInteger(n) || n < 1 || n > matchState.innings.length) return;
    // Keep 1-based to match existing usage in other files (they set = 2 earlier)
    matchState.currentInnings = n;
};

// --- State Management ---
const saveState = () => {
    // Persist match state and undo history (which now contains snapshots)
    try {
        saveToStorage('activeMatch', matchState);
        saveToStorage('undoHistory', undoHistory);
    } catch (e) {
        // Fallback to localStorage directly if helper isn't available
        try {
            localStorage.setItem('activeMatch', JSON.stringify(matchState));
            localStorage.setItem('undoHistory', JSON.stringify(undoHistory));
        } catch (err) {
            console.warn('Failed to save state:', err);
        }
    }
};

/**
 * Push a deep snapshot to undoHistory. We store both the deep-cloned
 * matchState and ephemeral counters so undo fully restores the UI.
 */
const pushStateToHistory = () => {
    const MAX_HISTORY = 20;
    if (undoHistory.length >= MAX_HISTORY) undoHistory.shift();
    // snapshot contains matchState copy + runs/wickets this over
    const snapshot = {
        matchState: structuredClone(matchState),
        runsThisOver: runsThisOver,
        wicketsThisOver: wicketsThisOver
    };
    undoHistory.push(snapshot);
    // Immediately persist undoHistory for safety
    saveState();
};

// --- Game Flow Control ---
const endOfInnings = () => {
    if (!matchState || matchState.matchOver) return;
    const currInningsNum = getCurrentInningsNumber();
    const inning = getCurrentInning();
    if (!inning) return;

    const completedOvers = formatOvers((inning.oversBowled * 6) + inning.ballsBowledThisOver);
    addCommentary(`End of Innings ${currInningsNum}. ${inning.teamName} finish at ${inning.score}/${inning.wickets} after ${completedOvers} overs.`);

    // If this was the first innings, set up second innings
    if (currInningsNum === 1) {
        // Prepare for second innings
        setCurrentInningsNumber(2); // set to innings 2 (keeps 1-based)
        matchState.target = inning.score + 1;
        // swap batting/bowling team
        [matchState.battingTeam, matchState.bowlingTeam] = [matchState.bowlingTeam, matchState.battingTeam];
        // reset striker/bowler indices so initializePlayers prompts again
        matchState.currentStrikerIndex = -1;
        matchState.currentNonStrikerIndex = -1;
        matchState.currentBowlerIndex = -1;
        // reset ephemeral counters
        runsThisOver = 0;
        wicketsThisOver = 0;
        // initialize players for innings 2
        initializePlayers();
        addCommentary(`${matchState.battingTeam} require ${matchState.target} runs to win.`);
        // persist changes
        saveState();
    } else {
        // Second innings finished, force final result check
        checkMatchEnd(true);
    }
};

const checkMatchEnd = (forceCheck = false) => {
    if (!matchState || matchState.matchOver) return;
    const inning = getCurrentInning();
    if (!inning) return;

    const currInningsNum = getCurrentInningsNumber();
    // If it's first innings and not forcing a final check, return: we only check at end of second innings
    if (currInningsNum === 1 && !forceCheck) return;

    let ended = false, winner = null, resultDescription = '';
    const target = matchState.target || 0;
    const runsNeeded = target - inning.score;
    const ballsRemaining = (matchState.totalOvers * 6) - ((inning.oversBowled * 6) + inning.ballsBowledThisOver);
    const oversFinished = inning.oversBowled >= matchState.totalOvers;
    const allOut = inning.wickets >= 10;

    // If in second innings and they've reached (or passed) the target, declare batting team winner
    if (currInningsNum >= 2 && target > 0 && inning.score >= target) {
        winner = matchState.battingTeam;
        const wktsRemaining = 10 - inning.wickets;
        resultDescription = `${winner} won by ${wktsRemaining} wicket${wktsRemaining !== 1 ? 's' : ''}`;
        if (ballsRemaining > 0) resultDescription += ` (with ${ballsRemaining} ball${ballsRemaining !== 1 ? 's' : ''} remaining)`;
        ended = true;
    } else if (forceCheck || oversFinished || allOut) {
        // If it's an exact tie situation
        if (target > 0 && inning.score === target - 1) {
            // Scores are equal at end of match -> tie
            winner = 'Tie';
            resultDescription = 'Match Tied!';
        } else {
            // If target is set, bowling team (the team that batted first) wins by runs difference
            winner = matchState.bowlingTeam || 'Unknown';
            // runsNeeded might be <= 0 handled above; here compute margin defensively
            const margin = Math.max(0, (target > 0 ? runsNeeded - 1 : (matchState.innings && matchState.innings[0] ? matchState.innings[0].score - inning.score : 0)));
            resultDescription = `${winner} won by ${margin} run${margin !== 1 ? 's' : ''}`;
        }
        ended = true;
    }

    if (ended) {
        matchState.matchOver = true;
        matchState.winner = winner;
        matchState.resultDescription = resultDescription;
        addCommentary(`MATCH OVER: ${resultDescription}`);

        // --- Save to Match History (persist a deep copy) ---
        const matchHistory = loadFromStorage('matchHistory') || [];
        try {
            matchHistory.push(structuredClone(matchState));
            saveToStorage('matchHistory', matchHistory);
            saveToStorage('lastCompletedMatch', matchState);
        } catch (e) {
            // fallback
            try {
                localStorage.setItem('matchHistory', JSON.stringify(matchHistory));
                localStorage.setItem('lastCompletedMatch', JSON.stringify(matchState));
            } catch (err) {
                console.warn('Failed to persist match history', err);
            }
        }

        // Remove active session data
        try {
            localStorage.removeItem('activeMatch');
            localStorage.removeItem('undoHistory');
        } catch (e) { /* ignore */ }

        updateLiveDisplay();
        try { alert(`Match Over!\n${resultDescription}`); } catch (e) { /* ignore for headless usage */ }

        const controls = document.querySelector('.scoring-controls');
        if (controls) {
            controls.style.pointerEvents = 'none';
            controls.style.opacity = '0.5';
        }

        setTimeout(() => {
            // navigate to summary page if present
            window.location.href = 'summary.html';
        }, 1500);
    }
};

// --- Event Handlers (Connecting UI to Scoring Engine) ---
const handleRun = (runs) => {
    const striker = getStriker();
    if (!striker) return;
    addCommentary(`${runs} run(s) scored by ${striker.name}.`);
    processBall(true, runs, 0, false, '', String(runs));
    rotateStrike(runs);
    // After processing, persist
    saveState();
};

const handleExtra = (type) => {
    const bowler = getCurrentBowler();
    if (!bowler) return;

    if (type === 'Wd') {
        // Wide: illegal delivery, +1 extra (batter doesn't get runs by default)
        processBall(false, 0, 1, false, '', 'Wd');
        addCommentary(`Wide bowled by ${bowler.name}.`);
        // don't rotate strike for wides by default (unless bye runs recorded separately)
        saveState();
    } else if (type === 'Nb') {
        // No-ball: illegal delivery, +1 extra. Optionally prompt for bat runs if you want to capture them.
        // For simplicity here we give single no-ball extra; UI may allow adding bat runs as separate event.
        processBall(false, 0, 1, false, '', 'Nb'); // no-ball extra; bat runs (if any) should be processed separately
        // set a freeHit flag so next delivery handling can check it (scoring.js should honour matchState.freeHit)
        matchState.freeHit = true;
        addCommentary(`No Ball by ${bowler.name}. Free hit next ball!`);
        saveState();
    } else { // Byes or Leg Byes (B / LB)
        const title = `How many ${type === 'B' ? 'Byes' : 'Leg Byes'}?`;
        const body = `<label for="runs">Runs:</label><input type="number" id="runs" min="1" max="4" value="1">`;
        showModal(title, body, () => {
            const byeRuns = parseInt(document.getElementById('runs').value) || 1;
            processBall(true, 0, byeRuns, false, '', `${byeRuns}${type}`);
            addCommentary(`${byeRuns} ${type === 'B' ? 'Bye' : 'Leg Bye'}(s).`);
            rotateStrike(byeRuns);
            hideModal();
            updateLiveDisplay();
            saveState(); // Save state after modal interaction
        });
    }
};

const handleWicket = () => {
    const title = 'How was the batter out?';
    const body = `<label for="method">Dismissal Method:</label><input type="text" id="method" placeholder="e.g., Caught, Bowled, LBW">`;
    showModal(title, body, () => {
        const wicketMethod = document.getElementById('method').value.trim() || 'Wicket';
        // When using processBall, the scoring logic will decide whether to credit the bowler
        processBall(true, 0, 0, true, wicketMethod, 'W');
        hideModal();
        updateLiveDisplay();
        saveState();
    });
};

const handleRunOut = () => {
    const inning = getCurrentInning();
    const striker = getStriker();
    const nonStriker = getNonStriker();
    if (!inning || !striker || !nonStriker) {
        alert('Players not initialised.');
        return;
    }

    const title = 'Run Out Details';
    const body = `
        <label for="runs">Runs completed before dismissal:</label>
        <input type="number" id="runs" min="0" max="4" value="0">
        <label for="whoOut" style="margin-top: 10px;">Who got out?</label>
        <select id="whoOut">
            <option value="striker">Striker (${striker.name})</option>
            <option value="nonstriker">Non-Striker (${nonStriker.name})</option>
        </select>
    `;
    showModal(title, body, () => {
        const completedRuns = parseInt(document.getElementById('runs').value) || 0;
        const whoOut = document.getElementById('whoOut').value;
        const dismissedBatterIndex = whoOut === 'striker' ? matchState.currentStrikerIndex : matchState.currentNonStrikerIndex;
        const dismissedBatter = inning.batters[dismissedBatterIndex];

        // Defensive checks
        if (!dismissedBatter) {
            alert('Dismissed batter not found.');
            hideModal();
            return;
        }

        // Update scores & counts
        inning.score += completedRuns;
        runsThisOver += completedRuns;
        inning.wickets += 1;
        wicketsThisOver += 1;

        // It's a legal delivery
        inning.ballsBowledThisOver += 1;
        const cb = getCurrentBowler();
        if (cb) cb.ballsBowled += 1;
        const s = getStriker();
        if (s) s.balls += 1;

        dismissedBatter.isOut = true;
        dismissedBatter.outMethod = 'Run Out';

        addCommentary(`RUN OUT! ${dismissedBatter.name} is out.`);
        inning.currentOverEvents = inning.currentOverEvents || [];
        inning.currentOverEvents.push(`${completedRuns}RO`);

        newBatter(true, dismissedBatterIndex); // Let newBatter handle the replacement
        rotateStrike(completedRuns); // Rotate strike based on completed runs

        hideModal();
        updateLiveDisplay();
        saveState();
    });
};

/**
 * Undo handler: restores the last snapshot (including ephemeral counters).
 */
const handleUndo = () => {
    if (undoHistory.length > 0) {
        const snapshot = undoHistory.pop();
        if (snapshot && snapshot.matchState) {
            matchState = structuredClone(snapshot.matchState);
            runsThisOver = snapshot.runsThisOver || 0;
            wicketsThisOver = snapshot.wicketsThisOver || 0;
        }
        updateLiveDisplay();
        saveState();
    }
};

// --- Initializer and Event Listener Binding ---
document.addEventListener('DOMContentLoaded', () => {

    // --- Live Page ---
    if (document.querySelector('.live-container')) {
        // Load active match and history (helpers expected to parse/return objects)
        matchState = loadFromStorage ? loadFromStorage('activeMatch') : (() => {
            try { return JSON.parse(localStorage.getItem('activeMatch')); } catch (e) { return null; }
        })();

        const persistedUndo = loadFromStorage ? loadFromStorage('undoHistory') : (() => {
            try { return JSON.parse(localStorage.getItem('undoHistory')) || []; } catch (e) { return []; }
        })();
        // Ensure undoHistory has the expected snapshot shape (backwards compatibility)
        undoHistory = Array.isArray(persistedUndo) ? persistedUndo : [];

        if (!matchState) { window.location.href = 'setup.html'; return; }

        // Attach scoring controls click handler
        const scoringControls = document.querySelector('.scoring-controls');
        if (scoringControls) {
            scoringControls.addEventListener('click', (event) => {
                if (matchState.matchOver || !event.target.classList.contains('scoring-button')) return;

                pushStateToHistory();
                const { eventType, value } = event.target.dataset || {};

                // For simple events, process immediately. For complex ones, let the handler manage UI.
                if (eventType === 'run') { handleRun(parseInt(value, 10)); }
                else if (eventType === 'extra' && (value === 'Wd' || value === 'Nb')) { handleExtra(value); }
                else if (eventType === 'extra') { handleExtra(value); return; } // Modal handles its own updates
                else if (eventType === 'wicket') { handleWicket(); return; }
                else if (eventType === 'run_out') { handleRunOut(); return; }

                updateLiveDisplay();
                saveState();
            });
        }

        const undoBtn = document.getElementById('undoButton');
        if (undoBtn) undoBtn.addEventListener('click', handleUndo);

        const gotoBtn = document.getElementById('gotoScorecardButton');
        if (gotoBtn) gotoBtn.addEventListener('click', () => { window.location.href = 'scorecard.html'; });

        initializePlayers();
        updateLiveDisplay();
    }

    
});
