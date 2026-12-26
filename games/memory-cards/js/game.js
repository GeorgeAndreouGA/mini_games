import Phaser from 'phaser';

(() => {
    'use strict';

    const BASE_EMOJIS = ['🌟', '🎯', '🎪', '🎨', '🎭', '🎵', '🚀', '🌈'];
    const EXTRA_EMOJIS = ['🎸', '🌺'];

    const DIFFICULTIES = {
        easy: { cols: 3, rows: 4, pairs: 6 },
        medium: { cols: 4, rows: 4, pairs: 8 },
        hard: { cols: 5, rows: 4, pairs: 10 }
    };

    const stageEl = document.getElementById('game-stage');
    const movesEl = document.getElementById('moves');
    const pairsEl = document.getElementById('pairs');
    const totalPairsEl = document.getElementById('total-pairs');
    const winOverlay = document.getElementById('win-overlay');
    const winMovesEl = document.getElementById('win-moves');
    const newGameBtn = document.getElementById('new-game-btn');
    const playAgainBtn = document.getElementById('play-again-btn');
    const diffBtns = document.querySelectorAll('.diff-btn');

    function reduceMotion() {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches || !!window._memoryNoMotion;
    }

    function shuffle(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    function getEmojis(pairs) {
        if (pairs <= BASE_EMOJIS.length) return BASE_EMOJIS.slice(0, pairs);
        return [...BASE_EMOJIS, ...EXTRA_EMOJIS.slice(0, pairs - BASE_EMOJIS.length)];
    }

    function setActiveDifficulty(diff) {
        diffBtns.forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.difficulty === diff);
        });
    }

    let activeScene = null;

    // The canvas is drawn at the screen's own resolution so big cards stay sharp.
    const DPR = Math.min(window.devicePixelRatio || 1, 2);

    class MemoryScene extends Phaser.Scene {
        constructor() {
            super('MemoryScene');
            this.currentDifficulty = 'medium';
            this.cards = [];
            this.flippedCards = [];
            this.moves = 0;
            this.pairsFound = 0;
            this.totalPairs = DIFFICULTIES.medium.pairs;
            this.locked = false;
            this.board = null;
            this.nextTapTime = 0;
        }

        create() {
            activeScene = this;
            this.board = this.add.container(0, 0);
            this.input.topOnly = true;
            this.input.on('pointerdown', this.onBoardPointerDown, this);
            this.newGame();
        }

        onBoardPointerDown(pointer) {
            const now = this.time.now;
            if (now < this.nextTapTime) return;
            this.nextTapTime = now + 70;

            const card = this.cardFromPointer(pointer);
            if (!card) return;
            this.handleCard(card);
        }

        cardFromPointer(pointer) {
            const px = pointer.x;
            const py = pointer.y;

            for (let i = 0; i < this.cards.length; i += 1) {
                const card = this.cards[i];
                const halfW = card.w * 0.5;
                const halfH = card.h * 0.5;
                if (px >= card.x - halfW && px <= card.x + halfW && py >= card.y - halfH && py <= card.y + halfH) {
                    return card;
                }
            }

            return null;
        }

        setDifficulty(diff) {
            if (!DIFFICULTIES[diff]) return;
            this.currentDifficulty = diff;
            setActiveDifficulty(diff);
            this.newGame();
        }

        computeLayout() {
            const cfg = DIFFICULTIES[this.currentDifficulty];
            const width = this.scale.width;
            const height = this.scale.height;
            // A tall screen takes more rows than columns, a wide one the other way round.
            const tall = height >= width;
            const short = Math.min(cfg.cols, cfg.rows);
            const long = Math.max(cfg.cols, cfg.rows);
            const cols = tall ? short : long;
            const rows = tall ? long : short;
            const gap = Math.round(Math.max(8 * DPR, Math.min(width, height) * 0.022));
            const edge = 4 * DPR;
            let cardW = Math.floor((width - edge * 2 - gap * (cols - 1)) / cols);
            let cardH = Math.floor((height - edge * 2 - gap * (rows - 1)) / rows);
            // Cards use the whole space, without turning into thin strips.
            cardW = Math.min(cardW, Math.floor(cardH * 1.1));
            cardH = Math.min(cardH, Math.floor(cardW * 1.45));
            const boardW = cardW * cols + gap * (cols - 1);
            const boardH = cardH * rows + gap * (rows - 1);
            const startX = Math.round((width - boardW) / 2 + cardW / 2);
            const startY = Math.round((height - boardH) / 2 + cardH / 2);

            return (index) => ({
                x: startX + (index % cols) * (cardW + gap),
                y: startY + Math.floor(index / cols) * (cardH + gap),
                w: cardW,
                h: cardH
            });
        }

        // Re-fit the current deal to a new canvas size without losing progress.
        relayout() {
            if (!this.board) return;
            const slot = this.computeLayout();
            this.cards.forEach((card, index) => {
                this.tweens.killTweensOf(card.container);
                card.container.destroy();
                Object.assign(card, slot(index));
                this.buildCardVisuals(card, -1);
            });
        }

        newGame() {
            const cfg = DIFFICULTIES[this.currentDifficulty];

            this.moves = 0;
            this.pairsFound = 0;
            this.totalPairs = cfg.pairs;
            this.locked = false;
            this.flippedCards = [];

            // Drop any pending flip-back / win callbacks and running tweens
            // from the previous deal so they can't touch the new board.
            this.time.removeAllEvents();
            this.tweens.killAll();

            movesEl.textContent = '0';
            pairsEl.textContent = '0';
            totalPairsEl.textContent = String(this.totalPairs);
            winOverlay.classList.remove('visible');

            this.board.removeAll(true);
            this.cards.length = 0;

            const slot = this.computeLayout();
            const deck = shuffle([...getEmojis(cfg.pairs), ...getEmojis(cfg.pairs)]);

            deck.forEach((emoji, index) => {
                const card = { emoji, matched: false, flipped: false, ...slot(index) };
                this.buildCardVisuals(card, index);
                this.cards.push(card);
            });
        }

        // Builds (or rebuilds) a card's display objects from its state.
        // dealIndex >= 0 plays the deal-in animation; -1 shows it at once.
        buildCardVisuals(card, dealIndex) {
            const { x, y, w, h, emoji } = card;
            const showFront = card.flipped || card.matched;
            const container = this.add.container(x, y);

            const back = this.add.rectangle(0, 0, w, h, 0xffffff);
            back.setStrokeStyle(3 * DPR, 0x111111, 1);

            const backText = this.add.text(0, 0, '?', {
                fontFamily: 'Inter, sans-serif',
                fontSize: Math.floor(Math.min(w, h) * 0.42) + 'px',
                fontStyle: '800',
                color: '#555555'
            }).setOrigin(0.5, 0.5);

            const front = this.add.rectangle(0, 0, w, h, card.matched ? 0xe8ffe8 : 0xf3e8ff);
            front.setStrokeStyle(3 * DPR, 0x111111, 1);
            front.visible = showFront;
            back.visible = !showFront;
            backText.visible = !showFront;

            const frontText = this.add.text(0, 0, emoji, {
                fontFamily: 'Inter, sans-serif',
                fontSize: Math.floor(Math.min(w, h) * 0.45) + 'px'
            }).setOrigin(0.5, 0.5);
            frontText.visible = showFront;
            if (card.matched) frontText.setAlpha(0.7);

            container.add([back, backText, front, frontText]);
            container.setSize(w, h);

            Object.assign(card, { container, back, backText, front, frontText });

            if (dealIndex < 0 || reduceMotion()) {
                container.alpha = 1;
            } else {
                container.alpha = 0;
                container.y += 18 * DPR;
                this.tweens.add({
                    targets: container,
                    alpha: 1,
                    y,
                    duration: 220,
                    ease: 'Cubic.out',
                    delay: dealIndex * 35
                });
            }

            this.board.add(container);
            return card;
        }

        handleCard(card) {
            if (this.locked || card.flipped || card.matched) return;

            if (window.memorySound) window.memorySound.play('click');

            this.flipCard(card, true);
            this.flippedCards.push(card);

            if (this.flippedCards.length === 2) {
                this.moves += 1;
                movesEl.textContent = String(this.moves);
                this.checkForMatch();
            }
        }

        flipCard(card, showFront) {
            const dur = reduceMotion() ? 0 : 140;

            if (dur === 0) {
                card.back.visible = !showFront;
                card.backText.visible = !showFront;
                card.front.visible = showFront;
                card.frontText.visible = showFront;
                card.flipped = showFront;
                return;
            }

            this.tweens.add({
                targets: card.container,
                scaleX: 0,
                duration: dur,
                ease: 'Sine.in',
                onComplete: () => {
                    card.back.visible = !showFront;
                    card.backText.visible = !showFront;
                    card.front.visible = showFront;
                    card.frontText.visible = showFront;

                    this.tweens.add({
                        targets: card.container,
                        scaleX: 1,
                        duration: dur,
                        ease: 'Sine.out'
                    });
                }
            });

            card.flipped = showFront;
        }

        checkForMatch() {
            const [a, b] = this.flippedCards;

            if (a.emoji === b.emoji) {
                a.matched = true;
                b.matched = true;
                this.flippedCards = [];

                this.pairsFound += 1;
                pairsEl.textContent = String(this.pairsFound);

                if (window.memorySound) window.memorySound.play('match');

                if (!reduceMotion()) {
                    this.tweens.add({
                        targets: [a.container, b.container],
                        scale: 1.08,
                        yoyo: true,
                        duration: 180,
                        ease: 'Sine.inOut'
                    });
                }

                a.front.fillColor = 0xe8ffe8;
                b.front.fillColor = 0xe8ffe8;
                a.frontText.setAlpha(0.7);
                b.frontText.setAlpha(0.7);

                if (this.pairsFound === this.totalPairs) {
                    this.time.delayedCall(reduceMotion() ? 0 : 260, () => {
                        winMovesEl.textContent = String(this.moves);
                        winOverlay.classList.add('visible');
                        if (window.HubScores) {
                            const d = this.currentDifficulty;
                            window.HubScores.report('memory-cards', this.moves, {
                                lower: true, unit: 'moves', variant: d,
                                label: d.charAt(0).toUpperCase() + d.slice(1),
                                order: { hard: 1, medium: 2, easy: 3 }[d]
                            });
                        }
                    });
                }
            } else {
                this.locked = true;
                this.time.delayedCall(reduceMotion() ? 0 : 700, () => {
                    this.flipCard(a, false);
                    this.flipCard(b, false);
                    this.flippedCards = [];
                    this.locked = false;
                });
            }
        }
    }

    function getStageSize() {
        const rect = stageEl.getBoundingClientRect();
        const side = (value) => Math.round(Math.max(200, Math.min(value || 560, 1600)) * DPR);
        return { width: side(rect.width), height: side(rect.height) };
    }

    const initialSize = getStageSize();
    const game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: 'game-stage',
        width: initialSize.width,
        height: initialSize.height,
        transparent: true,
        antialias: true,
        input: {
            activePointers: 3,
            touch: { capture: true }
        },
        scene: [MemoryScene]
    });

    function resizeGame() {
        if (!game.isBooted) return;
        const { width, height } = getStageSize();
        if (game.scale.width === width && game.scale.height === height) return;
        game.scale.resize(width, height);
        if (activeScene) activeScene.relayout();
    }

    window.addEventListener('resize', resizeGame);
    window.addEventListener('orientationchange', () => {
        window.setTimeout(resizeGame, 80);
    });
    // The space for the cards also changes when the rows around it wrap.
    if (typeof ResizeObserver === 'function') new ResizeObserver(resizeGame).observe(stageEl);
    // Phaser boots asynchronously; resizing before then throws.
    game.events.once('ready', resizeGame);

    newGameBtn.addEventListener('click', () => {
        if (activeScene) activeScene.newGame();
    });

    playAgainBtn.addEventListener('click', () => {
        if (activeScene) activeScene.newGame();
    });

    diffBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            if (activeScene) activeScene.setDifficulty(btn.dataset.difficulty);
        });
    });

    setActiveDifficulty('medium');
})();
