(() => {
    'use strict';

    const BASE_EMOJIS = ['🌟', '🎯', '🎪', '🎨', '🎭', '🎵', '🚀', '🌈'];
    const EXTRA_EMOJIS = ['🎸', '🌺'];

    const DIFFICULTIES = {
        easy:   { cols: 3, rows: 4, pairs: 6 },
        medium: { cols: 4, rows: 4, pairs: 8 },
        hard:   { cols: 5, rows: 4, pairs: 10 }
    };

    // DOM refs
    const grid = document.getElementById('grid');
    const movesEl = document.getElementById('moves');
    const pairsEl = document.getElementById('pairs');
    const totalPairsEl = document.getElementById('total-pairs');
    const winOverlay = document.getElementById('win-overlay');
    const winMovesEl = document.getElementById('win-moves');
    const newGameBtn = document.getElementById('new-game-btn');
    const playAgainBtn = document.getElementById('play-again-btn');
    const diffBtns = document.querySelectorAll('.diff-btn');

    // Game state
    let cards = [];
    let flippedCards = [];
    let moves = 0;
    let pairsFound = 0;
    let totalPairs = 8;
    let locked = false; // prevents clicking during mismatch delay
    let currentDifficulty = 'medium';

    // ── Shuffle (Fisher-Yates) ───────────────────────────
    function shuffle(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    // ── Get emojis for current difficulty ─────────────────
    function getEmojis() {
        const { pairs } = DIFFICULTIES[currentDifficulty];
        if (pairs <= BASE_EMOJIS.length) {
            return BASE_EMOJIS.slice(0, pairs);
        }
        return [...BASE_EMOJIS, ...EXTRA_EMOJIS.slice(0, pairs - BASE_EMOJIS.length)];
    }

    // ── Build the board ──────────────────────────────────
    function initGame() {
        const config = DIFFICULTIES[currentDifficulty];
        const emojis = getEmojis();
        totalPairs = config.pairs;

        // Reset state
        moves = 0;
        pairsFound = 0;
        flippedCards = [];
        locked = false;
        movesEl.textContent = '0';
        pairsEl.textContent = '0';
        totalPairsEl.textContent = totalPairs;
        winOverlay.classList.remove('visible');

        // Set grid columns class
        grid.className = 'grid cols-' + config.cols;

        // Create paired deck and shuffle
        const deck = shuffle([...emojis, ...emojis]);

        // Clear grid
        grid.innerHTML = '';
        cards = [];

        deck.forEach((emoji, index) => {
            const card = document.createElement('div');
            card.className = 'card deal';
            card.dataset.emoji = emoji;
            card.dataset.index = index;
            // Stagger the deal animation
            card.style.animationDelay = `${index * 0.04}s`;

            // Build card DOM without innerHTML to avoid any injection risk
            const inner = document.createElement('div');
            inner.className = 'card-inner';
            const back = document.createElement('div');
            back.className = 'card-face card-back';
            back.textContent = '?';
            const front = document.createElement('div');
            front.className = 'card-face card-front';
            front.textContent = emoji;
            inner.appendChild(back);
            inner.appendChild(front);
            card.appendChild(inner);

            card.addEventListener('click', () => onCardClick(card));
            grid.appendChild(card);
            cards.push(card);
        });
    }

    // ── Card click handler ───────────────────────────────
    function onCardClick(card) {
        // Ignore clicks when locked, already flipped, or already matched
        if (locked) return;
        if (card.classList.contains('flipped')) return;
        if (card.classList.contains('matched')) return;

        // Flip the card
        card.classList.add('flipped');
        flippedCards.push(card);

        // When two cards are flipped, evaluate
        if (flippedCards.length === 2) {
            moves++;
            movesEl.textContent = moves;
            checkForMatch();
        }
    }

    // ── Match check ──────────────────────────────────────
    function checkForMatch() {
        const [a, b] = flippedCards;
        const isMatch = a.dataset.emoji === b.dataset.emoji;

        if (isMatch) {
            // Mark as matched
            a.classList.add('matched', 'match-anim');
            b.classList.add('matched', 'match-anim');
            flippedCards = [];
            pairsFound++;
            pairsEl.textContent = pairsFound;

            // Remove pulse animation class after it finishes
            setTimeout(() => {
                a.classList.remove('match-anim');
                b.classList.remove('match-anim');
            }, 500);

            // Check win
            if (pairsFound === totalPairs) {
                setTimeout(showWin, 600);
            }
        } else {
            // Mismatch — lock the board, then flip back
            locked = true;
            setTimeout(() => {
                a.classList.remove('flipped');
                b.classList.remove('flipped');
                flippedCards = [];
                locked = false;
            }, 1000);
        }
    }

    // ── Win screen ───────────────────────────────────────
    function showWin() {
        winMovesEl.textContent = moves;
        winOverlay.classList.add('visible');
    }

    // ── Difficulty selection ─────────────────────────────
    function setDifficulty(difficulty) {
        currentDifficulty = difficulty;
        diffBtns.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.difficulty === difficulty);
        });
        initGame();
    }

    // ── Event listeners ──────────────────────────────────
    newGameBtn.addEventListener('click', initGame);
    playAgainBtn.addEventListener('click', initGame);

    diffBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            setDifficulty(btn.dataset.difficulty);
        });
    });

    // ── Start ────────────────────────────────────────────
    initGame();
})();
