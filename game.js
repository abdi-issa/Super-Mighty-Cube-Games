// Game Canvas Setup
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('gameOverlay');
const startButton = document.getElementById('startButton');

// Game State
let gameState = 'menu'; // menu, playing, paused, gameOver
let score = 0;
let coins = 0;
let lives = 3;
let level = '1-1';

// Game Objects
let player;
let enemies = [];
let coins_array = [];
let powerUps = [];
let platforms = [];
let backgroundLayers = [];
let particles = [];

// Input handling
const keys = {};
let lastTime = 0;

// Game dimensions
const GAME_WIDTH = 800;
const GAME_HEIGHT = 600;
const TILE_SIZE = 32;
const WORLD_WIDTH = Infinity; // Truly unlimited world

// Colors
const COLORS = {
    sky: '#87CEEB',
    ground: '#8B4513',
    grass: '#228B22',
    brick: '#CD853F',
    coin: '#FFD700',
    enemy: '#8B0000',
    player: '#FF0000',
    mushroom: '#FF69B4',
    fireFlower: '#FF4500'
};

// Level generation variables
let lastGeneratedX = 0;
let levelSections = [];

// Player class
class Player {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 32;
        this.height = 32;
        this.velocityX = 0;
        this.velocityY = 0;
        this.speed = 5;
        this.jumpPower = 15;
        this.gravity = 0.8;
        this.onGround = false;
        this.facingRight = true;
        this.isJumping = false;
        this.powerUpState = 'small'; // small, big, fire
        this.animationFrame = 0;
        this.animationSpeed = 0.2;
        this.invulnerable = false;
        this.invulnerableTime = 0;
    }

    update(deltaTime) {
        // Simple and reliable input handling
        this.velocityX = 0; // Reset velocity each frame
        
        // Left movement
        if (keys['ArrowLeft'] || keys['a'] || keys['A']) {
            this.velocityX = -this.speed;
            this.facingRight = false;
        }
        
        // Right movement
        if (keys['ArrowRight'] || keys['d'] || keys['D']) {
            this.velocityX = this.speed;
            this.facingRight = true;
        }

        // Jump
        if ((keys[' '] || keys['ArrowUp'] || keys['w'] || keys['W']) && this.onGround) {
            this.velocityY = -this.jumpPower;
            this.onGround = false;
            this.isJumping = true;
        }

        // Apply gravity
        this.velocityY += this.gravity;

        // Update position - NO BOUNDARIES AT ALL
        this.x += this.velocityX;
        this.y += this.velocityY;

        // Only prevent falling through the bottom
        if (this.y > GAME_HEIGHT - this.height) {
            this.y = GAME_HEIGHT - this.height;
            this.velocityY = 0;
            this.onGround = true;
            this.isJumping = false;
        }

        // Generate new level content as player moves
        generateLevelContent();

        // Animation
        this.animationFrame += this.animationSpeed;
        if (this.animationFrame > 4) this.animationFrame = 0;

        // Invulnerability
        if (this.invulnerable) {
            this.invulnerableTime -= deltaTime;
            if (this.invulnerableTime <= 0) {
                this.invulnerable = false;
            }
        }
    }

    draw() {
        if (this.invulnerable && Math.floor(this.invulnerableTime * 10) % 2 === 0) {
            return; // Blinking effect
        }

        ctx.save();
        if (!this.facingRight) {
            ctx.scale(-1, 1);
            ctx.translate(-this.x - this.width, 0);
        }

        // Draw Mario
        const frame = Math.floor(this.animationFrame);
        const color = this.powerUpState === 'fire' ? '#FF4500' : '#FF0000';
        
        // Body
        ctx.fillStyle = color;
        ctx.fillRect(this.x, this.y, this.width, this.height);
        
        // Overalls
        ctx.fillStyle = '#0000FF';
        ctx.fillRect(this.x + 4, this.y + 8, this.width - 8, this.height - 16);
        
        // Hat
        ctx.fillStyle = '#FF0000';
        ctx.fillRect(this.x + 2, this.y + 2, this.width - 4, 8);
        
        // Eyes
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(this.x + 8, this.y + 6, 4, 4);
        ctx.fillRect(this.x + 20, this.y + 6, 4, 4);
        
        // Mustache
        ctx.fillStyle = '#8B4513';
        ctx.fillRect(this.x + 6, this.y + 12, this.width - 12, 4);
        
        // Arms (if running)
        if (Math.abs(this.velocityX) > 0.5) {
            ctx.fillStyle = color;
            ctx.fillRect(this.x - 4, this.y + 8, 4, 8);
            ctx.fillRect(this.x + this.width, this.y + 8, 4, 8);
        }

        ctx.restore();
    }

    takeDamage() {
        if (!this.invulnerable) {
            lives--;
            this.invulnerable = true;
            this.invulnerableTime = 2000; // 2 seconds
            updateUI();
            
            if (lives <= 0) {
                gameOver();
            }
        }
    }

    powerUp(type) {
        if (type === 'mushroom') {
            if (this.powerUpState === 'small') {
                this.powerUpState = 'big';
                this.height = 48;
            }
        } else if (type === 'fireFlower') {
            this.powerUpState = 'fire';
        }
    }
}

