// ==================== 音效系统 ====================
const SoundSystem = {
    ctx: null,
    enabled: true,

    unlock() {
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
    },

    play(type) {
        if (!this.enabled || !this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume();
        switch (type) {
            case 'place':
                this._beep(500, 0.05, 0.07, 'sine');
                break;
            case 'clear':
                this._chord([523, 659, 784], 0.07, 0.3);
                break;
            case 'combo':
                this._chord([659, 831, 988], 0.09, 0.4);
                break;
            case 'bigCombo':
                this._chord([784, 988, 1175], 0.11, 0.5);
                break;
            case 'levelComplete':
                [523, 659, 784, 1047].forEach((f, i) =>
                    setTimeout(() => this._beep(f, 0.12, 0.22), i * 90));
                break;
            case 'gameOver':
                [330, 294, 247, 208].forEach((f, i) =>
                    setTimeout(() => this._beep(f, 0.09, 0.2), i * 110));
                break;
            case 'undo':
                this._beep(440, 0.06, 0.1);
                setTimeout(() => this._beep(330, 0.06, 0.1), 80);
                break;
        }
    },

    _beep(freq, gain, dur, type = 'sine') {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.frequency.value = freq;
        osc.type = type;
        const now = this.ctx.currentTime;
        g.gain.setValueAtTime(gain, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.start(now);
        osc.stop(now + dur);
    },

    _chord(freqs, gain, dur) {
        freqs.forEach(f => this._beep(f, gain / freqs.length, dur));
    }
};

// ==================== 游戏配置 ====================
const CONFIG = {
    GRID_SIZE: 8,
    TOTAL_PIECES: 6,
    TARGETS: {
        diamond: { emoji: '💎', color: 'target-diamond' },
        heart: { emoji: '❤️', color: 'target-heart' },
        square: { emoji: '🟧', color: 'target-square' },
        triangle: { emoji: '🔺', color: 'target-triangle' }
    }
};

// ==================== 游戏状态 ====================
const gameState = {
    currentLevel: 1,
    unlockedPieces: 1,
    targets: { diamond: 0, heart: 0, square: 0, triangle: 0 },
    initialTargets: { diamond: 0, heart: 0, square: 0, triangle: 0 },
    grid: [],
    availablePieces: [],
    isDragging: false,
    draggedPiece: null,
    dragCloneXOffset: 0,
    dragCloneYOffset: 0,
    touchYOffset: 0,
    reviveCount: 3,
    gameOver: false,
    moves: 0,
    undoStack: [],
    reviveUsed: 0,
    comboCount: 0
};

// 方块形状定义 - 更丰富的形状库
const PIECE_SHAPES = [
    // I型 - 长条(4)
    { shape: [[1, 1, 1, 1]], color: 0, name: 'I4' },
    // I型 - 长条(3)
    { shape: [[1, 1, 1]], color: 0, name: 'I3' },
    // I型 - 长条(2)
    { shape: [[1, 1]], color: 0, name: 'I2' },
    // O型 - 正方形(2x2)
    { shape: [[1, 1], [1, 1]], color: 1, name: 'O2' },
    // O型 - 单格
    { shape: [[1]], color: 1, name: 'O1' },
    // L型(3)
    { shape: [[1, 0], [1, 0], [1, 1]], color: 2, name: 'L3' },
    // L型(2)
    { shape: [[1, 0], [1, 1]], color: 2, name: 'L2' },
    // T型
    { shape: [[1, 1, 1], [0, 1, 0]], color: 3, name: 'T' },
    // 小T型
    { shape: [[1, 1], [0, 1]], color: 3, name: 'T2' },
    // Z型
    { shape: [[1, 1, 0], [0, 1, 1]], color: 0, name: 'Z' },
    // S型
    { shape: [[0, 1, 1], [1, 1, 0]], color: 1, name: 'S' },
    // 竖条(3)
    { shape: [[1], [1], [1]], color: 2, name: 'V3' },
    // 竖条(2)
    { shape: [[1], [1]], color: 2, name: 'V2' },
    // 拐角
    { shape: [[1, 1], [1, 0]], color: 3, name: 'Corner' }
];

// ==================== 精心设计的关卡系统 ====================
// 每个关卡：固定的障碍 + 目标方块(需要消除的) + 空白区域(玩家填充)
const LEVELS = [
    // ========== 第1关：入门教学 - 简单直线消除 ==========
    {
        name: "初识方块",
        description: "填满一行来消除",
        targets: { diamond: 4, heart: 4, square: 0, triangle: 0 },
        // 固定障碍块 - 角落位置
        fixed: [
            {r:0,c:0}, {r:0,c:7}, {r:7,c:0}, {r:7,c:7}
        ],
        // 预先生成一些目标方块作为"种子"
        seeds: [
            // 第2行 - 4个目标
            {r:2,c:2,type:'diamond'}, {r:2,c:3,type:'heart'}, 
            {r:2,c:4,type:'diamond'}, {r:2,c:5,type:'heart'},
            // 第5行 - 4个目标
            {r:5,c:2,type:'heart'}, {r:5,c:3,type:'diamond'},
            {r:5,c:4,type:'heart'}, {r:5,c:5,type:'diamond'}
        ],
        // 推荐生成的方块形状（教学引导）
        piecePool: ['I4', 'I3', 'I2', 'O2', 'V3', 'V2'],
        movesLimit: 0, // 无限制
        difficulty: 1
    },
    
    // ========== 第2关：十字图案 ==========
    {
        name: "十字挑战",
        description: "填满十字消除",
        targets: { diamond: 6, heart: 6, square: 4, triangle: 0 },
        fixed: [
            {r:0,c:0}, {r:0,c:7}, {r:7,c:0}, {r:7,c:7},
            {r:3,c:3}, {r:3,c:4}, {r:4,c:3}, {r:4,c:4} // 中心固定
        ],
        seeds: [
            // 横向 - 第3行
            {r:3,c:1,type:'diamond'}, {r:3,c:2,type:'heart'}, 
            {r:3,c:5,type:'square'}, {r:3,c:6,type:'diamond'},
            // 纵向 - 第3列
            {r:1,c:3,type:'heart'}, {r:2,c:3,type:'square'},
            {r:5,c:3,type:'diamond'}, {r:6,c:3,type:'heart'},
            // 纵向 - 第4列
            {r:1,c:4,type:'square'}, {r:2,c:4,type:'diamond'},
            {r:5,c:4,type:'heart'}, {r:6,c:4,type:'square'}
        ],
        piecePool: ['I4', 'I3', 'I2', 'O2', 'L3', 'V3', 'T', 'V2'],
        difficulty: 2
    },
    
    // ========== 第3关：四角布局 ==========
    {
        name: "四角奇兵",
        description: "分别填满四个角落",
        targets: { diamond: 8, heart: 8, square: 4, triangle: 4 },
        fixed: [
            {r:3,c:3}, {r:3,c:4}, {r:4,c:3}, {r:4,c:4} // 中心区域固定
        ],
        seeds: [
            // 左上区域
            {r:1,c:1,type:'diamond'}, {r:1,c:2,type:'heart'},
            {r:2,c:1,type:'square'}, {r:2,c:2,type:'triangle'},
            // 右上区域
            {r:1,c:5,type:'heart'}, {r:1,c:6,type:'diamond'},
            {r:2,c:5,type:'triangle'}, {r:2,c:6,type:'square'},
            // 左下区域
            {r:5,c:1,type:'square'}, {r:5,c:2,type:'diamond'},
            {r:6,c:1,type:'triangle'}, {r:6,c:2,type:'heart'},
            // 右下区域
            {r:5,c:5,type:'diamond'}, {r:5,c:6,type:'square'},
            {r:6,c:5,type:'heart'}, {r:6,c:6,type:'triangle'}
        ],
        piecePool: ['I3', 'I2', 'O2', 'L3', 'L2', 'T2', 'Corner', 'V2', 'O1'],
        difficulty: 3
    },
    
    // ========== 第4关：环形挑战 ==========
    {
        name: "环形迷宫",
        description: "填满外围形成消除",
        targets: { diamond: 8, heart: 8, square: 8, triangle: 8 },
        fixed: [
            // 内部2x2固定
            {r:3,c:3}, {r:3,c:4}, {r:4,c:3}, {r:4,c:4}
        ],
        seeds: [
            // 上边框
            {r:1,c:2,type:'diamond'}, {r:1,c:3,type:'heart'}, {r:1,c:4,type:'square'}, {r:1,c:5,type:'triangle'},
            // 下边框
            {r:6,c:2,type:'triangle'}, {r:6,c:3,type:'square'}, {r:6,c:4,type:'heart'}, {r:6,c:5,type:'diamond'},
            // 左边框
            {r:2,c:1,type:'heart'}, {r:3,c:1,type:'triangle'}, {r:4,c:1,type:'diamond'}, {r:5,c:1,type:'square'},
            // 右边框
            {r:2,c:6,type:'square'}, {r:3,c:6,type:'diamond'}, {r:4,c:6,type:'heart'}, {r:5,c:6,type:'triangle'}
        ],
        piecePool: ['I4', 'I3', 'I2', 'O2', 'L3', 'T', 'Z', 'S', 'V3', 'Corner'],
        difficulty: 4
    },
    
    // ========== 第5关：对角线挑战 ==========
    {
        name: "对角攻势",
        description: "沿着对角线消除",
        targets: { diamond: 10, heart: 10, square: 6, triangle: 6 },
        fixed: [
            {r:1,c:3}, {r:1,c:4}, {r:6,c:3}, {r:6,c:4},
            {r:3,c:1}, {r:4,c:1}, {r:3,c:6}, {r:4,c:6}
        ],
        seeds: [
            // 主对角线区域
            {r:2,c:2,type:'diamond'}, {r:2,c:3,type:'heart'}, {r:2,c:4,type:'square'},
            {r:3,c:2,type:'heart'}, {r:3,c:5,type:'triangle'},
            {r:4,c:2,type:'square'}, {r:4,c:5,type:'diamond'},
            {r:5,c:3,type:'triangle'}, {r:5,c:4,type:'heart'}, {r:5,c:5,type:'square'},
            // 其他目标
            {r:1,c:1,type:'triangle'}, {r:1,c:6,type:'diamond'},
            {r:6,c:1,type:'heart'}, {r:6,c:6,type:'triangle'}
        ],
        piecePool: ['I4', 'I3', 'L3', 'T', 'Z', 'S', 'L2', 'V3', 'T2', 'Corner', 'O1'],
        difficulty: 5
    },
    
    // ========== 第6关：终极挑战 - 密集布局 ==========
    {
        name: "终极挑战",
        description: "精确计算每一步",
        targets: { diamond: 12, heart: 12, square: 8, triangle: 8 },
        fixed: [
            {r:0,c:2}, {r:0,c:5}, {r:7,c:2}, {r:7,c:5},
            {r:2,c:0}, {r:5,c:0}, {r:2,c:7}, {r:5,c:7},
            {r:3,c:3}, {r:3,c:4}, {r:4,c:3}, {r:4,c:4}
        ],
        seeds: [
            // 左上
            {r:1,c:1,type:'diamond'}, {r:1,c:2,type:'heart'}, {r:2,c:1,type:'square'},
            // 右上
            {r:1,c:5,type:'triangle'}, {r:1,c:6,type:'diamond'}, {r:2,c:6,type:'heart'},
            // 左下
            {r:5,c:1,type:'heart'}, {r:6,c:1,type:'triangle'}, {r:6,c:2,type:'square'},
            // 右下
            {r:5,c:6,type:'square'}, {r:6,c:5,type:'diamond'}, {r:6,c:6,type:'heart'},
            // 中部区域
            {r:2,c:2,type:'diamond'}, {r:2,c:3,type:'heart'}, {r:2,c:4,type:'square'}, {r:2,c:5,type:'triangle'},
            {r:3,c:2,type:'square'}, {r:3,c:5,type:'diamond'},
            {r:4,c:2,type:'triangle'}, {r:4,c:5,type:'heart'},
            {r:5,c:2,type:'diamond'}, {r:5,c:3,type:'triangle'}, {r:5,c:4,type:'square'}, {r:5,c:5,type:'diamond'}
        ],
        piecePool: ['I4', 'I3', 'I2', 'O2', 'L3', 'L2', 'T', 'T2', 'Z', 'S', 'V3', 'V2', 'Corner', 'O1'],
        difficulty: 6
    },

    // ========== 第7关：双对角 ==========
    {
        name: "双对角",
        description: "消除两条对角线",
        targets: { diamond: 7, heart: 7, square: 7, triangle: 7 },
        fixed: [{r:3,c:3},{r:3,c:4},{r:4,c:3},{r:4,c:4}],
        seeds: [
            {r:0,c:0,type:'diamond'},{r:1,c:1,type:'heart'},{r:2,c:2,type:'square'},
            {r:5,c:5,type:'triangle'},{r:6,c:6,type:'diamond'},{r:7,c:7,type:'heart'},
            {r:0,c:7,type:'square'},{r:1,c:6,type:'triangle'},{r:2,c:5,type:'diamond'},
            {r:5,c:2,type:'heart'},{r:6,c:1,type:'square'},{r:7,c:0,type:'triangle'},
            {r:0,c:3,type:'diamond'},{r:0,c:4,type:'heart'},
            {r:7,c:3,type:'square'},{r:7,c:4,type:'triangle'},
            {r:3,c:0,type:'diamond'},{r:4,c:0,type:'heart'},
            {r:3,c:7,type:'square'},{r:4,c:7,type:'triangle'},
            {r:1,c:3,type:'diamond'},{r:1,c:4,type:'heart'},
            {r:6,c:3,type:'square'},{r:6,c:4,type:'triangle'},
            {r:3,c:1,type:'heart'},{r:4,c:1,type:'diamond'},
            {r:3,c:6,type:'triangle'},{r:4,c:6,type:'square'}
        ],
        piecePool: ['I4','I3','I2','O2','L3','T','Z','S','V3'],
        difficulty: 4
    },

    // ========== 第8关：星爆 ==========
    {
        name: "星爆挑战",
        description: "从中心向外放射消除",
        targets: { diamond: 8, heart: 8, square: 8, triangle: 8 },
        fixed: [
            {r:0,c:0},{r:0,c:7},{r:7,c:0},{r:7,c:7},
            {r:3,c:3},{r:3,c:4},{r:4,c:3},{r:4,c:4}
        ],
        seeds: [
            {r:0,c:3,type:'diamond'},{r:0,c:4,type:'heart'},
            {r:1,c:3,type:'square'},{r:1,c:4,type:'triangle'},
            {r:2,c:3,type:'diamond'},{r:2,c:4,type:'heart'},
            {r:5,c:3,type:'square'},{r:5,c:4,type:'triangle'},
            {r:6,c:3,type:'diamond'},{r:6,c:4,type:'heart'},
            {r:7,c:3,type:'square'},{r:7,c:4,type:'triangle'},
            {r:3,c:0,type:'diamond'},{r:4,c:0,type:'heart'},
            {r:3,c:1,type:'square'},{r:4,c:1,type:'triangle'},
            {r:3,c:2,type:'diamond'},{r:4,c:2,type:'heart'},
            {r:3,c:5,type:'square'},{r:4,c:5,type:'triangle'},
            {r:3,c:6,type:'diamond'},{r:4,c:6,type:'heart'},
            {r:3,c:7,type:'square'},{r:4,c:7,type:'triangle'},
            {r:1,c:1,type:'diamond'},{r:2,c:2,type:'heart'},
            {r:1,c:6,type:'square'},{r:2,c:5,type:'triangle'},
            {r:5,c:5,type:'diamond'},{r:6,c:6,type:'heart'},
            {r:5,c:2,type:'square'},{r:6,c:1,type:'triangle'}
        ],
        piecePool: ['I4','I3','I2','O2','L3','L2','T','V3','Corner'],
        difficulty: 5
    },

    // ========== 第9关：锯齿迷阵 ==========
    {
        name: "锯齿迷阵",
        description: "消除复杂的锯齿图案",
        targets: { diamond: 9, heart: 9, square: 9, triangle: 9 },
        fixed: [
            {r:0,c:3},{r:0,c:4},{r:7,c:3},{r:7,c:4},
            {r:3,c:0},{r:4,c:0},{r:3,c:7},{r:4,c:7}
        ],
        seeds: [
            {r:1,c:1,type:'diamond'},{r:1,c:2,type:'heart'},{r:2,c:1,type:'square'},{r:2,c:2,type:'triangle'},
            {r:1,c:5,type:'diamond'},{r:1,c:6,type:'heart'},{r:2,c:5,type:'square'},{r:2,c:6,type:'triangle'},
            {r:3,c:2,type:'diamond'},{r:3,c:3,type:'heart'},{r:3,c:4,type:'square'},{r:3,c:5,type:'triangle'},
            {r:4,c:2,type:'diamond'},{r:4,c:3,type:'heart'},{r:4,c:4,type:'square'},{r:4,c:5,type:'triangle'},
            {r:5,c:1,type:'diamond'},{r:5,c:2,type:'heart'},{r:6,c:1,type:'square'},{r:6,c:2,type:'triangle'},
            {r:5,c:5,type:'diamond'},{r:5,c:6,type:'heart'},{r:6,c:5,type:'square'},{r:6,c:6,type:'triangle'},
            {r:0,c:1,type:'diamond'},{r:0,c:2,type:'heart'},{r:0,c:5,type:'square'},{r:0,c:6,type:'triangle'},
            {r:7,c:1,type:'diamond'},{r:7,c:2,type:'heart'},{r:7,c:5,type:'square'},{r:7,c:6,type:'triangle'},
            {r:2,c:3,type:'diamond'},{r:2,c:4,type:'heart'},
            {r:5,c:3,type:'square'},{r:5,c:4,type:'triangle'}
        ],
        piecePool: ['I4','I3','I2','O2','L3','L2','T','T2','Z','S','V3','V2'],
        difficulty: 5
    },

    // ========== 第10关：方格迷阵 ==========
    {
        name: "方格迷阵",
        description: "层层递进的方格图案",
        targets: { diamond: 10, heart: 10, square: 10, triangle: 10 },
        fixed: [
            {r:1,c:1},{r:1,c:6},{r:6,c:1},{r:6,c:6},
            {r:3,c:3},{r:3,c:4},{r:4,c:3},{r:4,c:4}
        ],
        seeds: [
            {r:0,c:0,type:'diamond'},{r:0,c:1,type:'heart'},{r:0,c:2,type:'square'},{r:0,c:3,type:'triangle'},
            {r:0,c:4,type:'diamond'},{r:0,c:5,type:'heart'},{r:0,c:6,type:'square'},{r:0,c:7,type:'triangle'},
            {r:7,c:0,type:'diamond'},{r:7,c:1,type:'heart'},{r:7,c:2,type:'square'},{r:7,c:3,type:'triangle'},
            {r:7,c:4,type:'diamond'},{r:7,c:5,type:'heart'},{r:7,c:6,type:'square'},{r:7,c:7,type:'triangle'},
            {r:2,c:0,type:'diamond'},{r:3,c:0,type:'heart'},{r:4,c:0,type:'square'},{r:5,c:0,type:'triangle'},
            {r:2,c:7,type:'diamond'},{r:3,c:7,type:'heart'},{r:4,c:7,type:'square'},{r:5,c:7,type:'triangle'},
            {r:2,c:2,type:'diamond'},{r:2,c:3,type:'heart'},{r:2,c:4,type:'square'},{r:2,c:5,type:'triangle'},
            {r:5,c:2,type:'diamond'},{r:5,c:3,type:'heart'},{r:5,c:4,type:'square'},{r:5,c:5,type:'triangle'},
            {r:3,c:2,type:'diamond'},{r:4,c:2,type:'heart'},
            {r:3,c:5,type:'square'},{r:4,c:5,type:'triangle'},
            {r:1,c:3,type:'diamond'},{r:1,c:4,type:'heart'},
            {r:6,c:3,type:'square'},{r:6,c:4,type:'triangle'}
        ],
        piecePool: ['I4','I3','I2','O2','L3','L2','T','T2','Z','S','V3','Corner'],
        difficulty: 5
    },

    // ========== 第11关：双层环 ==========
    {
        name: "双层环",
        description: "同心双环极限挑战",
        targets: { diamond: 10, heart: 10, square: 10, triangle: 10 },
        fixed: [
            {r:0,c:0},{r:0,c:7},{r:7,c:0},{r:7,c:7},
            {r:3,c:3},{r:3,c:4},{r:4,c:3},{r:4,c:4}
        ],
        seeds: [
            {r:0,c:2,type:'diamond'},{r:0,c:3,type:'heart'},{r:0,c:4,type:'square'},{r:0,c:5,type:'triangle'},
            {r:7,c:2,type:'diamond'},{r:7,c:3,type:'heart'},{r:7,c:4,type:'square'},{r:7,c:5,type:'triangle'},
            {r:2,c:0,type:'diamond'},{r:3,c:0,type:'heart'},{r:4,c:0,type:'square'},{r:5,c:0,type:'triangle'},
            {r:2,c:7,type:'diamond'},{r:3,c:7,type:'heart'},{r:4,c:7,type:'square'},{r:5,c:7,type:'triangle'},
            {r:1,c:2,type:'diamond'},{r:1,c:3,type:'heart'},{r:1,c:4,type:'square'},{r:1,c:5,type:'triangle'},
            {r:6,c:2,type:'diamond'},{r:6,c:3,type:'heart'},{r:6,c:4,type:'square'},{r:6,c:5,type:'triangle'},
            {r:2,c:2,type:'diamond'},{r:3,c:2,type:'heart'},{r:4,c:2,type:'square'},{r:5,c:2,type:'triangle'},
            {r:2,c:5,type:'diamond'},{r:3,c:5,type:'heart'},{r:4,c:5,type:'square'},{r:5,c:5,type:'triangle'},
            {r:0,c:1,type:'diamond'},{r:0,c:6,type:'heart'},
            {r:7,c:1,type:'square'},{r:7,c:6,type:'triangle'},
            {r:1,c:0,type:'diamond'},{r:6,c:0,type:'heart'},
            {r:1,c:7,type:'square'},{r:6,c:7,type:'triangle'}
        ],
        piecePool: ['I4','I3','I2','O2','L3','L2','T','Z','S','V3','Corner','O1'],
        difficulty: 6
    },

    // ========== 第12关：极限满格 ==========
    {
        name: "极限满格",
        description: "终极考验，精确到每一格",
        targets: { diamond: 10, heart: 10, square: 10, triangle: 10 },
        fixed: [
            {r:0,c:0},{r:0,c:7},{r:7,c:0},{r:7,c:7},
            {r:3,c:3},{r:3,c:4},{r:4,c:3},{r:4,c:4}
        ],
        seeds: [
            {r:0,c:1,type:'diamond'},{r:0,c:2,type:'heart'},{r:0,c:3,type:'square'},{r:0,c:4,type:'triangle'},{r:0,c:5,type:'diamond'},{r:0,c:6,type:'heart'},
            {r:7,c:1,type:'square'},{r:7,c:2,type:'triangle'},{r:7,c:3,type:'diamond'},{r:7,c:4,type:'heart'},{r:7,c:5,type:'square'},{r:7,c:6,type:'triangle'},
            {r:1,c:0,type:'diamond'},{r:2,c:0,type:'heart'},{r:3,c:0,type:'square'},{r:4,c:0,type:'triangle'},{r:5,c:0,type:'diamond'},{r:6,c:0,type:'heart'},
            {r:1,c:7,type:'square'},{r:2,c:7,type:'triangle'},{r:3,c:7,type:'diamond'},{r:4,c:7,type:'heart'},{r:5,c:7,type:'square'},{r:6,c:7,type:'triangle'},
            {r:1,c:1,type:'diamond'},{r:1,c:6,type:'heart'},
            {r:6,c:1,type:'square'},{r:6,c:6,type:'triangle'},
            {r:2,c:2,type:'diamond'},{r:2,c:5,type:'heart'},
            {r:5,c:2,type:'square'},{r:5,c:5,type:'triangle'},
            {r:2,c:3,type:'diamond'},{r:2,c:4,type:'heart'},
            {r:5,c:3,type:'square'},{r:5,c:4,type:'triangle'},
            {r:3,c:2,type:'diamond'},{r:4,c:2,type:'heart'},
            {r:3,c:5,type:'square'},{r:4,c:5,type:'triangle'}
        ],
        piecePool: ['I4','I3','I2','O2','L3','L2','T','T2','Z','S','V3','V2','Corner','O1'],
        difficulty: 6
    }
];

// ==================== 初始化 ====================
document.addEventListener('DOMContentLoaded', () => {
    initStartScreen();
    initGameBoard();
    initDragAndDrop();
    // 首次触摸时解锁音效
    document.addEventListener('touchstart', () => SoundSystem.unlock(), { once: true });
    document.addEventListener('mousedown', () => SoundSystem.unlock(), { once: true });
});

function initStartScreen() {
    updatePuzzleDisplay();
    document.getElementById('current-level').textContent = gameState.currentLevel;
    document.getElementById('levels-remaining').textContent = 
        Math.max(0, CONFIG.TOTAL_PIECES - gameState.unlockedPieces);
}

function updatePuzzleDisplay() {
    const pieces = document.querySelectorAll('.puzzle-piece');
    pieces.forEach((piece, index) => {
        if (index < gameState.unlockedPieces) {
            piece.classList.remove('locked');
            piece.classList.add('unlocked');
        } else {
            piece.classList.remove('unlocked');
            piece.classList.add('locked');
        }
    });
}

function initGameBoard() {
    const board = document.getElementById('game-board');
    board.innerHTML = '';
    
    for (let r = 0; r < CONFIG.GRID_SIZE; r++) {
        for (let c = 0; c < CONFIG.GRID_SIZE; c++) {
            const cell = document.createElement('div');
            cell.className = 'grid-cell empty';
            cell.dataset.row = r;
            cell.dataset.col = c;
            board.appendChild(cell);
        }
    }
}

// ==================== 游戏开始 ====================
function startGame() {
    document.getElementById('start-screen').classList.remove('active');
    document.getElementById('game-screen').classList.add('active');
    loadLevel(gameState.currentLevel);
}

function loadLevel(levelNum) {
    const levelIndex = (levelNum - 1) % LEVELS.length;
    const levelData = LEVELS[levelIndex];

    // 重置状态
    gameState.targets = { ...levelData.targets };
    gameState.initialTargets = { ...levelData.targets };
    gameState.grid = Array(CONFIG.GRID_SIZE).fill(null)
        .map(() => Array(CONFIG.GRID_SIZE).fill(null));
    gameState.gameOver = false;
    gameState.reviveCount = 3;
    gameState.moves = 0;
    gameState.undoStack = [];
    gameState.reviveUsed = 0;
    gameState.comboCount = 0;
    
    // 更新UI
    document.getElementById('game-level').textContent = levelNum;
    updateTargetDisplay();
    
    // 渲染网格
    renderGrid(levelData);
    
    // 生成可用方块
    generatePieces(levelData.piecePool);
    
    // 显示关卡提示
    showToast(`第${levelNum}关：${levelData.name}`);
}

function renderGrid(levelData) {
    const cells = document.querySelectorAll('.grid-cell');
    cells.forEach(cell => {
        cell.className = 'grid-cell empty';
        cell.innerHTML = '';
    });
    
    // 放置固定块
    levelData.fixed.forEach(({r, c}) => {
        const index = r * CONFIG.GRID_SIZE + c;
        cells[index].className = 'grid-cell fixed';
        gameState.grid[r][c] = { type: 'fixed' };
    });
    
    // 放置目标种子
    levelData.seeds.forEach(({r, c, type}) => {
        const index = r * CONFIG.GRID_SIZE + c;
        cells[index].className = `grid-cell target-${type}`;
        gameState.grid[r][c] = { type: 'target', targetType: type };
    });
    
    // 确保目标计数与种子一致
    verifyTargets(levelData);
}

function verifyTargets(levelData) {
    // 统计实际放置的目标数
    const actual = { diamond: 0, heart: 0, square: 0, triangle: 0 };
    levelData.seeds.forEach(seed => {
        actual[seed.type]++;
    });
    
    // 更新游戏状态为目标数
    gameState.targets = { ...actual };
    gameState.initialTargets = { ...actual };
    updateTargetDisplay();
}

function updateTargetDisplay() {
    ['diamond', 'heart', 'square', 'triangle'].forEach(type => {
        const countEl = document.getElementById(`count-${type}`);
        const itemEl = countEl.closest('.target-item');
        countEl.textContent = gameState.targets[type];
        // 初始数量为0的目标类型隐藏
        itemEl.style.display = gameState.initialTargets[type] === 0 ? 'none' : '';
    });
}

// ==================== 方块生成系统 ====================
function generatePieces(piecePool) {
    gameState.availablePieces = [];
    
    for (let i = 0; i < 3; i++) {
        // 从推荐池中选择，如果没有则随机
        let shapeData;
        if (piecePool && piecePool.length > 0) {
            const shapeName = piecePool[Math.floor(Math.random() * piecePool.length)];
            shapeData = PIECE_SHAPES.find(s => s.name === shapeName) || 
                       PIECE_SHAPES[Math.floor(Math.random() * PIECE_SHAPES.length)];
        } else {
            shapeData = PIECE_SHAPES[Math.floor(Math.random() * PIECE_SHAPES.length)];
        }
        
        gameState.availablePieces.push({
            ...shapeData,
            id: i
        });
    }
    
    renderPieces();
}

function renderPieces() {
    gameState.availablePieces.forEach((piece, index) => {
        const element = document.getElementById(`piece-${index}`);
        element.innerHTML = '';
        
        if (piece) {
            element.pieceData = piece;
            element.style.opacity = '1';
            element.style.pointerEvents = 'auto';
            
            const grid = document.createElement('div');
            grid.className = 'piece-shape';
            grid.style.gridTemplateColumns = `repeat(${piece.shape[0].length}, 1fr)`;
            
            piece.shape.forEach(row => {
                row.forEach(cell => {
                    const cellDiv = document.createElement('div');
                    cellDiv.className = cell ? `piece-cell color-${piece.color}` : 'piece-cell';
                    if (!cell) cellDiv.style.visibility = 'hidden';
                    grid.appendChild(cellDiv);
                });
            });
            
            element.appendChild(grid);
        } else {
            element.pieceData = null;
            element.style.opacity = '0.3';
            element.style.pointerEvents = 'none';
        }
    });
}

// ==================== 拖拽系统 ====================
function initDragAndDrop() {
    const pieces = document.querySelectorAll('.game-piece');
    
    pieces.forEach(piece => {
        piece.addEventListener('touchstart', handleDragStart, {passive: false});
        piece.addEventListener('touchmove', handleDragMove, {passive: false});
        piece.addEventListener('touchend', handleDragEnd, {passive: false});
        piece.addEventListener('mousedown', handleDragStart);
    });
    
    document.addEventListener('mousemove', handleDragMove);
    document.addEventListener('mouseup', handleDragEnd);
}

function handleDragStart(e) {
    if (gameState.gameOver) return;

    const piece = e.currentTarget;
    if (!piece.pieceData) return;

    e.preventDefault();

    gameState.isDragging = true;
    gameState.draggedPiece = piece;

    const isTouchEvent = !!e.touches;
    const touch = e.touches ? e.touches[0] : e;
    const rect = piece.getBoundingClientRect();

    // 触摸时方块上移，避免被手指遮住
    gameState.touchYOffset = isTouchEvent ? -90 : 0;
    gameState.dragCloneXOffset = touch.clientX - rect.left;
    gameState.dragCloneYOffset = touch.clientY - rect.top;

    const clone = piece.cloneNode(true);
    clone.classList.add('dragging');
    clone.id = 'dragging-piece';
    clone.style.width = rect.width + 'px';
    clone.style.height = rect.height + 'px';
    document.body.appendChild(clone);

    updateDragPosition(touch.clientX, touch.clientY);
}

function handleDragMove(e) {
    if (!gameState.isDragging || !gameState.draggedPiece) return;
    e.preventDefault();
    
    const touch = e.touches ? e.touches[0] : e;
    updateDragPosition(touch.clientX, touch.clientY);
    showPlacementPreview(touch.clientX, touch.clientY);
}

function updateDragPosition(x, y) {
    const clone = document.getElementById('dragging-piece');
    if (clone) {
        clone.style.left = (x - gameState.dragCloneXOffset) + 'px';
        clone.style.top = (y - gameState.dragCloneYOffset + gameState.touchYOffset) + 'px';
    }
}

function showPlacementPreview(x, y) {
    document.querySelectorAll('.grid-cell.preview, .grid-cell.invalid').forEach(cell => {
        cell.classList.remove('preview', 'invalid');
    });

    const board = document.getElementById('game-board');
    const boardRect = board.getBoundingClientRect();
    const cellSize = boardRect.width / CONFIG.GRID_SIZE;

    // 基于方块克隆体的左上角位置计算放置坐标（与视觉对齐）
    const cloneLeft = x - gameState.dragCloneXOffset;
    const cloneTop = y - gameState.dragCloneYOffset + gameState.touchYOffset;
    const col = Math.floor((cloneLeft - boardRect.left) / cellSize);
    const row = Math.floor((cloneTop - boardRect.top) / cellSize);

    const piece = gameState.draggedPiece.pieceData;

    let allValid = true;
    const cellsToHighlight = [];

    piece.shape.forEach((shapeRow, r) => {
        shapeRow.forEach((cell, c) => {
            if (cell) {
                const targetRow = row + r;
                const targetCol = col + c;

                if (targetRow < 0 || targetRow >= CONFIG.GRID_SIZE ||
                    targetCol < 0 || targetCol >= CONFIG.GRID_SIZE) {
                    allValid = false;
                } else if (gameState.grid[targetRow][targetCol] !== null) {
                    allValid = false;
                }

                cellsToHighlight.push({r: targetRow, c: targetCol});
            }
        });
    });

    cellsToHighlight.forEach(({r, c}) => {
        if (r >= 0 && r < CONFIG.GRID_SIZE && c >= 0 && c < CONFIG.GRID_SIZE) {
            const index = r * CONFIG.GRID_SIZE + c;
            const cellEl = document.querySelectorAll('.grid-cell')[index];
            if (cellEl) {
                cellEl.classList.add(allValid ? 'preview' : 'invalid');
            }
        }
    });
}

function handleDragEnd(e) {
    if (!gameState.isDragging || !gameState.draggedPiece) return;

    const clone = document.getElementById('dragging-piece');
    const touch = e.changedTouches ? e.changedTouches[0] : e;

    const board = document.getElementById('game-board');
    const boardRect = board.getBoundingClientRect();
    const cellSize = boardRect.width / CONFIG.GRID_SIZE;

    // 与 showPlacementPreview 保持一致，基于克隆体左上角位置
    const cloneLeft = touch.clientX - gameState.dragCloneXOffset;
    const cloneTop = touch.clientY - gameState.dragCloneYOffset + gameState.touchYOffset;
    const col = Math.floor((cloneLeft - boardRect.left) / cellSize);
    const row = Math.floor((cloneTop - boardRect.top) / cellSize);
    
    const piece = gameState.draggedPiece.pieceData;
    const slotIndex = parseInt(gameState.draggedPiece.id.split('-')[1]);
    
    if (canPlacePiece(piece, row, col)) {
        // 保存撤销快照
        saveUndoState();
        placePiece(piece, row, col);
        SoundSystem.play('place');
        gameState.moves++;

        // 使用后方块消失并补充
        gameState.availablePieces[slotIndex] = null;
        renderPieces();
        
        setTimeout(() => {
            const levelData = LEVELS[(gameState.currentLevel - 1) % LEVELS.length];
            const pool = levelData.piecePool;
            let newShape;
            
            if (pool && pool.length > 0) {
                const shapeName = pool[Math.floor(Math.random() * pool.length)];
                newShape = PIECE_SHAPES.find(s => s.name === shapeName);
            }
            if (!newShape) {
                newShape = PIECE_SHAPES[Math.floor(Math.random() * PIECE_SHAPES.length)];
            }
            
            gameState.availablePieces[slotIndex] = {
                ...newShape,
                id: slotIndex
            };
            renderPieces();
        }, 300);
    }
    
    if (clone) clone.remove();
    document.querySelectorAll('.grid-cell.preview, .grid-cell.invalid').forEach(cell => {
        cell.classList.remove('preview', 'invalid');
    });
    
    gameState.isDragging = false;
    gameState.draggedPiece = null;
}

function canPlacePiece(piece, startRow, startCol) {
    for (let r = 0; r < piece.shape.length; r++) {
        for (let c = 0; c < piece.shape[r].length; c++) {
            if (piece.shape[r][c]) {
                const targetRow = startRow + r;
                const targetCol = startCol + c;
                
                if (targetRow < 0 || targetRow >= CONFIG.GRID_SIZE ||
                    targetCol < 0 || targetCol >= CONFIG.GRID_SIZE) {
                    return false;
                }
                
                if (gameState.grid[targetRow][targetCol] !== null) {
                    return false;
                }
            }
        }
    }
    return true;
}

function placePiece(piece, startRow, startCol) {
    const cells = document.querySelectorAll('.grid-cell');
    
    piece.shape.forEach((row, r) => {
        row.forEach((cell, c) => {
            if (cell) {
                const targetRow = startRow + r;
                const targetCol = startCol + c;
                const index = targetRow * CONFIG.GRID_SIZE + targetCol;
                
                cells[index].className = `grid-cell filled color-${piece.color}`;
                gameState.grid[targetRow][targetCol] = { type: 'filled', color: piece.color };
            }
        });
    });
    
    setTimeout(() => checkLines(), 100);
}

// ==================== 消除系统 ====================
function checkLines() {
    const cells = document.querySelectorAll('.grid-cell');
    let clearedLines = [];
    
    // 检查行 - 必须填满整行且包含至少一个目标
    for (let r = 0; r < CONFIG.GRID_SIZE; r++) {
        let isFull = true;
        let hasTarget = false;
        
        for (let c = 0; c < CONFIG.GRID_SIZE; c++) {
            const cell = gameState.grid[r][c];
            if (cell === null) {
                isFull = false;
                break;
            }
            if (cell.type === 'target') {
                hasTarget = true;
            }
        }
        
        if (isFull && hasTarget) {
            clearedLines.push({type: 'row', index: r});
        }
    }
    
    // 检查列
    for (let c = 0; c < CONFIG.GRID_SIZE; c++) {
        let isFull = true;
        let hasTarget = false;
        
        for (let r = 0; r < CONFIG.GRID_SIZE; r++) {
            const cell = gameState.grid[r][c];
            if (cell === null) {
                isFull = false;
                break;
            }
            if (cell.type === 'target') {
                hasTarget = true;
            }
        }
        
        if (isFull && hasTarget) {
            clearedLines.push({type: 'col', index: c});
        }
    }
    
    if (clearedLines.length > 0) {
        clearLines(clearedLines);
    } else {
        gameState.comboCount = 0;
        checkGameOver();
    }
}

function clearLines(lines) {
    const cells = document.querySelectorAll('.grid-cell');
    const clearedTargets = { diamond: 0, heart: 0, square: 0, triangle: 0 };
    const clearedPositions = [];

    lines.forEach(line => {
        if (line.type === 'row') {
            const r = line.index;
            for (let c = 0; c < CONFIG.GRID_SIZE; c++) {
                const index = r * CONFIG.GRID_SIZE + c;
                const cell = gameState.grid[r][c];

                if (cell && cell.type === 'target') {
                    clearedTargets[cell.targetType]++;
                    clearedPositions.push(cells[index]);
                }

                if (cell && cell.type !== 'fixed') {
                    cells[index].classList.add('clearing');
                    gameState.grid[r][c] = null;
                }
            }
        } else {
            const c = line.index;
            for (let r = 0; r < CONFIG.GRID_SIZE; r++) {
                const index = r * CONFIG.GRID_SIZE + c;
                const cell = gameState.grid[r][c];

                if (cell && cell.type === 'target') {
                    clearedTargets[cell.targetType]++;
                    clearedPositions.push(cells[index]);
                }

                if (cell && cell.type !== 'fixed') {
                    cells[index].classList.add('clearing');
                    gameState.grid[r][c] = null;
                }
            }
        }
    });

    // 金色光束扫过动画
    const board = document.getElementById('game-board');
    const boardRect = board.getBoundingClientRect();
    const boardCellSize = boardRect.width / CONFIG.GRID_SIZE;
    lines.forEach((line, i) => {
        setTimeout(() => {
            const sweep = document.createElement('div');
            sweep.className = 'line-clear-sweep line-sweep-' + line.type;
            if (line.type === 'row') {
                sweep.style.cssText = `left:${boardRect.left}px;top:${boardRect.top + line.index * boardCellSize}px;width:${boardRect.width}px;height:${boardCellSize}px;background:linear-gradient(90deg,transparent 0%,rgba(255,220,0,0.5) 20%,rgba(255,255,255,0.9) 50%,rgba(255,220,0,0.5) 80%,transparent 100%);`;
            } else {
                sweep.style.cssText = `left:${boardRect.left + line.index * boardCellSize}px;top:${boardRect.top}px;width:${boardCellSize}px;height:${boardRect.height}px;background:linear-gradient(180deg,transparent 0%,rgba(255,220,0,0.5) 20%,rgba(255,255,255,0.9) 50%,rgba(255,220,0,0.5) 80%,transparent 100%);`;
            }
            document.body.appendChild(sweep);
            setTimeout(() => sweep.remove(), 600);
        }, i * 80);
    });

    // 播放消除特效和音效
    clearedPositions.forEach(pos => createClearEffect(pos));
    gameState.comboCount++;
    if (gameState.comboCount === 1) {
        SoundSystem.play('clear');
    } else if (gameState.comboCount === 2) {
        SoundSystem.play('combo');
        showComboText('COMBO x2!');
    } else {
        SoundSystem.play('bigCombo');
        showComboText(`COMBO x${gameState.comboCount}!`);
    }

    setTimeout(() => {
        Object.keys(clearedTargets).forEach(type => {
            gameState.targets[type] = Math.max(0, gameState.targets[type] - clearedTargets[type]);
        });
        updateTargetDisplay();
        
        cells.forEach((cell, index) => {
            if (cell.classList.contains('clearing')) {
                const r = Math.floor(index / CONFIG.GRID_SIZE);
                const c = index % CONFIG.GRID_SIZE;
                if (gameState.grid[r][c] === null) {
                    cell.className = 'grid-cell empty';
                }
            }
        });
        
        showProgressHint();
        checkLevelComplete();
    }, 500);
}

function createClearEffect(cellElement) {
    const rect = cellElement.getBoundingClientRect();
    const colors = ['#FFD700', '#FF6B6B', '#4ECDC4', '#95E1D3', '#FFE66D'];
    
    for (let i = 0; i < 8; i++) {
        const particle = document.createElement('div');
        particle.className = 'particle';
        particle.style.left = (rect.left + rect.width / 2) + 'px';
        particle.style.top = (rect.top + rect.height / 2) + 'px';
        particle.style.background = colors[Math.floor(Math.random() * colors.length)];
        particle.style.setProperty('--tx', (Math.random() - 0.5) * 120 + 'px');
        particle.style.setProperty('--ty', (Math.random() - 0.5) * 120 + 'px');
        document.body.appendChild(particle);
        
        setTimeout(() => particle.remove(), 600);
    }
}

function showProgressHint() {
    const total = Object.values(gameState.initialTargets).reduce((a, b) => a + b, 0);
    const remaining = Object.values(gameState.targets).reduce((a, b) => a + b, 0);
    const progress = Math.round(((total - remaining) / total) * 100);
    
    const hint = document.getElementById('progress-hint');
    hint.textContent = `完成 ${progress}%`;
    hint.classList.add('show');
    
    setTimeout(() => hint.classList.remove('show'), 1500);
}

function checkLevelComplete() {
    const remaining = Object.values(gameState.targets).reduce((a, b) => a + b, 0);

    if (remaining === 0) {
        if (gameState.unlockedPieces < CONFIG.TOTAL_PIECES) {
            gameState.unlockedPieces++;
        }

        const stars = gameState.reviveUsed === 0 ? 3 : gameState.reviveUsed === 1 ? 2 : 1;
        SoundSystem.play('levelComplete');

        setTimeout(() => {
            showLevelCompleteModal(stars);
        }, 600);
    }
}

function showLevelCompleteModal(stars) {
    for (let i = 1; i <= 3; i++) {
        const el = document.getElementById(`complete-star-${i}`);
        if (el) {
            el.classList.remove('earned', 'empty');
            void el.offsetWidth; // 强制重绘以重置动画
            el.classList.toggle('earned', i <= stars);
            el.classList.toggle('empty', i > stars);
        }
    }
    document.getElementById('level-complete-modal').classList.add('show');
}

function checkGameOver() {
    // 检查是否还能放置任何方块
    let canPlace = false;
    
    for (let piece of gameState.availablePieces) {
        if (!piece) continue;
        
        for (let r = 0; r < CONFIG.GRID_SIZE; r++) {
            for (let c = 0; c < CONFIG.GRID_SIZE; c++) {
                if (canPlacePiece(piece, r, c)) {
                    canPlace = true;
                    break;
                }
            }
            if (canPlace) break;
        }
        if (canPlace) break;
    }
    
    if (!canPlace) {
        // 检查是否还有空位
        let hasEmpty = false;
        for (let r = 0; r < CONFIG.GRID_SIZE; r++) {
            for (let c = 0; c < CONFIG.GRID_SIZE; c++) {
                if (gameState.grid[r][c] === null) {
                    hasEmpty = true;
                    break;
                }
            }
        }
        
        // 如果还有空位但放不了，说明游戏结束
        if (hasEmpty) {
            gameState.gameOver = true;
            SoundSystem.play('gameOver');
            setTimeout(() => {
                document.getElementById('revive-modal').classList.add('show');
            }, 500);
        }
    }
}

// ==================== 弹窗控制 ====================
function closeReviveModal() {
    document.getElementById('revive-modal').classList.remove('show');
    returnToStart();
}

function reviveGame() {
    if (gameState.reviveCount > 0) {
        gameState.reviveCount--;
        gameState.reviveUsed++;
        gameState.gameOver = false;
        document.getElementById('revive-modal').classList.remove('show');
        
        clearRandomBlocks();
        
        // 更新剩余次数显示
        document.querySelector('.revive-count .highlight').textContent = gameState.reviveCount;
        
        showToast('已复活！使用锤子消除方块');
    } else {
        showToast('复活次数已用完');
    }
}

function clearRandomBlocks() {
    const cells = document.querySelectorAll('.grid-cell');
    // 清除填充的方块，留下固定块和目标块
    for (let r = 0; r < CONFIG.GRID_SIZE; r++) {
        for (let c = 0; c < CONFIG.GRID_SIZE; c++) {
            const cell = gameState.grid[r][c];
            if (cell && cell.type === 'filled') {
                const index = r * CONFIG.GRID_SIZE + c;
                cells[index].className = 'grid-cell empty';
                gameState.grid[r][c] = null;
            }
        }
    }
}

function closeCompleteModal() {
    document.getElementById('level-complete-modal').classList.remove('show');
}

function nextLevel() {
    gameState.currentLevel++;
    document.getElementById('level-complete-modal').classList.remove('show');
    
    document.getElementById('current-level').textContent = gameState.currentLevel;
    document.getElementById('levels-remaining').textContent = 
        Math.max(0, CONFIG.TOTAL_PIECES - gameState.unlockedPieces);
    updatePuzzleDisplay();
    
    returnToStart();
}

function returnToStart() {
    document.getElementById('game-screen').classList.remove('active');
    document.getElementById('start-screen').classList.add('active');
}

// ==================== 工具函数 ====================
function showToast(message) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.classList.add('show');
    
    setTimeout(() => toast.classList.remove('show'), 2000);
}

function showSettings() {
    showToast('设置功能暂未开放');
}

document.querySelectorAll('.side-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const feature = btn.dataset.feature;
        const featureNames = {
            collection: '收藏', subscribe: '订阅', decorate: '装饰',
            rank: '排行', works: '作品', challenge: '全国挑战'
        };
        showToast(`${featureNames[feature]}功能暂未开放`);
    });
});

