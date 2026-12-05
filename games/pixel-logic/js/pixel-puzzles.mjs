// Bundled puzzles: original pixel pictures drawn for Pixel Logic.
// Each row is a string; '.' is an empty cell, any other letter is a filled
// cell painted with that letter's palette colour when the puzzle is solved.

export const PUZZLES = [
    // ── 5 × 5 ──
    {
        id: 'heart', name: 'Heart', size: 5,
        palette: { r: '#e8103a', p: '#ff7a9a' },
        rows: [
            '.r.r.',
            'rprrr',
            'rrrrr',
            '.rrr.',
            '..r..'
        ]
    },
    {
        id: 'house', name: 'Little House', size: 5,
        palette: { r: '#d9480f', w: '#f4c27a', d: '#7c3f14' },
        rows: [
            '..r..',
            '.rrr.',
            'rrrrr',
            '.wdw.',
            '.wdw.'
        ]
    },
    {
        id: 'tree', name: 'Pine Tree', size: 5,
        palette: { g: '#2f9e44', b: '#8a5a2b' },
        rows: [
            '..g..',
            '.ggg.',
            'ggggg',
            '..b..',
            '.bbb.'
        ]
    },
    {
        id: 'star', name: 'Star', size: 5,
        palette: { y: '#ffc400', o: '#ff8c1a' },
        rows: [
            '..y..',
            'yyoyy',
            '.yyy.',
            '.y.y.',
            'y...y'
        ]
    },
    {
        id: 'mushroom', name: 'Mushroom', size: 5,
        palette: { r: '#e03131', w: '#fff4e6', s: '#e9d5b5' },
        rows: [
            '.rrr.',
            'rwrwr',
            'rrrrr',
            '..s..',
            '.sss.'
        ]
    },

    // ── 10 × 10 ──
    {
        id: 'rocket', name: 'Rocket', size: 10,
        palette: { r: '#e8103a', w: '#e9ecef', b: '#4dabf7', o: '#ff922b', y: '#ffd43b' },
        rows: [
            '....rr....',
            '...rrrr...',
            '...wwww...',
            '...wbbw...',
            '...wbbw...',
            '...wwww...',
            '..rwwwwr..',
            '.rrwwwwrr.',
            '.rr.oo.rr.',
            '....yy....'
        ]
    },
    {
        id: 'cat', name: 'Ginger Cat', size: 10,
        palette: { o: '#f08c00', p: '#f783ac', w: '#fff4e6' },
        rows: [
            '.o......o.',
            '.oo....oo.',
            '.oooooooo.',
            'oooooooooo',
            'oo.oooo.oo',
            'oooooooooo',
            'wwwwppwwww',
            'owwwwwwwwo',
            '.oowwwwoo.',
            '..oooooo..'
        ]
    },
    {
        id: 'umbrella', name: 'Umbrella', size: 10,
        palette: { r: '#7048e8', p: '#b197fc', k: '#343a40' },
        rows: [
            '....kk....',
            '..rrrrrr..',
            '.rprrrrpr.',
            'rrprrrrprr',
            'r.r.rr.r.r',
            '....k.....',
            '....k.....',
            '....k.....',
            '.k..k.....',
            '..kk......'
        ]
    },
    {
        id: 'sailboat', name: 'Sailboat', size: 10,
        palette: { k: '#495057', w: '#f8f9fa', s: '#ffe066', h: '#a0522d', b: '#339af0' },
        rows: [
            '....k.....',
            '....kw....',
            '....kww...',
            '...skwww..',
            '..sskwwww.',
            '.ssskwwwww',
            '....k.....',
            'hhhhhhhhhh',
            '.hhhhhhhh.',
            'b.bb.bb.bb'
        ]
    },
    {
        id: 'cherries', name: 'Cherries', size: 10,
        palette: { g: '#40c057', l: '#2b8a3e', r: '#e03131', w: '#ffc9c9' },
        rows: [
            '....lll...',
            '...llll...',
            '....gg....',
            '...g..g...',
            '..g....g..',
            '.rr...rr..',
            'rwrr.rwrr.',
            'rrrr.rrrr.',
            '.rr...rr..',
            '..........'
        ]
    },

    // ── 15 × 15 ──
    {
        id: 'flower', name: 'Potted Flower', size: 15,
        palette: { p: '#f06595', y: '#fcc419', g: '#37b24d', o: '#c2611f' },
        rows: [
            '.....ppppp.....',
            '...ppppppppp...',
            '..pppyyyyyppp..',
            '..ppyyyyyyypp..',
            '..ppyyyyyyypp..',
            '..pppyyyyyppp..',
            '...ppppppppp...',
            '.....ppgpp.....',
            '..gg...g...gg..',
            '..ggg..g..ggg..',
            '...ggggggggg...',
            '.ooooooooooooo.',
            '..ooooooooooo..',
            '..ooooooooooo..',
            '...ooooooooo...'
        ]
    },
    {
        id: 'owl', name: 'Night Owl', size: 15,
        palette: { b: '#8d6e63', w: '#fff3bf', o: '#fd7e14', c: '#e6c9a8', g: '#5c940d', f: '#f59f00' },
        rows: [
            '..b.........b..',
            '..bb.......bb..',
            '..bbbbbbbbbbb..',
            '.bbbbbbbbbbbbb.',
            '.bwwwbbbbbwwwb.',
            '.bw.wbbobbw.wb.',
            '.bwwwbbobbwwwb.',
            '.bbbbbbbbbbbbb.',
            '.bbbcccccccbbb.',
            '.bbcc.c.c.ccbb.',
            '.bbcccccccccbb.',
            '..bbcccccccbb..',
            '...bbbbbbbbb...',
            '....ff...ff....',
            'ggggggggggggggg'
        ]
    },
    {
        id: 'whale', name: 'Happy Whale', size: 15,
        palette: { b: '#1c7ed6', l: '#a5d8ff', w: '#74c0fc', k: '#0b2545' },
        rows: [
            '..w.w..........',
            '...w...........',
            '..www..........',
            '...............',
            '....bbbbbb.....',
            '..bbbbbbbbbb...',
            '.bbbbbbbbbbbb..',
            '.bbkbbbbbbbbb..',
            'bbbbbbbbbbbbb.b',
            'bllbbbbbbbbbbbb',
            '.lllllllbbbbbb.',
            '..llllllllbbb..',
            '....lllll.bb...',
            '...........b...',
            '...............'
        ]
    }
];

export const SIZES = [5, 10, 15];

/** Boolean solution grid for a bundled puzzle. */
export function puzzleGrid(puzzle) {
    return puzzle.rows.map((row) => row.split('').map((ch) => ch !== '.'));
}