// Enemy class
class Enemy {
    constructor(x, y, type = 'goomba') {
        this.x = x;
        this.y = y;
        this.width = 24;
        this.height = 24;
        this.velocityX = -1;
        this.velocityY = 0;
        this.type = type;
        this.animationFrame = 0;
        this.animationSpeed = 0.1;
        this.alive = true;
    }

    update(deltaTime) {
        if (!this.alive) return;

        this.velocityY += 0.8; // Gravity
        this.x += this.velocityX;
        this.y += this.velocityY;

        // Ground collision only
        if (this.y + this.height >= GAME_HEIGHT - 64) {
            this.y = GAME_HEIGHT - 64 - this.height;
            this.velocityY = 0;
        }

        // Animation
        this.animationFrame += this.animationSpeed;
        if (this.animationFrame > 2) this.animationFrame = 0;
    }

    draw() {
        if (!this.alive) return;

        const frame = Math.floor(this.animationFrame);
        
        if (this.type === 'goomba') {
            // Draw Goomba
            ctx.fillStyle = '#8B4513';
            ctx.fillRect(this.x, this.y, this.width, this.height);
            
            // Eyes
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(this.x + 4, this.y + 4, 4, 4);
            ctx.fillRect(this.x + 16, this.y + 4, 4, 4);
            
            // Angry eyebrows
            ctx.fillStyle = '#000000';
            ctx.fillRect(this.x + 2, this.y + 2, 8, 2);
            ctx.fillRect(this.x + 14, this.y + 2, 8, 2);
        } else if (this.type === 'koopa') {
            // Draw Koopa
            ctx.fillStyle = '#228B22';
            ctx.fillRect(this.x, this.y, this.width, this.height);
            
            // Shell pattern
            ctx.fillStyle = '#32CD32';
            ctx.fillRect(this.x + 2, this.y + 2, this.width - 4, this.height - 4);
            
            // Eyes
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(this.x + 6, this.y + 6, 4, 4);
            ctx.fillRect(this.x + 14, this.y + 6, 4, 4);
        }
    }

    die() {
        this.alive = false;
        score += 100;
        updateUI();
        createParticles(this.x + this.width/2, this.y + this.height/2, '#FFD700');
    }
}

// Coin class
class Coin {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 16;
        this.height = 16;
        this.collected = false;
        this.animationFrame = 0;
        this.animationSpeed = 0.2;
    }

    update(deltaTime) {
        if (this.collected) return;
        
        this.animationFrame += this.animationSpeed;
        if (this.animationFrame > 4) this.animationFrame = 0;
    }

    draw() {
        if (this.collected) return;

        const frame = Math.floor(this.animationFrame);
        ctx.fillStyle = '#FFD700';
        ctx.beginPath();
        ctx.arc(this.x + this.width/2, this.y + this.height/2, this.width/2, 0, Math.PI * 2);
        ctx.fill();
        
        // Shine effect
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(this.x + this.width/2 - 2, this.y + this.height/2 - 2, 2, 0, Math.PI * 2);
        ctx.fill();
    }
}

