
/* --- Formatting helpers --- */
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

/* --- Modal helper: ensure a modal exists so scoring code can call showModal/hideModal --- */
let modal = document.getElementById('customModal');
let modalTitle = document.getElementById('modalTitle');
let modalBody = document.getElementById('modalBody');
let modalConfirm = document.getElementById('modalConfirmButton');
let modalCancel = document.getElementById('modalCancelButton');
let onModalConfirm = null;

const createFallbackModal = () => {
    if (document.getElementById('customModal')) {
        modal = document.getElementById('customModal');
        modalTitle = document.getElementById('modalTitle');
        modalBody = document.getElementById('modalBody');
        modalConfirm = document.getElementById('modalConfirmButton');
        modalCancel = document.getElementById('modalCancelButton');
        return;
    }
    const m = document.createElement('div');
    m.id = 'customModal';
    m.style.position = 'fixed';
    m.style.left = '0';
    m.style.top = '0';
    m.style.width = '100%';
    m.style.height = '100%';
    m.style.display = 'none';
    m.style.alignItems = 'center';
    m.style.justifyContent = 'center';
    m.style.background = 'rgba(0,0,0,0.4)';
    m.innerHTML = `
        <div style="background:#fff;padding:16px;max-width:480px;width:90%;border-radius:8px;">
            <h3 id="modalTitle"></h3>
            <div id="modalBody" style="margin:8px 0;"></div>
            <div style="text-align:right;margin-top:12px;">
                <button id="modalCancelButton" style="margin-right:8px;">Cancel</button>
                <button id="modalConfirmButton">OK</button>
            </div>
        </div>
    `;
    document.body.appendChild(m);
    modal = document.getElementById('customModal');
    modalTitle = document.getElementById('modalTitle');
    modalBody = document.getElementById('modalBody');
    modalConfirm = document.getElementById('modalConfirmButton');
    modalCancel = document.getElementById('modalCancelButton');
};
createFallbackModal();

const showModal = (title, bodyHtml, onConfirmCallback) => {
    if (!modal) createFallbackModal();
    modalTitle.textContent = title || '';
    modalBody.innerHTML = bodyHtml || '';
    onModalConfirm = typeof onConfirmCallback === 'function' ? onConfirmCallback : null;
    modal.style.display = 'flex';
    const firstInput = modal.querySelector('input, select, textarea');
    if (firstInput) firstInput.focus();
};
const hideModal = () => {
    if (!modal) return;
    modal.style.display = 'none';
    onModalConfirm = null;
};
modalConfirm && modalConfirm.addEventListener('click', () => { if (onModalConfirm) onModalConfirm(); });
modalCancel && modalCancel.addEventListener('click', hideModal);

/* --- Live page elements (grab if present) --- */
const isLive = !!document.querySelector('.live-container');
const scoreDisplay = document.getElementById('scoreDisplay');
const runRatesDiv = document.getElementById('runRates');
const currentRunRateSpan = document.getElementById('currentRunRate');
const requiredRunRateSpan = document.getElementById('requiredRunRate');

const strikerNameTd = document.getElementById('strikerName');
const strikerStatusSpan = document.getElementById('strikerStatus');
const strikerRunsTd = document.getElementById('strikerRuns');
const strikerBallsTd = document.getElementById('strikerBalls');
const strikerFoursTd = document.getElementById('strikerFours');
const strikerSixesTd = document.getElementById('strikerSixes');
const strikerSRTd = document.getElementById('strikerSR');

const nonStrikerNameTd = document.getElementById('nonStrikerName');
const nonStrikerStatusSpan = document.getElementById('nonStrikerStatus');
const nonStrikerRunsTd = document.getElementById('nonStrikerRuns');
const nonStrikerBallsTd = document.getElementById('nonStrikerBalls');
const nonStrikerFoursTd = document.getElementById('nonStrikerFours');
const nonStrikerSixesTd = document.getElementById('nonStrikerSixes');
const nonStrikerSRTd = document.getElementById('nonStrikerSR');

const currentBowlerNameTd = document.getElementById('currentBowlerName');
const bowlerOversTd = document.getElementById('bowlerOvers');
const bowlerMaidensTd = document.getElementById('bowlerMaidens');
const bowlerRunsTd = document.getElementById('bowlerRuns');
const bowlerWicketsTd = document.getElementById('bowlerWickets');
const bowlerEconomyTd = document.getElementById('bowlerEconomy');
const overProgressSpan = document.getElementById('overProgress');

