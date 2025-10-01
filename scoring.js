// --- State Accessor Helpers (tolerant of 1-based or 0-based currentInnings) ---
const getCurrentInning = () => {
    if (!matchState || !Array.isArray(matchState.innings)) return null;
    let idx = matchState.currentInnings;
    if (Number.isInteger(idx) && idx >= 1 && idx <= matchState.innings.length) idx = idx - 1;
    if (!Number.isInteger(idx) || idx < 0 || idx >= matchState.innings.length) return null;
    return matchState.innings[idx];
};
const getCurrentBowler = () => {
    const inning = getCurrentInning();
    if (!inning || !Array.isArray(inning.bowlers)) return null;
    return (Number.isInteger(matchState.currentBowlerIndex) && matchState.currentBowlerIndex > -1) ? inning.bowlers[matchState.currentBowlerIndex] : null;
};
const getStriker = () => {
    const inning = getCurrentInning();
    if (!inning || !Array.isArray(inning.batters)) return null;
    return (Number.isInteger(matchState.currentStrikerIndex) && matchState.currentStrikerIndex > -1) ? inning.batters[matchState.currentStrikerIndex] : null;
};
const getNonStriker = () => {
    const inning = getCurrentInning();
    if (!inning || !Array.isArray(inning.batters)) return null;
    return (Number.isInteger(matchState.currentNonStrikerIndex) && matchState.currentNonStrikerIndex > -1) ? inning.batters[matchState.currentNonStrikerIndex] : null;
};

// Add short commentary entry
const addCommentary = (text) => {
    if (!matchState || matchState.matchOver) return;
    const inning = getCurrentInning();
    if (!inning) return;
    inning.commentaryLog = inning.commentaryLog || [];
    inning.currentOverEvents = inning.currentOverEvents || [];

    const overs = inning.oversBowled || 0;
    let ballNum = inning.ballsBowledThisOver || 0;

    if (ballNum === 0 && inning.currentOverEvents.length > 0) ballNum = 6;
    else if (ballNum === 0) ballNum = 1;

    inning.commentaryLog.push(`${overs}.${ballNum}: ${text}`);
    if (inning.commentaryLog.length > 100) inning.commentaryLog.shift();
};

// Rotate strike on odd runs or end of over
const rotateStrike = (runs = -1) => {
    if (!matchState) return;
    if (runs === -1 || runs % 2 !== 0) {
        [matchState.currentStrikerIndex, matchState.currentNonStrikerIndex] = [matchState.currentNonStrikerIndex, matchState.currentStrikerIndex];
        if (runs !== -1) addCommentary('Strike rotated.');
    }
};

// Process a delivery; isLegalDelivery = true for legal ball, false for extras (wide/nb)
const processBall = (isLegalDelivery, runsScoredByBatter = 0, runsScoredAsExtras = 0, isWicket = false, wicketMethod = '', eventString = '') => {
    if (!matchState || matchState.matchOver) return;
    const inning = getCurrentInning();
    if (!inning) return;

    inning.batters = Array.isArray(inning.batters) ? inning.batters : [];
    inning.bowlers = Array.isArray(inning.bowlers) ? inning.bowlers : [];
    inning.currentOverEvents = inning.currentOverEvents || [];
    inning.commentaryLog = inning.commentaryLog || [];
    inning.fallOfWickets = inning.fallOfWickets || [];
    inning.overSummary = inning.overSummary || [];

    const bowler = getCurrentBowler();
    const striker = getStriker();
    if (!striker) return;

    if (eventString) inning.currentOverEvents.push(eventString);

    // update totals
    inning.score = (inning.score || 0) + (runsScoredByBatter + runsScoredAsExtras);
    runsThisOver = (typeof runsThisOver === 'number' ? runsThisOver : 0) + (runsScoredByBatter + runsScoredAsExtras);
    if (bowler) bowler.runsConceded = (bowler.runsConceded || 0) + (runsScoredByBatter + runsScoredAsExtras);

    if (isLegalDelivery) {
        if (bowler) bowler.ballsBowled = (bowler.ballsBowled || 0) + 1;
        inning.ballsBowledThisOver = (inning.ballsBowledThisOver || 0) + 1;
        striker.balls = (striker.balls || 0) + 1;
    }

    if (runsScoredByBatter > 0) {
        striker.runs = (striker.runs || 0) + runsScoredByBatter;
        if (runsScoredByBatter === 4) striker.fours = (striker.fours || 0) + 1;
        if (runsScoredByBatter === 6) striker.sixes = (striker.sixes || 0) + 1;
    }

    // Wicket handling: only credit bowler for appropriate methods
    if (isWicket) {
        inning.wickets = (inning.wickets || 0) + 1;
        wicketsThisOver = (typeof wicketsThisOver === 'number' ? wicketsThisOver : 0) + 1;
        const method = (wicketMethod || '').toLowerCase();
        const bowlerCredit = !(/run\s?out|runout|ro/.test(method)); // run-outs don't credit bowler
        if (bowler && bowlerCredit) {
            bowler.wickets = (bowler.wickets || 0) + 1;
        }

        striker.isOut = true;
        striker.outMethod = wicketMethod || 'Wicket';
        addCommentary(`WICKET! ${striker.name} ${wicketMethod} b ${bowler ? bowler.name : '—'} ${striker.runs || 0}(${striker.balls || 0})`);
        // If wicket was run out and it wasn't the striker, newBatter should be called with proper index elsewhere.
        newBatter(!bowlerCredit, matchState.currentStrikerIndex);
        if (matchState.matchOver || inning.wickets >= 10) return;
    }

    // End of over or match checks
    if (isLegalDelivery && (inning.ballsBowledThisOver || 0) >= 6) {
        endOfOver();
    } else {
        checkMatchEnd();
    }
};