// PowerUp class
class PowerUp {
    constructor(x, y, type = 'mushroom') {
        this.x = x;
        this.y = y;
        this.width = 24;
        this.height = 24;
        this.type = type;
        this.velocityX = 1;
        this.velocityY = 0;
        this.collected = false;
        this.animationFrame = 0;
        this.animationSpeed = 0.1;
    }

    update(deltaTime) {
        if (this.collected) return;

        this.velocityY += 0.8;
        this.x += this.velocityX;
        this.y += this.velocityY;

        // Ground collision only
        if (this.y + this.height >= GAME_HEIGHT - 64) {
            this.y = GAME_HEIGHT - 64 - this.height;
            this.velocityY = 0;
        }

        this.animationFrame += this.animationSpeed;
        if (this.animationFrame > 2) this.animationFrame = 0;
    }

    draw() {
        if (this.collected) return;

        if (this.type === 'mushroom') {
            // Draw Mushroom
            ctx.fillStyle = '#FF69B4';
            ctx.fillRect(this.x, this.y + 8, this.width, this.height - 8);
            
            // Cap
            ctx.fillStyle = '#FF0000';
            ctx.fillRect(this.x, this.y, this.width, 8);
            
            // Spots
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(this.x + 4, this.y + 2, 4, 4);
            ctx.fillRect(this.x + 16, this.y + 2, 4, 4);
        } else if (this.type === 'fireFlower') {
            // Draw Fire Flower
            ctx.fillStyle = '#FF4500';
            ctx.fillRect(this.x + 4, this.y + 4, this.width - 8, this.height - 8);
            
            // Petals
            ctx.fillStyle = '#FF6347';
            ctx.fillRect(this.x, this.y + 8, 4, 8);
            ctx.fillRect(this.x + 20, this.y + 8, 4, 8);
            ctx.fillRect(this.x + 8, this.y, 8, 4);
            ctx.fillRect(this.x + 8, this.y + 20, 8, 4);
        }
    }
}

// Platform class
class Platform {
    constructor(x, y, width, height, type = 'ground') {
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;
        this.type = type;
    }

    draw() {
        if (this.type === 'ground') {
            ctx.fillStyle = '#8B4513';
            ctx.fillRect(this.x, this.y, this.width, this.height);
            
            // Grass on top
            ctx.fillStyle = '#228B22';
            ctx.fillRect(this.x, this.y, this.width, 4);
        } else if (this.type === 'brick') {
            ctx.fillStyle = '#CD853F';
            ctx.fillRect(this.x, this.y, this.width, this.height);
            
            // Brick pattern
            ctx.fillStyle = '#A0522D';
            for (let i = 0; i < this.width; i += 8) {
                for (let j = 0; j < this.height; j += 8) {
                    if ((i + j) % 16 === 0) {
                        ctx.fillRect(this.x + i, this.y + j, 4, 4);
                    }
                }
            }
        }
    }
}

// Particle system
class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.velocityX = (Math.random() - 0.5) * 10;
        this.velocityY = (Math.random() - 0.5) * 10;
        this.color = color;
        this.life = 1;
        this.decay = 0.02;
    }

    update() {
        this.x += this.velocityX;
        this.y += this.velocityY;
        this.velocityY += 0.5; // Gravity
        this.life -= this.decay;
    }

    draw() {
        ctx.save();
        ctx.globalAlpha = this.life;
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y, 4, 4);
        ctx.restore();
    }
}

// Background layers
class BackgroundLayer {
    constructor(y, speed, color) {
        this.y = y;
        this.speed = speed;
        this.color = color;
        this.clouds = [];
        
        // Generate random clouds
        for (let i = 0; i < 5; i++) {
            this.clouds.push({
                x: Math.random() * GAME_WIDTH,
                y: Math.random() * 100,
                size: Math.random() * 30 + 20
            });
        }
    }