const commentaryDisplayDiv = document.getElementById('commentaryDisplay');
const undoButton = document.getElementById('undoButton');

/* --- Update display function --- */
const updateLiveDisplay = () => {
    if (!matchState) return;
    const inning = getCurrentInning();
    if (!inning) return;

    const striker = getStriker();
    const nonStriker = getNonStriker();
    const bowler = getCurrentBowler();

    if (scoreDisplay) {
        const scoreString = `${matchState.battingTeam || '-'} ${inning.score || 0}/${inning.wickets || 0} (${formatOvers((inning.oversBowled || 0) * 6 + (inning.ballsBowledThisOver || 0))})`;
        scoreDisplay.textContent = scoreString;
    }

    // Batting
    if (striker) {
        if (strikerNameTd) strikerNameTd.textContent = striker.name || '-';
        if (strikerStatusSpan) strikerStatusSpan.textContent = '*';
        if (strikerRunsTd) strikerRunsTd.textContent = striker.runs ?? 0;
        if (strikerBallsTd) strikerBallsTd.textContent = striker.balls ?? 0;
        if (strikerFoursTd) strikerFoursTd.textContent = striker.fours ?? 0;
        if (strikerSixesTd) strikerSixesTd.textContent = striker.sixes ?? 0;
        if (strikerSRTd) strikerSRTd.textContent = calculateStrikeRate(striker.runs ?? 0, striker.balls ?? 0);
    } else {
        if (strikerNameTd) strikerNameTd.textContent = '-';
        if (strikerStatusSpan) strikerStatusSpan.textContent = '';
        if (strikerRunsTd) strikerRunsTd.textContent = '-';
        if (strikerBallsTd) strikerBallsTd.textContent = '-';
        if (strikerFoursTd) strikerFoursTd.textContent = '-';
        if (strikerSixesTd) strikerSixesTd.textContent = '-';
        if (strikerSRTd) strikerSRTd.textContent = '-';
    }

    if (nonStriker) {
        if (nonStrikerNameTd) nonStrikerNameTd.textContent = nonStriker.name || '-';
        if (nonStrikerStatusSpan) nonStrikerStatusSpan.textContent = '';
        if (nonStrikerRunsTd) nonStrikerRunsTd.textContent = nonStriker.runs ?? 0;
        if (nonStrikerBallsTd) nonStrikerBallsTd.textContent = nonStriker.balls ?? 0;
        if (nonStrikerFoursTd) nonStrikerFoursTd.textContent = nonStriker.fours ?? 0;
        if (nonStrikerSixesTd) nonStrikerSixesTd.textContent = nonStriker.sixes ?? 0;
        if (nonStrikerSRTd) nonStrikerSRTd.textContent = calculateStrikeRate(nonStriker.runs ?? 0, nonStriker.balls ?? 0);
    } else {
        if (nonStrikerNameTd) nonStrikerNameTd.textContent = '-';
        if (nonStrikerStatusSpan) nonStrikerStatusSpan.textContent = '';
        if (nonStrikerRunsTd) nonStrikerRunsTd.textContent = '-';
        if (nonStrikerBallsTd) nonStrikerBallsTd.textContent = '-';
        if (nonStrikerFoursTd) nonStrikerFoursTd.textContent = '-';
        if (nonStrikerSixesTd) nonStrikerSixesTd.textContent = '-';
        if (nonStrikerSRTd) nonStrikerSRTd.textContent = '-';
    }

    // Bowling
    if (bowler) {
        if (currentBowlerNameTd) currentBowlerNameTd.textContent = bowler.name || '-';
        if (bowlerOversTd) bowlerOversTd.textContent = formatOvers(bowler.ballsBowled || 0);
        if (bowlerMaidensTd) bowlerMaidensTd.textContent = bowler.maidens ?? 0;
        if (bowlerRunsTd) bowlerRunsTd.textContent = bowler.runsConceded ?? 0;
        if (bowlerWicketsTd) bowlerWicketsTd.textContent = bowler.wickets ?? 0;
        if (bowlerEconomyTd) bowlerEconomyTd.textContent = calculateEconomy(bowler.runsConceded ?? 0, bowler.ballsBowled ?? 0);
    } else {
        if (currentBowlerNameTd) currentBowlerNameTd.textContent = '-';
        if (bowlerOversTd) bowlerOversTd.textContent = '-';
        if (bowlerMaidensTd) bowlerMaidensTd.textContent = '-';
        if (bowlerRunsTd) bowlerRunsTd.textContent = '-';
        if (bowlerWicketsTd) bowlerWicketsTd.textContent = '-';
        if (bowlerEconomyTd) bowlerEconomyTd.textContent = '-';
    }

    // Over progress
    if (overProgressSpan) overProgressSpan.textContent = (inning.currentOverEvents || []).join(' ');

    // Commentary
    if (commentaryDisplayDiv) {
        commentaryDisplayDiv.innerHTML = '';
        (inning.commentaryLog || []).slice().reverse().forEach(line => {
            const p = document.createElement('p');
            p.textContent = line;
            commentaryDisplayDiv.appendChild(p);
        });
    }

    // Undo button
    if (undoButton) undoButton.disabled = (typeof undoHistory === 'undefined') ? true : undoHistory.length === 0;
};

