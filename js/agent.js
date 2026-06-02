// js/agent.js
import { NeuralNetwork } from './nn.js';

export class Particle {
    constructor(x, y, vx, vy, color, size, maxLife) {
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy;
        this.color = color;
        this.size = size;
        this.maxLife = maxLife;
        this.life = maxLife;
    }

    update(dt = 1) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.life -= dt;
        this.size = Math.max(0.1, this.size * 0.95);
    }

    draw(ctx) {
        ctx.save();
        ctx.fillStyle = this.color;
        ctx.globalAlpha = this.life / this.maxLife;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

export class Agent {
    constructor(x, y, brain = null, type = 'drone') {
        this.startX = x;
        this.startY = y;
        this.x = x;
        this.y = y;
        this.vx = 0;
        this.vy = 0;
        this.speed = 0;
        this.angle = -Math.PI / 2; // Pointing upwards initially
        
        // Size boundary radius
        this.radius = 12;

        this.type = type; // 'drone', 'car', 'spaceship', 'ant'
        this.alive = true;
        this.isElite = false;
        
        // Neural network parameters: 7 inputs, 8 hidden, 2 outputs
        this.inputSize = 7;
        this.hiddenSize = 8;
        this.outputSize = 2;
        this.brain = brain || new NeuralNetwork(this.inputSize, this.hiddenSize, this.outputSize);

        // Sensors
        this.sensorCount = 5;
        this.sensorRange = 250;
        this.sensorAngles = [
            -Math.PI / 3,  // -60 deg
            -Math.PI / 6,  // -30 deg
            0,             // 0 deg (straight)
            Math.PI / 6,   // 30 deg
            Math.PI / 3    // 60 deg
        ];
        this.sensorReadings = new Array(this.sensorCount).fill(1.0); // 1 = clear, 0 = collision

        // Evolution / Fitness tracking
        this.fitness = 0;
        this.timeAlive = 0;
        this.targetsReached = 0;
        this.minDistanceToTarget = Infinity;

        // Visuals
        this.trail = [];
        this.trailMaxLength = 20;
        this.propellerAngle = 0; // For drone animation
        this.walkCycle = 0;      // For ant animation
        this.particles = [];
        this.color = this.getRandomColor();
        this.glowColor = this.color.replace(')', ', 0.4)').replace('rgb', 'rgba');
    }

    getRandomColor() {
        // Aesthetic HSL values for unique colors per agent
        const h = Math.floor(Math.random() * 360);
        return `hsl(${h}, 85%, 60%)`;
    }

    reset(x, y) {
        this.x = x;
        this.y = y;
        this.vx = 0;
        this.vy = 0;
        this.speed = 0;
        this.angle = -Math.PI / 2;
        this.alive = true;
        this.fitness = 0;
        this.timeAlive = 0;
        this.targetsReached = 0;
        this.minDistanceToTarget = Infinity;
        this.trail = [];
        this.particles = [];
    }

    update(obstacles, target, canvasWidth, canvasHeight, dt = 1) {
        if (!this.alive) {
            // Update remaining crash particles
            this.particles.forEach(p => p.update(dt));
            this.particles = this.particles.filter(p => p.life > 0);
            return;
        }

        this.timeAlive += dt;

        // 1. Cast sensors to get distances
        this.castSensors(obstacles, canvasWidth, canvasHeight);

        // 2. Calculate inputs for Neural Network
        const dx = target.x - this.x;
        const dy = target.y - this.y;
        const distToTarget = Math.hypot(dx, dy);

        // Track minimum distance for fitness
        if (distToTarget < this.minDistanceToTarget) {
            this.minDistanceToTarget = distToTarget;
        }

        // Check if reached target
        if (distToTarget < (target.radius + this.radius)) {
            this.targetsReached++;
            this.spawnCelebrationParticles(target);
            // Reset position to starting position to allow scoring multiple targets
            this.x = this.startX;
            this.y = this.startY;
            this.speed = 0;
            this.vx = 0;
            this.vy = 0;
            this.angle = -Math.PI / 2;
            this.minDistanceToTarget = Infinity;
            return;
        }

        // Relative angle to target
        const targetAngle = Math.atan2(dy, dx);
        let relAngle = targetAngle - this.angle;
        // Normalize angle to [-PI, PI]
        while (relAngle < -Math.PI) relAngle += Math.PI * 2;
        while (relAngle > Math.PI) relAngle -= Math.PI * 2;
        const normAngle = relAngle / Math.PI; // -1 to 1

        // Normalize distance: 0 close, 1 far (capped at 800px)
        const normDist = Math.min(1.0, distToTarget / 800);

        // Prepare input array: 5 sensor readings + normalized angle + normalized distance
        const inputs = [...this.sensorReadings, normAngle, normDist];

        // 3. Feedforward brain to get outputs
        const outputs = this.brain.predict(inputs);
        
        // Output 1: Steer offset (-1 to 1 after tanh)
        const steer = outputs[0]; 
        // Output 2: Thrust/throttle (-1 to 1 after tanh, map to [0, 1])
        const throttle = (outputs[1] + 1) / 2;

        // 4. Update Physics
        const maxTurnSpeed = 0.08; // Radians per frame
        const maxAcceleration = 0.3;
        const drag = 0.95; // Velocity friction
        const maxSpeed = 5;

        // Apply turning
        this.angle += steer * maxTurnSpeed * dt;

        // Apply acceleration in forward direction
        this.speed = this.speed * drag + throttle * maxAcceleration * dt;
        this.speed = Math.max(-maxSpeed / 3, Math.min(maxSpeed, this.speed));

        this.vx = Math.cos(this.angle) * this.speed;
        this.vy = Math.sin(this.angle) * this.speed;

        this.x += this.vx * dt;
        this.y += this.vy * dt;

        // Update trail path
        if (Math.floor(this.timeAlive) % 2 === 0) {
            this.trail.push({ x: this.x, y: this.y });
            if (this.trail.length > this.trailMaxLength) {
                this.trail.shift();
            }
        }

        // Propeller & walking animations
        this.propellerAngle += 0.5 * (1 + this.speed) * dt;
        this.walkCycle += 0.2 * this.speed * dt;

        // Spawn thruster particles based on throttle
        if (throttle > 0.2 && Math.random() < 0.4) {
            this.spawnThrusterParticles();
        }

        // Update active thruster particles
        this.particles.forEach(p => p.update(dt));
        this.particles = this.particles.filter(p => p.life > 0);

        // 5. Collision detection
        if (this.checkCollision(obstacles, canvasWidth, canvasHeight)) {
            this.alive = false;
            this.spawnExplosionParticles();
            // Calculate final fitness upon death
            this.calculateFitness(target);
        }
    }

    // Cast 5 sensor rays to detect distances to obstacles and borders
    castSensors(obstacles, canvasWidth, canvasHeight) {
        for (let i = 0; i < this.sensorCount; i++) {
            const rayAngle = this.angle + this.sensorAngles[i];
            const rayDir = { x: Math.cos(rayAngle), y: Math.sin(rayAngle) };
            const rayStart = { x: this.x, y: this.y };

            let minDistance = this.sensorRange;

            // Check intersection with screen borders
            // Left border (x = 0)
            if (rayDir.x < 0) {
                const t = -rayStart.x / rayDir.x;
                if (t >= 0 && t < minDistance) minDistance = t;
            }
            // Right border (x = canvasWidth)
            if (rayDir.x > 0) {
                const t = (canvasWidth - rayStart.x) / rayDir.x;
                if (t >= 0 && t < minDistance) minDistance = t;
            }
            // Top border (y = 0)
            if (rayDir.y < 0) {
                const t = -rayStart.y / rayDir.y;
                if (t >= 0 && t < minDistance) minDistance = t;
            }
            // Bottom border (y = canvasHeight)
            if (rayDir.y > 0) {
                const t = (canvasHeight - rayStart.y) / rayDir.y;
                if (t >= 0 && t < minDistance) minDistance = t;
            }

            // Check intersections with all obstacles
            for (const obstacle of obstacles) {
                const dist = obstacle.getRayIntersection(rayStart, rayDir);
                if (dist !== null && dist >= 0 && dist < minDistance) {
                    minDistance = dist;
                }
            }

            // Normalize reading: 0 means right next to object, 1 means clear path (at max sensor range)
            this.sensorReadings[i] = minDistance / this.sensorRange;
        }
    }

    // Collision check against screen boundaries and obstacles
    checkCollision(obstacles, canvasWidth, canvasHeight) {
        // Boundary collision
        if (this.x - this.radius < 0 || this.x + this.radius > canvasWidth ||
            this.y - this.radius < 0 || this.y + this.radius > canvasHeight) {
            return true;
        }

        // Obstacle collision
        for (const obstacle of obstacles) {
            if (obstacle.containsPoint(this.x, this.y, this.radius)) {
                return true;
            }
        }

        return false;
    }

    // Fitness evaluation
    calculateFitness(target) {
        // 1. Base time survived reward
        const survivalReward = this.timeAlive * 0.15;

        // 2. Closeness to target reward
        // If minDistanceToTarget is 0 (reached), it is already handled.
        // We reward them for closing the gap
        const startDist = Math.hypot(target.x - this.startX, target.y - this.startY);
        const distanceProgress = Math.max(0, startDist - this.minDistanceToTarget);
        const progressReward = distanceProgress * 1.5;

        // Extra closeness reward
        const closenessReward = 500 / (this.minDistanceToTarget + 10);

        // 3. Targets reached multiplier
        const targetReward = this.targetsReached * 5000;

        // Penalty for dying immediately
        const lifePenalty = this.timeAlive < 60 ? -100 : 0;

        this.fitness = Math.max(0.1, survivalReward + progressReward + closenessReward + targetReward + lifePenalty);
    }

    // Render the agent
    draw(ctx, drawSensors = false) {
        // Draw sensors if requested and agent is alive
        if (this.alive && drawSensors) {
            this.drawSensors(ctx);
        }

        // Draw trail/path
        if (this.trail.length > 1) {
            ctx.save();
            ctx.beginPath();
            ctx.strokeStyle = this.isElite ? 'rgba(0, 255, 235, 0.15)' : this.glowColor.replace('0.4', '0.05');
            ctx.lineWidth = 2;
            ctx.moveTo(this.trail[0].x, this.trail[0].y);
            for (let i = 1; i < this.trail.length; i++) {
                ctx.lineTo(this.trail[i].x, this.trail[i].y);
            }
            ctx.stroke();
            ctx.restore();
        }

        // Draw particles
        this.particles.forEach(p => p.draw(ctx));

        if (!this.alive) return;

        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);

        // Styling differences for elite agents (golden/neon cyan glow border)
        if (this.isElite) {
            ctx.shadowBlur = 18;
            ctx.shadowColor = 'rgba(0, 255, 235, 1)';
        } else {
            ctx.shadowBlur = 8;
            ctx.shadowColor = this.glowColor;
        }

        // Render target styling based on agent type
        ctx.fillStyle = this.isElite ? '#00ffeb' : this.color;
        ctx.strokeStyle = this.isElite ? '#fff' : '#000';
        ctx.lineWidth = 1.5;

        switch (this.type) {
            case 'drone':
                this.drawDrone(ctx);
                break;
            case 'car':
                this.drawCar(ctx);
                break;
            case 'spaceship':
                this.drawSpaceship(ctx);
                break;
            case 'ant':
                this.drawAnt(ctx);
                break;
        }

        ctx.restore();
    }

    drawSensors(ctx) {
        ctx.save();
        for (let i = 0; i < this.sensorCount; i++) {
            const angle = this.angle + this.sensorAngles[i];
            const length = this.sensorReadings[i] * this.sensorRange;
            
            // Fade reading: green when clear, red when close to wall
            const reading = this.sensorReadings[i];
            const r = Math.floor((1 - reading) * 255);
            const g = Math.floor(reading * 180);
            ctx.strokeStyle = `rgba(${r}, ${g}, 100, ${this.isElite ? 0.3 : 0.15})`;
            ctx.lineWidth = this.isElite ? 1.5 : 1;

            ctx.beginPath();
            ctx.moveTo(this.x, this.y);
            ctx.lineTo(
                this.x + Math.cos(angle) * length,
                this.y + Math.sin(angle) * length
            );
            ctx.stroke();

            // Draw a small dot at intersection point
            if (reading < 0.99) {
                ctx.fillStyle = `rgba(${r}, ${g}, 100, 0.6)`;
                ctx.beginPath();
                ctx.arc(
                    this.x + Math.cos(angle) * length,
                    this.y + Math.sin(angle) * length,
                    3,
                    0,
                    Math.PI * 2
                );
                ctx.fill();
            }
        }
        ctx.restore();
    }

    drawDrone(ctx) {
        // Central body
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Arm structures (X shape)
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = ctx.fillStyle;
        ctx.beginPath();
        ctx.moveTo(-7, -7);
        ctx.lineTo(7, 7);
        ctx.moveTo(-7, 7);
        ctx.lineTo(7, -7);
        ctx.stroke();

        // 4 Propeller motors/holders
        ctx.fillStyle = '#1e293b';
        ctx.lineWidth = 1;
        const motorOffsets = [
            { x: -7, y: -7 },
            { x: 7, y: -7 },
            { x: -7, y: 7 },
            { x: 7, y: 7 }
        ];

        motorOffsets.forEach(offset => {
            ctx.beginPath();
            ctx.arc(offset.x, offset.y, 2.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Draw spinning blades
            ctx.save();
            ctx.translate(offset.x, offset.y);
            ctx.rotate(this.propellerAngle);
            ctx.strokeStyle = this.isElite ? '#00ffeb' : '#fff';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(-6, 0);
            ctx.lineTo(6, 0);
            ctx.stroke();
            ctx.restore();
        });

        // Direction Indicator (front nose light)
        ctx.fillStyle = this.isElite ? '#fff' : '#00ffff';
        ctx.beginPath();
        ctx.arc(7, 0, 2, 0, Math.PI * 2);
        ctx.fill();
    }

    drawCar(ctx) {
        // Car chassis
        ctx.beginPath();
        ctx.roundRect(-10, -6, 20, 12, 2);
        ctx.fill();
        ctx.stroke();

        // Cockpit/window
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.roundRect(-4, -4, 9, 8, 1);
        ctx.fill();

        // Tires
        ctx.fillStyle = '#000';
        const tires = [
            { x: -7, y: -7 },
            { x: 5, y: -7 },
            { x: -7, y: 6 },
            { x: 5, y: 6 }
        ];
        tires.forEach(t => {
            ctx.fillRect(t.x, t.y, 4, 2);
        });

        // Headlights (glowing cones extending forward)
        ctx.fillStyle = 'rgba(253, 224, 71, 0.15)'; // light yellow
        ctx.beginPath();
        ctx.moveTo(10, -4);
        ctx.lineTo(25, -12);
        ctx.lineTo(25, 12);
        ctx.lineTo(10, 4);
        ctx.fill();
    }

    drawSpaceship(ctx) {
        // Sleek triangular body
        ctx.beginPath();
        ctx.moveTo(12, 0);       // Nose
        ctx.lineTo(-8, -8);     // Bottom-left wing
        ctx.lineTo(-4, 0);      // Core inner bend
        ctx.lineTo(-8, 8);      // Bottom-right wing
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Cockpit glass
        ctx.fillStyle = '#00ffff';
        ctx.beginPath();
        ctx.moveTo(4, 0);
        ctx.lineTo(-2, -3);
        ctx.lineTo(-2, 3);
        ctx.closePath();
        ctx.fill();
    }

    drawAnt(ctx) {
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#000';

        // Ant legs (walking animation based on speed)
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 1.5;
        
        // Draw 6 legs
        const offsets = [-6, 0, 6];
        offsets.forEach((offset, idx) => {
            const swing = Math.sin(this.walkCycle + idx * Math.PI / 3) * 6;
            // Left leg
            ctx.beginPath();
            ctx.moveTo(offset, 0);
            ctx.lineTo(offset - 2, -5 + swing);
            ctx.stroke();
            // Right leg
            ctx.beginPath();
            ctx.moveTo(offset, 0);
            ctx.lineTo(offset - 2, 5 - swing);
            ctx.stroke();
        });

        ctx.fillStyle = this.isElite ? '#00ffeb' : this.color;
        // Abdomen (back)
        ctx.beginPath();
        ctx.arc(-7, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Thorax (middle)
        ctx.beginPath();
        ctx.arc(0, 0, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Head (front)
        ctx.beginPath();
        ctx.arc(6, 0, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Antennae
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(8.5, -2);
        ctx.lineTo(12, -4);
        ctx.moveTo(8.5, 2);
        ctx.lineTo(12, 4);
        ctx.stroke();
    }

    // Particle effect triggers
    spawnThrusterParticles() {
        const backX = this.x - Math.cos(this.angle) * this.radius;
        const backY = this.y - Math.sin(this.angle) * this.radius;
        const angleDev = (Math.random() - 0.5) * 0.5;
        const speed = -(1 + Math.random() * 2);
        const vx = Math.cos(this.angle + angleDev) * speed + this.vx * 0.2;
        const vy = Math.sin(this.angle + angleDev) * speed + this.vy * 0.2;

        const particleColor = this.isElite ? 'rgba(0, 255, 235, 0.7)' : this.glowColor.replace('0.4', '0.7');
        this.particles.push(new Particle(
            backX, backY, 
            vx, vy, 
            particleColor, 
            2 + Math.random() * 2, 
            15 + Math.random() * 15
        ));
    }

    spawnExplosionParticles() {
        const count = 25;
        const colors = [this.color, '#ff4757', '#ffa502', '#ffffff'];
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 1 + Math.random() * 4;
            const vx = Math.cos(angle) * speed;
            const vy = Math.sin(angle) * speed;
            const color = colors[Math.floor(Math.random() * colors.length)];
            const size = 3 + Math.random() * 4;
            const maxLife = 20 + Math.random() * 25;
            this.particles.push(new Particle(this.x, this.y, vx, vy, color, size, maxLife));
        }
    }

    spawnCelebrationParticles(target) {
        const count = 40;
        const colors = ['#00ffcc', '#00ffff', '#ffff00', '#ff00ff', '#ffffff'];
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 2 + Math.random() * 5;
            const vx = Math.cos(angle) * speed;
            const vy = Math.sin(angle) * speed;
            const color = colors[Math.floor(Math.random() * colors.length)];
            const size = 2 + Math.random() * 3;
            const maxLife = 30 + Math.random() * 30;
            this.particles.push(new Particle(target.x, target.y, vx, vy, color, size, maxLife));
        }
    }
}