    update(cameraX) {
        this.clouds.forEach(cloud => {
            cloud.x -= this.speed;
            if (cloud.x + cloud.size < 0) {
                cloud.x = GAME_WIDTH + cloud.size;
                cloud.y = Math.random() * 100;
            }
        });
    }

    draw() {
        // Sky gradient
        const gradient = ctx.createLinearGradient(0, 0, 0, this.y + 200);
        gradient.addColorStop(0, this.color);
        gradient.addColorStop(1, '#98FB98');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, GAME_WIDTH, this.y + 200);
        
        // Clouds
        ctx.fillStyle = '#FFFFFF';
        this.clouds.forEach(cloud => {
            ctx.beginPath();
            ctx.arc(cloud.x, cloud.y, cloud.size, 0, Math.PI * 2);
            ctx.fill();
        });
    }
}

// Game functions
function createParticles(x, y, color) {
    for (let i = 0; i < 10; i++) {
        particles.push(new Particle(x, y, color));
    }
}

function updateUI() {
    document.getElementById('score').textContent = score.toString().padStart(6, '0');
    document.getElementById('coins').textContent = coins;
    document.getElementById('lives').textContent = lives;
    document.getElementById('level').textContent = level;
}

function checkCollision(rect1, rect2) {
    return rect1.x < rect2.x + rect2.width &&
           rect1.x + rect1.width > rect2.x &&
           rect1.y < rect2.y + rect2.height &&
           rect1.y + rect1.height > rect2.y;
}

function generateLevelContent() {
    const currentPlayerX = player.x;
    const distanceToGenerate = 500; // Generate new content 500 pixels ahead

    // Generate content ahead of player
    if (currentPlayerX > lastGeneratedX + distanceToGenerate) {
        lastGeneratedX = currentPlayerX;

        // Add new platforms
        for (let i = 0; i < 5; i++) {
            const x = currentPlayerX + i * 150;
            const y = GAME_HEIGHT - 200 - (i % 3) * 50;
            platforms.push(new Platform(x, y, 100, 32, 'brick'));
        }

        // Add new enemies
        for (let i = 0; i < 5; i++) {
            const x = currentPlayerX + i * 200;
            const enemyType = i % 2 === 0 ? 'goomba' : 'koopa';
            enemies.push(new Enemy(x, GAME_HEIGHT - 88, enemyType));
        }

        // Add new coins
        for (let i = 0; i < 10; i++) {
            const x = currentPlayerX + i * 60;
            const y = GAME_HEIGHT - 120 - (i % 3) * 20;
            coins_array.push(new Coin(x, y));
        }

        // Add new power-ups
        for (let i = 0; i < 3; i++) {
            const x = currentPlayerX + i * 300;
            const powerUpType = i % 2 === 0 ? 'mushroom' : 'fireFlower';
            powerUps.push(new PowerUp(x, GAME_HEIGHT - 88, powerUpType));
        }
    }

    // Generate content behind player (for left movement)
    if (currentPlayerX < lastGeneratedX - distanceToGenerate) {
        lastGeneratedX = currentPlayerX;

        // Add platforms behind player
        for (let i = 0; i < 5; i++) {
            const x = currentPlayerX - i * 150;
            const y = GAME_HEIGHT - 200 - (i % 3) * 50;
            platforms.push(new Platform(x, y, 100, 32, 'brick'));
        }

        // Add enemies behind player
        for (let i = 0; i < 5; i++) {
            const x = currentPlayerX - i * 200;
            const enemyType = i % 2 === 0 ? 'goomba' : 'koopa';
            enemies.push(new Enemy(x, GAME_HEIGHT - 88, enemyType));
        }

        // Add coins behind player
        for (let i = 0; i < 10; i++) {
            const x = currentPlayerX - i * 60;
            const y = GAME_HEIGHT - 120 - (i % 3) * 20;
            coins_array.push(new Coin(x, y));
        }

        // Add power-ups behind player
        for (let i = 0; i < 3; i++) {
            const x = currentPlayerX - i * 300;
            const powerUpType = i % 2 === 0 ? 'mushroom' : 'fireFlower';
            powerUps.push(new PowerUp(x, GAME_HEIGHT - 88, powerUpType));
        }
    }

    // Clean up objects far behind the player
    cleanupOldObjects();
}

