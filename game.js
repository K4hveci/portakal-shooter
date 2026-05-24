// Game Configurations & Global State
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

let isPlaying = false;
let score = 0;
let highScore = parseInt(localStorage.getItem('portakal_high_score')) || 0;
let lives = 3;
let shotsFired = 0;
let shotsHit = 0;

// Virtual crosshair coordinates (used for Pointer Lock API)
let virtualX = canvas.width / 2;
let virtualY = canvas.height / 2;
let isPointerLocked = false;

// Targets, particles, splats, and decal arrays
let targets = [];
let particles = [];
let splats = [];
let bulletHoles = [];

// Game Settings
let sensitivity = parseFloat(document.getElementById('sensitivity').value) || 1.0;
let gameMode = document.getElementById('game-mode').value || 'classic';
let crosshairColor = document.getElementById('crosshair-color').value || '#ffa500';
let crosshairSize = parseInt(document.getElementById('crosshair-size').value) || 12;
let soundEnabled = document.getElementById('sound-effects').checked;

// Spawning thresholds
let lastSpawnTime = 0;
let spawnInterval = 800; // ms
let targetMaxRadius = 35;
let shrinkRateFactor = 1.0;

// Visual feedback: Screen flash on damage
let damageFlashOpacity = 0;

// Audio Context (initialized on first interaction)
let audioCtx = null;

// Initialize high score display
document.getElementById('preview-high-score').textContent = highScore;

// -------------------------------------------------------------
// Web Audio API Synthesizer
// -------------------------------------------------------------
function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

function playShotSound() {
    if (!soundEnabled) return;
    initAudio();
    
    // Short percussion sweep (gunshot click)
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(300, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(10, audioCtx.currentTime + 0.04);
    
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.04);
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.start();
    osc.stop(audioCtx.currentTime + 0.04);
}

function playSplatSound() {
    if (!soundEnabled) return;
    initAudio();
    
    // Squishy explosion sound
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(30, audioCtx.currentTime + 0.12);
    
    gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.12);
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.start();
    osc.stop(audioCtx.currentTime + 0.12);
}

function playErrorSound() {
    if (!soundEnabled) return;
    initAudio();
    
    // Low double buzzer for mistake
    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(120, audioCtx.currentTime);
    
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(122, audioCtx.currentTime); // detune
    
    gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(0.01, audioCtx.currentTime + 0.2);
    
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc1.start();
    osc2.start();
    
    osc1.stop(audioCtx.currentTime + 0.2);
    osc2.stop(audioCtx.currentTime + 0.2);
}

function playGameOverSound() {
    if (!soundEnabled) return;
    initAudio();
    
    // A quick chromatic downscale
    const now = audioCtx.currentTime;
    const notes = [220, 207, 196, 174, 146];
    const duration = 0.12;
    
    notes.forEach((freq, index) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + index * duration);
        
        gain.gain.setValueAtTime(0.15, now + index * duration);
        gain.gain.linearRampToValueAtTime(0.01, now + (index + 1) * duration);
        
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        
        osc.start(now + index * duration);
        osc.stop(now + (index + 1) * duration);
    });
}

// -------------------------------------------------------------
// Fruit Drawing Functions (Vector Canvas Graphics)
// -------------------------------------------------------------
function drawPortakal(x, y, radius) {
    ctx.save();
    
    // 3D Spherical Shading Gradient
    let grad = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, radius * 0.1, x, y, radius);
    grad.addColorStop(0, '#ffe066'); // Reflection
    grad.addColorStop(0.3, '#ff9900'); // Orange core
    grad.addColorStop(1, '#c85200'); // Dark shading
    
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    
    // Dotted peel texture
    ctx.fillStyle = 'rgba(200, 82, 0, 0.4)';
    for (let i = 0; i < 6; i++) {
        let angle = (i / 6) * Math.PI * 2 + 0.5;
        let dist = radius * 0.5;
        ctx.beginPath();
        ctx.arc(x + Math.cos(angle) * dist, y + Math.sin(angle) * dist, radius * 0.06, 0, Math.PI * 2);
        ctx.fill();
    }

    // Leaf/Stem at the top
    ctx.fillStyle = '#4cd964';
    ctx.beginPath();
    ctx.ellipse(x + radius * 0.1, y - radius * 0.95, radius * 0.3, radius * 0.15, Math.PI / 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#5c3c1e';
    ctx.lineWidth = radius * 0.08;
    ctx.beginPath();
    ctx.moveTo(x, y - radius * 0.8);
    ctx.lineTo(x + radius * 0.05, y - radius * 1.15);
    ctx.stroke();

    ctx.restore();
}