/* --- Player initialization (uses modal to collect names) --- */
const initializePlayers = () => {
    const inning = getCurrentInning();
    if (!inning) return;

    inning.batters = Array.isArray(inning.batters) ? inning.batters : [];
    inning.bowlers = Array.isArray(inning.bowlers) ? inning.bowlers : [];
    inning.currentOverEvents = Array.isArray(inning.currentOverEvents) ? inning.currentOverEvents : [];
    inning.commentaryLog = Array.isArray(inning.commentaryLog) ? inning.commentaryLog : [];

    // Opening batters
    if (matchState.currentStrikerIndex === -1) {
        const getBatter2 = (batter1Name) => {
            const title = `Enter Opening Batter 2 (Non-Striker)`;
            const body = `<label for="batterName">Batter Name:</label><input type="text" id="batterName" placeholder="Non-striker's Name">`;
            showModal(title, body, () => {
                const batter2Name = document.getElementById('batterName')?.value.trim();
                if (!batter2Name) { alert("Batter name cannot be empty."); return; }
                if (batter1Name.toLowerCase() === batter2Name.toLowerCase()) { alert("Names must be different."); return; }
                inning.batters = [
                    { name: batter1Name, runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, outMethod: '' },
                    { name: batter2Name, runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, outMethod: '' }
                ];
                matchState.currentStrikerIndex = 0;
                matchState.currentNonStrikerIndex = 1;
                addCommentary(`${batter1Name} and ${batter2Name} are opening for ${inning.teamName}.`);
                hideModal();
                initializePlayers();
            });
        };

        const title = `Enter Opening Batter 1 (Striker)`;
        const body = `<label for="batterName">Batter Name:</label><input type="text" id="batterName" placeholder="Striker's Name">`;
        showModal(title, body, () => {
            const batter1Name = document.getElementById('batterName')?.value.trim();
            if (!batter1Name) { alert("Batter name cannot be empty."); return; }
            hideModal();
            getBatter2(batter1Name);
        });
        return;
    }

    // Opening bowler
    if (matchState.currentBowlerIndex === -1) {
        const title = `Enter Opening Bowler`;
        const body = `<label for="bowlerName">Bowler Name:</label><input type="text" id="bowlerName" placeholder="Bowler's Name">`;
        showModal(title, body, () => {
            const bowlerName = document.getElementById('bowlerName')?.value.trim();
            if (!bowlerName) { alert("Bowler name cannot be empty."); return; }
            inning.bowlers.push({ name: bowlerName, overs: 0, ballsBowled: 0, maidens: 0, runsConceded: 0, wickets: 0 });
            matchState.currentBowlerIndex = inning.bowlers.length - 1;
            addCommentary(`${bowlerName} will open the bowling.`);
            hideModal();
            updateLiveDisplay();
            saveState();
        });
    }
};

/* --- Attach listeners only if live container present --- */
if (isLive) {
    // ensure modal confirm/cancel handlers are set (they were set during creation)
    updateLiveDisplay();
}