function cleanupOldObjects() {
    const cleanupDistance = 2000; // Increased distance to prevent objects from disappearing too quickly
    
    // Clean up platforms
    platforms = platforms.filter(platform => 
        platform.x + platform.width > player.x - cleanupDistance &&
        platform.x < player.x + cleanupDistance
    );
    
    // Clean up enemies
    enemies = enemies.filter(enemy => 
        enemy.x + enemy.width > player.x - cleanupDistance &&
        enemy.x < player.x + cleanupDistance
    );
    
    // Clean up coins
    coins_array = coins_array.filter(coin => 
        coin.x + coin.width > player.x - cleanupDistance &&
        coin.x < player.x + cleanupDistance
    );
    
    // Clean up power-ups
    powerUps = powerUps.filter(powerUp => 
        powerUp.x + powerUp.width > player.x - cleanupDistance &&
        powerUp.x < player.x + cleanupDistance
    );
    
    // Clean up particles
    particles = particles.filter(particle => 
        particle.x > player.x - cleanupDistance &&
        particle.x < player.x + cleanupDistance
    );
}

function createLevel() {
    // Clear existing objects
    enemies = [];
    coins_array = [];
    powerUps = [];
    platforms = [];
    backgroundLayers = [];
    particles = [];
    
    // Reset level generation
    lastGeneratedX = 0;

    // Create background layers
    backgroundLayers.push(new BackgroundLayer(200, 0.5, '#87CEEB'));
    backgroundLayers.push(new BackgroundLayer(300, 1, '#98FB98'));

    // Create initial ground platform (extends far to the right)
    platforms.push(new Platform(0, GAME_HEIGHT - 64, 2000, 64, 'ground'));

    // Create initial floating platforms
    for (let i = 0; i < 10; i++) {
        const x = 200 + i * 150;
        const y = GAME_HEIGHT - 200 - (i % 3) * 50;
        platforms.push(new Platform(x, y, 100, 32, 'brick'));
    }

    // Create initial enemies
    for (let i = 0; i < 8; i++) {
        const x = 300 + i * 200;
        const enemyType = i % 2 === 0 ? 'goomba' : 'koopa';
        enemies.push(new Enemy(x, GAME_HEIGHT - 88, enemyType));
    }

    // Create initial coins
    for (let i = 0; i < 20; i++) {
        const x = 100 + i * 60;
        const y = GAME_HEIGHT - 120 - (i % 3) * 20;
        coins_array.push(new Coin(x, y));
    }

    // Create initial power-ups
    for (let i = 0; i < 4; i++) {
        const x = 400 + i * 300;
        const powerUpType = i % 2 === 0 ? 'mushroom' : 'fireFlower';
        powerUps.push(new PowerUp(x, GAME_HEIGHT - 88, powerUpType));
    }
}

function gameLoop(currentTime) {
    const deltaTime = currentTime - lastTime;
    lastTime = currentTime;

    if (gameState === 'playing') {
        // Update game objects
        player.update(deltaTime);
        
        enemies.forEach(enemy => enemy.update(deltaTime));
        coins_array.forEach(coin => coin.update(deltaTime));
        powerUps.forEach(powerUp => powerUp.update(deltaTime));
        backgroundLayers.forEach(layer => layer.update(player.x));
        
        // Update particles
        particles = particles.filter(particle => {
            particle.update();
            return particle.life > 0;
        });

        // Check collisions
        checkCollisions();
    }

    // Draw everything
    draw();

    requestAnimationFrame(gameLoop);
}