// ==================== 撤销系统 ====================
function saveUndoState() {
    const snapshot = {
        grid: gameState.grid.map(row => row.map(cell => cell ? { ...cell } : null)),
        targets: { ...gameState.targets },
        availablePieces: gameState.availablePieces.map(p =>
            p ? { ...p, shape: p.shape.map(r => [...r]) } : null
        )
    };
    gameState.undoStack.push(snapshot);
    if (gameState.undoStack.length > 15) gameState.undoStack.shift();
}

function undoLastMove() {
    if (gameState.undoStack.length === 0) {
        showToast('没有可撤销的操作');
        return;
    }
    const snapshot = gameState.undoStack.pop();
    gameState.grid = snapshot.grid;
    gameState.targets = snapshot.targets;
    gameState.availablePieces = snapshot.availablePieces;
    gameState.gameOver = false;
    gameState.comboCount = 0;

    rerenderGrid();
    renderPieces();
    updateTargetDisplay();
    SoundSystem.play('undo');

    // 关闭复活弹窗（如果已显示）
    document.getElementById('revive-modal').classList.remove('show');
}

function rerenderGrid() {
    const cells = document.querySelectorAll('.grid-cell');
    cells.forEach((cell, index) => {
        const r = Math.floor(index / CONFIG.GRID_SIZE);
        const c = index % CONFIG.GRID_SIZE;
        const state = gameState.grid[r][c];

        cell.className = 'grid-cell';
        cell.innerHTML = '';

        if (!state) {
            cell.classList.add('empty');
        } else if (state.type === 'fixed') {
            cell.classList.add('fixed');
        } else if (state.type === 'target') {
            cell.classList.add(`target-${state.targetType}`);
        } else if (state.type === 'filled') {
            cell.classList.add('filled', `color-${state.color}`);
        }
    });
}

// ==================== 连击显示 ====================
function showComboText(text) {
    const existing = document.getElementById('combo-popup');
    if (existing) existing.remove();

    const popup = document.createElement('div');
    popup.id = 'combo-popup';
    popup.className = 'combo-popup';
    popup.textContent = text;
    document.getElementById('game-screen').appendChild(popup);
    setTimeout(() => popup.remove(), 1000);
}

// ==================== 音效切换 ====================
function toggleSound() {
    SoundSystem.unlock();
    SoundSystem.enabled = !SoundSystem.enabled;
    const btn = document.getElementById('sound-btn');
    if (btn) btn.textContent = SoundSystem.enabled ? '🔊' : '🔇';
    if (SoundSystem.enabled) SoundSystem.play('place');
}