function drawApple(x, y, radius) {
    ctx.save();
    
    let grad = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, radius * 0.1, x, y, radius);
    grad.addColorStop(0, '#ff7c7c');
    grad.addColorStop(0.4, '#e62e2e');
    grad.addColorStop(1, '#990f0f');
    
    ctx.fillStyle = grad;
    ctx.beginPath();
    // Beautiful apple outline
    ctx.moveTo(x, y - radius * 0.7);
    ctx.bezierCurveTo(x + radius * 0.5, y - radius * 1.0, x + radius * 1.1, y - radius * 0.5, x + radius * 0.8, y + radius * 0.2);
    ctx.bezierCurveTo(x + radius * 0.6, y + radius * 0.8, x + radius * 0.2, y + radius * 0.9, x, y + radius * 0.75);
    ctx.bezierCurveTo(x - radius * 0.2, y + radius * 0.9, x - radius * 0.6, y + radius * 0.8, x - radius * 0.8, y + radius * 0.2);
    ctx.bezierCurveTo(x - radius * 1.1, y - radius * 0.5, x - radius * 0.5, y - radius * 1.0, x, y - radius * 0.7);
    ctx.closePath();
    ctx.fill();
    
    // Stem
    ctx.strokeStyle = '#4a2c11';
    ctx.lineWidth = radius * 0.08;
    ctx.beginPath();
    ctx.moveTo(x, y - radius * 0.75);
    ctx.quadraticCurveTo(x + radius * 0.15, y - radius * 1.05, x + radius * 0.2, y - radius * 1.25);
    ctx.stroke();
    
    // Small green leaf
    ctx.fillStyle = '#2ca02c';
    ctx.beginPath();
    ctx.ellipse(x + radius * 0.18, y - radius * 1.1, radius * 0.22, radius * 0.1, -Math.PI / 4, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.restore();
}

function drawBanana(x, y, radius) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.2);

    // Thick banana curve
    ctx.strokeStyle = '#ffd000';
    ctx.lineWidth = radius * 0.45;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -radius * 0.25, radius * 0.8, 0.25 * Math.PI, 0.75 * Math.PI);
    ctx.stroke();

    // Highlight line
    ctx.strokeStyle = '#fff2a3';
    ctx.lineWidth = radius * 0.15;
    ctx.beginPath();
    ctx.arc(0, -radius * 0.25, radius * 0.85, 0.3 * Math.PI, 0.7 * Math.PI);
    ctx.stroke();

    // Brown tips
    ctx.fillStyle = '#4a3608';
    let endX1 = Math.cos(0.25 * Math.PI) * radius * 0.8;
    let endY1 = Math.sin(0.25 * Math.PI) * radius * 0.8 - radius * 0.25;
    let endX2 = Math.cos(0.75 * Math.PI) * radius * 0.8;
    let endY2 = Math.sin(0.75 * Math.PI) * radius * 0.8 - radius * 0.25;

    ctx.beginPath();
    ctx.arc(endX1, endY1, radius * 0.1, 0, Math.PI * 2);
    ctx.arc(endX2, endY2, radius * 0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
}