function checkCollisions() {
    // Player vs Enemies
    enemies.forEach(enemy => {
        if (enemy.alive && checkCollision(player, enemy)) {
            if (player.velocityY > 0 && player.y < enemy.y) {
                // Player jumped on enemy
                enemy.die();
                player.velocityY = -10; // Bounce
                score += 100;
                updateUI();
            } else {
                // Player hit enemy
                player.takeDamage();
            }
        }
    });

    // Player vs Coins
    coins_array.forEach(coin => {
        if (!coin.collected && checkCollision(player, coin)) {
            coin.collected = true;
            coins++;
            score += 50;
            updateUI();
            createParticles(coin.x + coin.width/2, coin.y + coin.height/2, '#FFD700');
        }
    });

    // Player vs PowerUps
    powerUps.forEach(powerUp => {
        if (!powerUp.collected && checkCollision(player, powerUp)) {
            powerUp.collected = true;
            player.powerUp(powerUp.type);
            score += 200;
            updateUI();
            createParticles(powerUp.x + powerUp.width/2, powerUp.y + powerUp.height/2, '#FF69B4');
        }
    });

    // Player vs Platforms
    platforms.forEach(platform => {
        if (checkCollision(player, platform)) {
            if (player.velocityY > 0 && player.y < platform.y) {
                // Landing on platform
                player.y = platform.y - player.height;
                player.velocityY = 0;
                player.onGround = true;
                player.isJumping = false;
            }
        }
    });
}

function draw() {
    // Clear canvas
    ctx.fillStyle = COLORS.sky;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Simple camera that always follows the player
    let cameraX = 0;
    if (player) {
        cameraX = player.x - GAME_WIDTH / 2;
    }

    // Save context for camera transformation
    ctx.save();
    ctx.translate(-cameraX, 0);

    // Draw background layers
    backgroundLayers.forEach(layer => layer.draw());

    // Draw platforms
    platforms.forEach(platform => platform.draw());

    // Draw game objects
    coins_array.forEach(coin => coin.draw());
    powerUps.forEach(powerUp => powerUp.draw());
    enemies.forEach(enemy => enemy.draw());
    if (player) player.draw();

    // Draw particles
    particles.forEach(particle => particle.draw());

    // Restore context
    ctx.restore();

    // Draw UI elements (not affected by camera)
    if (gameState === 'paused') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '48px "Press Start 2P"';
        ctx.textAlign = 'center';
        ctx.fillText('PAUSED', GAME_WIDTH / 2, GAME_HEIGHT / 2);
    }
}

function startGame() {
    gameState = 'playing';
    score = 0;
    coins = 0;
    lives = 3;
    level = '1-1';
    
    player = new Player(50, GAME_HEIGHT - 100);
    createLevel();
    updateUI();
    
    overlay.classList.add('hidden');
}

function gameOver() {
    gameState = 'gameOver';
    overlay.classList.remove('hidden');
    document.getElementById('overlayTitle').textContent = 'GAME OVER';
    document.getElementById('overlayMessage').textContent = `Final Score: ${score}`;
    startButton.textContent = 'PLAY AGAIN';
}

function pauseGame() {
    if (gameState === 'playing') {
        gameState = 'paused';
    } else if (gameState === 'paused') {
        gameState = 'playing';
    }
}

// Wait for DOM to be loaded before initializing
document.addEventListener('DOMContentLoaded', function() {
    console.log('Super Mighty Cube - Game Initialized!');
    
    // Event listeners
    startButton.addEventListener('click', startGame);

    // Simple and reliable key handling
    document.addEventListener('keydown', (e) => {
        // Prevent default behavior for game keys
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) {
            e.preventDefault();
        }
        
        // Store key state
        keys[e.key] = true;
        
        // Game controls
        if (e.key === 'p' || e.key === 'P') {
            pauseGame();
        }
        
        if (e.key === 'r' || e.key === 'R') {
            if (gameState === 'gameOver') {
                startGame();
            }
        }
        
        if (e.key === ' ' && gameState === 'menu') {
            startGame();
        }
    });

    document.addEventListener('keyup', (e) => {
        // Clear key state
        keys[e.key] = false;
    });

    // Initialize game
    updateUI();
    requestAnimationFrame(gameLoop);
}); 