// End the over, log summary, prompt new bowler
const endOfOver = () => {
    if (!matchState || matchState.matchOver) return;
    const inning = getCurrentInning();
    if (!inning) return;
    const bowler = getCurrentBowler();

    inning.oversBowled = (inning.oversBowled || 0) + 1;
    inning.ballsBowledThisOver = 0;

    inning.overSummary = inning.overSummary || [];
    inning.overSummary.push({ overNumber: inning.oversBowled, runsThisOver: runsThisOver || 0, wicketsThisOver: wicketsThisOver || 0, totalScore: inning.score || 0 });

    if (runsThisOver === 0) {
        if (bowler) bowler.maidens = (bowler.maidens || 0) + 1;
        addCommentary(`End of Over ${inning.oversBowled}: Maiden!`);
    } else {
        addCommentary(`End of Over ${inning.oversBowled}: ${runsThisOver} run(s). ${inning.teamName || ''} ${inning.score || 0}/${inning.wickets || 0}`);
    }

    // update bowler's overs (completed overs)
    if (bowler) bowler.overs = Math.floor((bowler.ballsBowled || 0) / 6);

    if ((inning.oversBowled || 0) >= (matchState.totalOvers || 0)) {
        endOfInnings();
        return;
    }

    rotateStrike(-1);
    newBowler();
};

// New batter comes in; records fall of wicket
const newBatter = (isRunOut = false, dismissedBatterIndex = -1) => {
    const inning = getCurrentInning();
    if (!inning) return;
    if (dismissedBatterIndex === -1) dismissedBatterIndex = matchState.currentStrikerIndex;

    inning.batters = Array.isArray(inning.batters) ? inning.batters : [];
    const dismissedBatter = inning.batters[dismissedBatterIndex];
    if (!dismissedBatter) return;

    inning.fallOfWickets = inning.fallOfWickets || [];
    inning.fallOfWickets.push({
        score: inning.score || 0,
        wickets: inning.wickets || 0,
        batterName: dismissedBatter.name,
        atOver: `${inning.oversBowled || 0}.${inning.ballsBowledThisOver || 0}`
    });

    if ((inning.wickets || 0) >= 10) {
        addCommentary('All out!');
        endOfInnings();
        return;
    }

    const otherBatter = getStriker() === dismissedBatter ? getNonStriker() : getStriker();
    const title = 'Enter New Batter';
    const body = `<label for="batterName">Batter Name:</label><input type="text" id="batterName" placeholder="Next batter's name">`;
    showModal(title, body, () => {
        const newBatterName = document.getElementById('batterName')?.value.trim();
        if (!newBatterName) { alert('Batter name cannot be empty.'); return; }
        if (otherBatter && otherBatter.name.toLowerCase() === newBatterName.toLowerCase()) {
            alert('Name cannot be the same as the batter already at the crease.'); return;
        }

        inning.batters.push({ name: newBatterName, runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, outMethod: '' });
        const newIndex = inning.batters.length - 1;
        if (dismissedBatterIndex === matchState.currentStrikerIndex) {
            matchState.currentStrikerIndex = newIndex;
        } else {
            matchState.currentNonStrikerIndex = newIndex;
        }

        addCommentary(`${newBatterName} comes to the crease.`);
        hideModal();
        updateLiveDisplay();
        saveState();
    });
};

// Prompt for next bowler
const newBowler = () => {
    const inning = getCurrentInning();
    if (!inning) return;
    inning.bowlers = Array.isArray(inning.bowlers) ? inning.bowlers : [];
    const previousBowler = getCurrentBowler();

    const title = 'Over Complete. Enter Next Bowler';
    const body = `<label for="bowlerName">Bowler Name:</label><input type="text" id="bowlerName" placeholder="Next bowler's name">`;
    showModal(title, body, () => {
        const bowlerName = document.getElementById('bowlerName')?.value.trim();
        if (!bowlerName) { alert('Bowler name cannot be empty.'); return; }
        if (previousBowler && previousBowler.name.toLowerCase() === bowlerName.toLowerCase()) {
            alert('Bowler cannot bowl consecutive overs.'); return;
        }

        let existingBowlerIndex = inning.bowlers.findIndex(b => (b.name || '').toLowerCase() === bowlerName.toLowerCase());
        if (existingBowlerIndex !== -1) {
            matchState.currentBowlerIndex = existingBowlerIndex;
        } else {
            inning.bowlers.push({ name: bowlerName, overs: 0, ballsBowled: 0, maidens: 0, runsConceded: 0, wickets: 0 });
            matchState.currentBowlerIndex = inning.bowlers.length - 1;
        }

        const currBowler = getCurrentBowler();
        addCommentary(`${currBowler ? currBowler.name : 'Bowler'} starts the new over.`);
        runsThisOver = 0;
        wicketsThisOver = 0;
        inning.currentOverEvents = [];

        hideModal();
        updateLiveDisplay();
        saveState();
    });
};