function drawStrawberry(x, y, radius) {
    ctx.save();
    ctx.translate(x, y);
    
    // Cone strawberry shape
    let grad = ctx.createRadialGradient(-radius*0.1, -radius*0.1, radius*0.1, 0, 0, radius);
    grad.addColorStop(0, '#ff5a79');
    grad.addColorStop(0.3, '#d6002b');
    grad.addColorStop(1, '#800016');
    ctx.fillStyle = grad;
    
    ctx.beginPath();
    ctx.moveTo(-radius * 0.75, -radius * 0.35);
    ctx.bezierCurveTo(-radius * 0.85, radius * 0.2, -radius * 0.35, radius * 0.85, 0, radius);
    ctx.bezierCurveTo(radius * 0.35, radius * 0.85, radius * 0.85, radius * 0.2, radius * 0.75, -radius * 0.35);
    ctx.quadraticCurveTo(0, -radius * 0.55, -radius * 0.75, -radius * 0.35);
    ctx.fill();
    
    // Yellow seed dots
    ctx.fillStyle = '#ffdf59';
    let seedCoords = [
        {sx: -radius*0.35, sy: -radius*0.15},
        {sx: 0, sy: -radius*0.25},
        {sx: radius*0.35, sy: -radius*0.15},
        {sx: -radius*0.15, sy: 0},
        {sx: radius*0.15, sy: 0},
        {sx: -radius*0.45, sy: radius*0.15},
        {sx: radius*0.45, sy: radius*0.15},
        {sx: -radius*0.25, sy: radius*0.35},
        {sx: 0, sy: radius*0.2},
        {sx: radius*0.25, sy: radius*0.35},
        {sx: -radius*0.1, sy: radius*0.55},
        {sx: radius*0.1, sy: radius*0.55},
        {sx: 0, sy: radius*0.75},
    ];
    seedCoords.forEach(seed => {
        ctx.beginPath();
        ctx.arc(seed.sx, seed.sy, radius * 0.035, 0, Math.PI * 2);
        ctx.fill();
    });
    
    // Top leaves (sepals)
    ctx.fillStyle = '#39b54a';
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.4);
    ctx.lineTo(-radius * 0.35, -radius * 0.65);
    ctx.lineTo(-radius * 0.15, -radius * 0.4);
    ctx.lineTo(0, -radius * 0.7);
    ctx.lineTo(radius * 0.15, -radius * 0.4);
    ctx.lineTo(radius * 0.35, -radius * 0.65);
    ctx.closePath();
    ctx.fill();
    
    ctx.restore();
}

function drawGrapes(x, y, radius) {
    ctx.save();
    
    let gRadius = radius * 0.26;
    let offsets = [
        {dx: 0, dy: radius * 0.45},
        {dx: -gRadius * 0.9, dy: radius * 0.15},
        {dx: gRadius * 0.9, dy: radius * 0.15},
        {dx: 0, dy: radius * 0.15},
        {dx: -gRadius * 1.8, dy: -radius * 0.2},
        {dx: -gRadius * 0.9, dy: -radius * 0.2},
        {dx: 0, dy: -radius * 0.2},
        {dx: gRadius * 0.9, dy: -radius * 0.2},
        {dx: gRadius * 1.8, dy: -radius * 0.2},
    ];

    offsets.forEach(offset => {
        let gx = x + offset.dx;
        let gy = y + offset.dy;
        
        let grad = ctx.createRadialGradient(gx - gRadius * 0.25, gy - gRadius * 0.25, gRadius * 0.1, gx, gy, gRadius);
        grad.addColorStop(0, '#c77eff');
        grad.addColorStop(0.5, '#6a0dad');
        grad.addColorStop(1, '#320257');
        
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(gx, gy, gRadius, 0, Math.PI * 2);
        ctx.fill();
    });

    // Stem
    ctx.strokeStyle = '#4e3314';
    ctx.lineWidth = radius * 0.08;
    ctx.beginPath();
    ctx.moveTo(x, y - radius * 0.2);
    ctx.lineTo(x - radius * 0.05, y - radius * 0.65);
    ctx.stroke();

    // Curly vine leaf
    ctx.fillStyle = '#2ca02c';
    ctx.beginPath();
    ctx.ellipse(x + radius * 0.15, y - radius * 0.45, radius * 0.25, radius * 0.12, Math.PI / 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
}

// -------------------------------------------------------------
// Spawning Logic
// -------------------------------------------------------------
function spawnTarget() {
    let type = Math.random() < 0.6 ? 'portakal' : 'decoy';
    let decoyTypes = ['apple', 'banana', 'strawberry', 'grapes'];
    let decoyType = decoyTypes[Math.floor(Math.random() * decoyTypes.length)];
    
    // Scale properties based on Game Mode
    let maxRadius = targetMaxRadius;
    if (gameMode === 'precision') {
        maxRadius = 15 + Math.random() * 8; // tiny targets
    } else {
        maxRadius = 28 + Math.random() * 12; // classic & speed
    }
    
    let border = maxRadius + 15;
    let x = border + Math.random() * (canvas.width - border * 2);
    let y = border + Math.random() * (canvas.height - border * 2);
    
    // Avoid spawning directly overlapping targets
    let overlap = false;
    for (let existing of targets) {
        let dist = Math.hypot(existing.x - x, existing.y - y);
        if (dist < (existing.maxRadius + maxRadius)) {
            overlap = true;
            break;
        }
    }
    
    if (overlap) return; // Skip spawning this frame to balance layout
    
    // Shrink rate configuration based on game mode
    let baseSpeed = 0.015;
    if (gameMode === 'speed') {
        baseSpeed = 0.035; // fast shrinking
    } else if (gameMode === 'precision') {
        baseSpeed = 0.018;
    }
    
    // Assign particle & splash coloring properties
    let juiceColor = '#ff9900';
    if (type === 'decoy') {
        if (decoyType === 'apple') juiceColor = '#e62e2e';
        else if (decoyType === 'banana') juiceColor = '#ffd000';
        else if (decoyType === 'strawberry') juiceColor = '#d6002b';
        else if (decoyType === 'grapes') juiceColor = '#6a0dad';
    }

    targets.push({
        type: type,
        decoyType: decoyType,
        x: x,
        y: y,
        maxRadius: maxRadius,
        currentRadius: 0,
        growthState: 'growing',
        growthRate: baseSpeed * 1.5,
        shrinkRate: baseSpeed,
        juiceColor: juiceColor
    });
}

// -------------------------------------------------------------
// Particles & Effects Engines
// -------------------------------------------------------------
function spawnSplat(x, y, color) {
    // Background juice stains
    splats.push({
        x: x,
        y: y,
        radius: 12 + Math.random() * 18,
        color: color,
        alpha: 0.55,
        life: 1.0,
        decay: 0.01 + Math.random() * 0.015,
        splatters: Array.from({ length: 5 }, () => ({
            dx: (Math.random() - 0.5) * 45,
            dy: (Math.random() - 0.5) * 45,
            r: 2 + Math.random() * 5
        }))
    });
}

function spawnBulletHole(x, y) {
    bulletHoles.push({
        x: x,
        y: y,
        alpha: 0.8,
        decay: 0.02
    });
}

function spawnJuiceParticles(x, y, color) {
    let count = 18 + Math.floor(Math.random() * 12);
    for (let i = 0; i < count; i++) {
        let angle = Math.random() * Math.PI * 2;
        let speed = 2 + Math.random() * 5;
        particles.push({
            x: x,
            y: y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 1.5, // slightly upward bias
            radius: 1.5 + Math.random() * 3.5,
            color: color,
            alpha: 1.0,
            gravity: 0.15,
            life: 1.0,
            decay: 0.025 + Math.random() * 0.02
        });
    }
}

// -------------------------------------------------------------
// Core Game Logic Loop
// -------------------------------------------------------------
function update(time) {
    if (!isPlaying) return;

    // 1. Spawning targets at set intervals
    let now = Date.now();
    let currentSpawnInterval = spawnInterval;
    if (gameMode === 'speed') currentSpawnInterval = 420;
    else if (gameMode === 'precision') currentSpawnInterval = 750;

    if (now - lastSpawnTime > currentSpawnInterval) {
        spawnTarget();
        lastSpawnTime = now;
    }

    // Update screen damage flash
    if (damageFlashOpacity > 0) {
        damageFlashOpacity -= 0.05;
    }

    // 2. Targets growth/shrinking logic
    for (let i = targets.length - 1; i >= 0; i--) {
        let t = targets[i];
        
        if (t.growthState === 'growing') {
            t.currentRadius += t.maxRadius * t.growthRate;
            if (t.currentRadius >= t.maxRadius) {
                t.currentRadius = t.maxRadius;
                t.growthState = 'shrinking';
            }
        } else {
            t.currentRadius -= t.maxRadius * t.shrinkRate;
        }

        // If target shrinks completely
        if (t.currentRadius <= 0) {
            targets.splice(i, 1);
            
            // Miss penalty: Letting a Portakal shrink to 0 loses 1 life.
            // Letting a decoy shrink to 0 does not lose life (user correctly avoided shooting it).
            if (t.type === 'portakal') {
                deductLife();
            }
        }
    }

    // 3. Update Particles
    for (let i = particles.length - 1; i >= 0; i--) {
        let p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.life -= p.decay;
        p.alpha = Math.max(0, p.life);
        
        if (p.life <= 0) {
            particles.splice(i, 1);
        }
    }

    // 4. Update Splat stains
    for (let i = splats.length - 1; i >= 0; i--) {
        let s = splats[i];
        s.life -= s.decay;
        s.alpha = Math.max(0, s.life * 0.55);
        if (s.life <= 0) {
            splats.splice(i, 1);
        }
    }

    // 5. Update Bullet holes
    for (let i = bulletHoles.length - 1; i >= 0; i--) {
        let bh = bulletHoles[i];
        bh.alpha -= bh.decay;
        if (bh.alpha <= 0) {
            bulletHoles.splice(i, 1);
        }
    }

    // Sync progress bar filled percentage to create video player aesthetic
    updateFakeProgressBar();

    // Loop
    draw();
    requestAnimationFrame(update);
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 1. Draw Grid Background (Aimlabs styling)
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    ctx.strokeStyle = '#121212';
    ctx.lineWidth = 1.5;
    
    // Draw vertical lines
    for (let x = 40; x < canvas.width; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
    }
    // Draw horizontal lines
    for (let y = 40; y < canvas.height; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
    }

    // 2. Draw Splat stains on the background
    splats.forEach(s => {
        ctx.save();
        ctx.fillStyle = s.color;
        ctx.globalAlpha = s.alpha;
        
        // Draw center splat
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();
        
        // Draw splattered outer drops
        s.splatters.forEach(drop => {
            ctx.beginPath();
            ctx.arc(s.x + drop.dx, s.y + drop.dy, drop.r, 0, Math.PI * 2);
            ctx.fill();
        });
        
        ctx.restore();
    });

    // 3. Draw Bullet Holes
    bulletHoles.forEach(bh => {
        ctx.save();
        ctx.globalAlpha = bh.alpha;
        
        // Outer dark ring
        ctx.strokeStyle = '#555555';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(bh.x, bh.y, 4, 0, Math.PI*2);
        ctx.stroke();
        
        // Center lead bullet hole
        ctx.fillStyle = '#111111';
        ctx.beginPath();
        ctx.arc(bh.x, bh.y, 2, 0, Math.PI*2);
        ctx.fill();
        
        ctx.restore();
    });

    // 4. Draw Targets
    targets.forEach(t => {
        if (t.type === 'portakal') {
            drawPortakal(t.x, t.y, t.currentRadius);
        } else {
            // Draw matching decoy fruit type
            if (t.decoyType === 'apple') drawApple(t.x, t.y, t.currentRadius);
            else if (t.decoyType === 'banana') drawBanana(t.x, t.y, t.currentRadius);
            else if (t.decoyType === 'strawberry') drawStrawberry(t.x, t.y, t.currentRadius);
            else if (t.decoyType === 'grapes') drawGrapes(t.x, t.y, t.currentRadius);
        }
    });

    // 5. Draw flying particles
    particles.forEach(p => {
        ctx.save();
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });

    // 6. Damage Red Flash Effect
    if (damageFlashOpacity > 0) {
        ctx.save();
        ctx.fillStyle = `rgba(255, 59, 48, ${damageFlashOpacity})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.restore();
    }

    // 7. Draw Custom Crosshair (scaled to mouse or virtual pointer coordinates)
    drawCrosshair();
}

function drawCrosshair() {
    let cx = virtualX;
    let cy = virtualY;
    
    ctx.save();
    ctx.strokeStyle = crosshairColor;
    ctx.lineWidth = 2;
    
    // Draw crosshair lines
    ctx.beginPath();
    // Horizontal line
    ctx.moveTo(cx - crosshairSize, cy);
    ctx.lineTo(cx - 3, cy);
    ctx.moveTo(cx + 3, cy);
    ctx.lineTo(cx + crosshairSize, cy);
    // Vertical line
    ctx.moveTo(cx, cy - crosshairSize);
    ctx.lineTo(cx, cy - 3);
    ctx.moveTo(cx, cy + 3);
    ctx.lineTo(cx, cy + crosshairSize);
    ctx.stroke();
    
    // Center point
    ctx.fillStyle = crosshairColor;
    ctx.beginPath();
    ctx.arc(cx, cy, 1.5, 0, Math.PI*2);
    ctx.fill();
    
    ctx.restore();
}

// -------------------------------------------------------------
// Mouse & Hit Detection Interactions
// -------------------------------------------------------------
canvas.addEventListener('mousemove', function(e) {
    if (!isPlaying) return;

    if (isPointerLocked) {
        // Pointer Lock movement tracking scaled by custom sensitivity slider
        virtualX += e.movementX * sensitivity;
        virtualY += e.movementY * sensitivity;

        // Clamp to canvas borders
        virtualX = Math.max(0, Math.min(canvas.width, virtualX));
        virtualY = Math.max(0, Math.min(canvas.height, virtualY));
    } else {
        // Fallback to standard mouse tracking
        let rect = canvas.getBoundingClientRect();
        virtualX = (e.clientX - rect.left) * (canvas.width / rect.width);
        virtualY = (e.clientY - rect.top) * (canvas.height / rect.height);
    }
});

canvas.addEventListener('mousedown', function(e) {
    if (!isPlaying) {
        // Click on canvas to lock pointer and initiate game loop if paused/stopped
        requestLock();
        return;
    }

    // Ensure pointer is locked before clicking has standard effect (except on touch fallbacks)
    if (!isPointerLocked && 'pointerLockElement' in document) {
        requestLock();
        return;
    }

    shoot();
});

function requestLock() {
    if (isPlaying && !isPointerLocked) {
        canvas.requestPointerLock = canvas.requestPointerLock || canvas.mozRequestPointerLock;
        canvas.requestPointerLock();
    }
}

// Detect pointer lock state changes
document.addEventListener('pointerlockchange', lockChangeAlert, false);
document.addEventListener('mozpointerlockchange', lockChangeAlert, false);

function lockChangeAlert() {
    if (document.pointerLockElement === canvas || document.mozPointerLockElement === canvas) {
        isPointerLocked = true;
    } else {
        isPointerLocked = false;
        // Pause or overlay helper when losing lock mid-game
    }
}

function shoot() {
    shotsFired++;
    playShotSound();

    let hit = false;
    
    // Check targets back-to-front (top-most targets clicked first)
    for (let i = targets.length - 1; i >= 0; i--) {
        let t = targets[i];
        let distance = Math.hypot(virtualX - t.x, virtualY - t.y);
        
        if (distance <= t.currentRadius) {
            hit = true;
            shotsHit++;
            
            // Pop target
            targets.splice(i, 1);
            spawnJuiceParticles(t.x, t.y, t.juiceColor);
            spawnSplat(t.x, t.y, t.juiceColor);
            
            if (t.type === 'portakal') {
                score += 10;
                playSplatSound();
                document.getElementById('score-val').textContent = score;
            } else {
                // Shoot decoy fruit penalty
                playErrorSound();
                deductLife();
            }
            break; // Max 1 hit per click
        }
    }

    if (!hit) {
        spawnBulletHole(virtualX, virtualY);
    }

    // Recalculate accuracy HUD
    let acc = shotsFired > 0 ? Math.round((shotsHit / shotsFired) * 100) : 100;
    document.getElementById('accuracy-val').textContent = acc + '%';
}

function deductLife() {
    lives--;
    damageFlashOpacity = 0.45; // flash screen red
    updateLivesHUD();
    
    if (lives <= 0) {
        endGame();
    } else {
        playErrorSound();
    }
}

function updateLivesHUD() {
    const container = document.getElementById('lives-container');
    const hearts = container.getElementsByClassName('life-heart');
    
    // Gray out lost hearts
    for (let i = 0; i < 3; i++) {
        if (i >= lives) {
            hearts[i].classList.add('lost');
        } else {
            hearts[i].classList.remove('lost');
        }
    }
}

function updateFakeProgressBar() {
    // Fill the progress bar filled percentage relative to score to mimic video player buffers
    const fill = document.getElementById('progress-fill');
    // Scale bar up to 300 points (video completes)
    let percent = Math.min(100, (score / 300) * 100);
    fill.style.width = percent + '%';
}

// -------------------------------------------------------------
// Game State Handlers
// -------------------------------------------------------------
function startGame() {
    initAudio();
    isPlaying = true;
    score = 0;
    lives = 3;
    shotsFired = 0;
    shotsHit = 0;
    targets = [];
    particles = [];
    splats = [];
    bulletHoles = [];
    damageFlashOpacity = 0;
    lastSpawnTime = Date.now();

    document.getElementById('score-val').textContent = '0';
    document.getElementById('accuracy-val').textContent = '100%';
    updateLivesHUD();

    document.getElementById('start-overlay').classList.add('hidden');
    document.getElementById('game-over-overlay').classList.add('hidden');
    document.getElementById('hud-overlay').classList.remove('hidden');
    document.getElementById('play-pause-btn').innerHTML = '<i class="fa-solid fa-pause"></i>';

    // Lock Pointer
    canvas.requestPointerLock = canvas.requestPointerLock || canvas.mozRequestPointerLock;
    canvas.requestPointerLock();

    requestAnimationFrame(update);
}

function endGame() {
    isPlaying = false;
    playGameOverSound();
    
    // Unlock Pointer
    document.exitPointerLock = document.exitPointerLock || document.mozExitPointerLock;
    if (document.exitPointerLock) {
        document.exitPointerLock();
    }

    let acc = shotsFired > 0 ? Math.round((shotsHit / shotsFired) * 100) : 0;
    
    // High Score tracking
    let isNewHigh = false;
    if (score > highScore) {
        highScore = score;
        localStorage.setItem('portakal_high_score', highScore);
        isNewHigh = true;
        document.getElementById('preview-high-score').textContent = highScore;
    }

    document.getElementById('game-over-score-val').textContent = score;
    document.getElementById('game-over-acc-val').textContent = acc + '%';
    
    const badge = document.getElementById('highscore-badge');
    if (isNewHigh) {
        badge.classList.remove('hidden');
    } else {
        badge.classList.add('hidden');
    }

    document.getElementById('game-over-overlay').classList.remove('hidden');
    document.getElementById('hud-overlay').classList.add('hidden');
    document.getElementById('play-pause-btn').innerHTML = '<i class="fa-solid fa-play"></i>';
}

// -------------------------------------------------------------
// UI Control Event Bindings
// -------------------------------------------------------------
document.getElementById('start-btn').addEventListener('click', startGame);
document.getElementById('retry-btn').addEventListener('click', startGame);

document.getElementById('play-pause-btn').addEventListener('click', function() {
    if (isPlaying) {
        endGame();
    } else {
        startGame();
    }
});

// Dynamic Sensitivity Slider Binding
const sensInput = document.getElementById('sensitivity');
const sensValText = document.getElementById('sens-val');
sensInput.addEventListener('input', function() {
    sensitivity = parseFloat(sensInput.value);
    sensValText.textContent = sensitivity.toFixed(1);
});

// Dynamic Crosshair Settings Binding
const colorInput = document.getElementById('crosshair-color');
colorInput.addEventListener('input', function() {
    crosshairColor = colorInput.value;
});

const sizeInput = document.getElementById('crosshair-size');
const sizeValText = document.getElementById('size-val');
sizeInput.addEventListener('input', function() {
    crosshairSize = parseInt(sizeInput.value);
    sizeValText.textContent = crosshairSize + 'px';
});

// Sound Settings Binding
const soundToggle = document.getElementById('sound-effects');
soundToggle.addEventListener('change', function() {
    soundEnabled = soundToggle.checked;
});

// Mode Select Binding
const modeSelect = document.getElementById('game-mode');
modeSelect.addEventListener('change', function() {
    gameMode = modeSelect.value;
});

// Fullscreen capability parody button
document.getElementById('fullscreen-btn').addEventListener('click', function() {
    if (!document.fullscreenElement) {
        canvas.requestFullscreen().catch(err => {
            console.log(`Error enabling fullscreen: ${err.message}`);
        });
    } else {
        document.exitFullscreen();
    }
});

// -------------------------------------------------------------
// Sidebar Canvas Thumbnail Generators
// -------------------------------------------------------------
function drawSidebarThumbnails() {
    // 1. Gridshot Thumbnail
    const canvasGrid = document.getElementById('thumb-gridshot');
    if (canvasGrid) {
        const c = canvasGrid.getContext('2d');
        c.fillStyle = '#0a0a0a';
        c.fillRect(0, 0, canvasGrid.width, canvasGrid.height);
        // Grid lines
        c.strokeStyle = '#181818';
        c.lineWidth = 1;
        for (let x = 15; x < canvasGrid.width; x += 15) {
            c.beginPath(); c.moveTo(x, 0); c.lineTo(x, canvasGrid.height); c.stroke();
        }
        for (let y = 15; y < canvasGrid.height; y += 15) {
            c.beginPath(); c.moveTo(0, y); c.lineTo(canvasGrid.width, y); c.stroke();
        }
        // Targets
        c.fillStyle = '#ff9900';
        c.beginPath(); c.arc(40, 45, 12, 0, Math.PI*2); c.fill();
        c.beginPath(); c.arc(84, 30, 12, 0, Math.PI*2); c.fill();
        c.beginPath(); c.arc(128, 55, 12, 0, Math.PI*2); c.fill();
        // Crosshair
        c.strokeStyle = '#00ffff';
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(74, 30); c.lineTo(94, 30);
        c.moveTo(84, 20); c.lineTo(84, 40);
        c.stroke();
    }

    // 2. Microshot Thumbnail
    const canvasMicro = document.getElementById('thumb-microshot');
    if (canvasMicro) {
        const c = canvasMicro.getContext('2d');
        c.fillStyle = '#0a0a0a';
        c.fillRect(0, 0, canvasMicro.width, canvasMicro.height);
        // Grid lines
        c.strokeStyle = '#181818';
        c.lineWidth = 1;
        for (let x = 15; x < canvasMicro.width; x += 15) {
            c.beginPath(); c.moveTo(x, 0); c.lineTo(x, canvasMicro.height); c.stroke();
        }
        for (let y = 15; y < canvasMicro.height; y += 15) {
            c.beginPath(); c.moveTo(0, y); c.lineTo(canvasMicro.width, y); c.stroke();
        }
        // Micro dots
        c.fillStyle = '#ff9900';
        c.beginPath(); c.arc(84, 47, 5, 0, Math.PI*2); c.fill(); // Orange main target
        
        c.fillStyle = '#e62e2e'; // Red decoy
        c.beginPath(); c.arc(35, 30, 6, 0, Math.PI*2); c.fill();
        c.fillStyle = '#6a0dad'; // Grape decoy
        c.beginPath(); c.arc(130, 60, 6, 0, Math.PI*2); c.fill();
    }

    // 3. Tracking Thumbnail
    const canvasTrack = document.getElementById('thumb-tracking');
    if (canvasTrack) {
        const c = canvasTrack.getContext('2d');
        c.fillStyle = '#0a0a0a';
        c.fillRect(0, 0, canvasTrack.width, canvasTrack.height);
        // Path line
        c.strokeStyle = 'rgba(255, 153, 0, 0.2)';
        c.lineWidth = 2;
        c.setLineDash([4, 4]);
        c.beginPath();
        c.moveTo(20, 70);
        c.quadraticCurveTo(80, 10, 150, 60);
        c.stroke();
        c.setLineDash([]); // Reset
        // Target moving
        c.fillStyle = '#ff9900';
        c.beginPath(); c.arc(80, 33, 10, 0, Math.PI*2); c.fill();
        // Crosshair following
        c.strokeStyle = '#ffa500';
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(72, 33); c.lineTo(88, 33);
        c.moveTo(80, 25); c.lineTo(80, 41);
        c.stroke();
    }

    // 4. Juicer Thumbnail
    const canvasJuice = document.getElementById('thumb-juicer');
    if (canvasJuice) {
        const c = canvasJuice.getContext('2d');
        c.fillStyle = '#0a0a0a';
        c.fillRect(0, 0, canvasJuice.width, canvasJuice.height);
        
        // Draw blender silhouette
        c.strokeStyle = '#444444';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(60, 20);
        c.lineTo(108, 20);
        c.lineTo(98, 75);
        c.lineTo(70, 75);
        c.closePath();
        c.stroke();
        
        // Blender orange juice contents
        c.fillStyle = 'rgba(255, 153, 0, 0.8)';
        c.beginPath();
        c.moveTo(63, 40);
        c.lineTo(105, 40);
        c.lineTo(98, 75);
        c.lineTo(70, 75);
        c.closePath();
        c.fill();
        
        // Bubbles in juice
        c.fillStyle = '#ffffff';
        c.globalAlpha = 0.6;
        c.beginPath(); c.arc(75, 55, 2, 0, Math.PI*2); c.fill();
        c.beginPath(); c.arc(88, 62, 3, 0, Math.PI*2); c.fill();
        c.beginPath(); c.arc(92, 48, 1.5, 0, Math.PI*2); c.fill();
        c.globalAlpha = 1.0;
    }
}

// Draw static backgrounds on load
window.addEventListener('load', () => {
    drawSidebarThumbnails();
    
    // Draw initial black screen on game canvas with Grid
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#121212';
    ctx.lineWidth = 1.5;
    for (let x = 40; x < canvas.width; x += 40) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
    }
    for (let y = 40; y < canvas.height; y += 40) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
    }
});
