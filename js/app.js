// js/app.js
import { Agent } from './agent.js';
import { Obstacle } from './obstacle.js';
import { GeneticAlgorithm } from './ga.js';
import { EvolutionChart } from './chart.js';

class Simulator {
    constructor() {
        // Canvases
        this.simCanvas = document.getElementById('sim-canvas');
        this.simCtx = this.simCanvas.getContext('2d');
        this.nnCanvas = document.getElementById('nn-canvas');
        this.nnCtx = this.nnCanvas.getContext('2d');
        
        // Logical Dimensions for Simulator Arena
        this.simWidth = 800;
        this.simHeight = 550;
        this.simCanvas.width = this.simWidth;
        this.simCanvas.height = this.simHeight;

        // Simulator State
        this.isPlaying = true;
        this.simSpeed = 1;
        this.generation = 1;
        this.agentType = 'drone';
        this.selectedPreset = 'maze';
        this.drawTool = 'circle'; // 'circle', 'rect', 'dynamic'
        
        // GA Parameters
        this.populationSize = 50;
        this.mutationRate = 0.08;
        this.elitismRate = 0.10;
        this.sensorRange = 250;
        this.speedLimit = 5.0;

        // Path / Node Configuration
        this.spawnPoint = { x: 80, y: 275 };
        this.target = { x: 720, y: 275, radius: 16 };
        this.isDraggingTarget = false;

        // Evolution timer (max 30 seconds at 60fps = 1800 ticks)
        this.generationTick = 0;
        this.maxGenerationTicks = 1800;

        // Elements
        this.agents = [];
        this.obstacles = [];
        this.ga = new GeneticAlgorithm(this.elitismRate, this.mutationRate, 0.1);
        this.chart = new EvolutionChart('chart-canvas');

        // Focused Agent (for NN visualizer)
        this.focusedAgent = null;
        this.bestBrainOfPrevGen = null;

        // Drawing State
        this.isDrawing = false;
        this.drawStart = { x: 0, y: 0 };
        this.drawCurrent = { x: 0, y: 0 };
        this.obstacleIdCounter = 0;

        // Setup
        this.initDOM();
        this.loadPreset();
        this.initPopulation();
        this.setupEvents();
        this.resizeNNCanvas();

        // Start Loop
        this.animate();
    }

    // Initialize UI settings from DOM values
    initDOM() {
        lucide.createIcons();

        // Sync initial UI sliders
        document.getElementById('val-population').innerText = this.populationSize;
        document.getElementById('val-mutation-rate').innerText = Math.round(this.mutationRate * 100) + '%';
        document.getElementById('val-elitism-rate').innerText = Math.round(this.elitismRate * 100) + '%';
        document.getElementById('val-sensor-range').innerText = this.sensorRange + 'px';
        document.getElementById('val-speed-limit').innerText = this.speedLimit + 'px/f';

        // Set status elements
        this.updateStatsUI();
    }

    updateStatsUI() {
        const aliveCount = this.agents.filter(a => a.alive).length;
        document.getElementById('badge-generation').innerText = this.generation;
        document.getElementById('badge-alive').innerText = `${aliveCount} / ${this.agents.length}`;

        // Get max fitness achieved in generation history
        const bestHistory = this.chart.history.length > 0 
            ? Math.max(...this.chart.history.map(h => h.best)) 
            : 0;
        document.getElementById('badge-best-fitness').innerText = bestHistory.toFixed(1);
    }

    // Create population
    initPopulation() {
        this.agents = [];
        for (let i = 0; i < this.populationSize; i++) {
            const agent = new Agent(this.spawnPoint.x, this.spawnPoint.y, null, this.agentType);
            agent.sensorRange = this.sensorRange;
            this.agents.push(agent);
        }
        this.focusedAgent = this.agents[0];
        this.generationTick = 0;
        this.updateStatsUI();
    }

    // Spawn new generation using GA
    evolvePopulation() {
        // Collect stats
        const currentBest = Math.max(...this.agents.map(a => a.fitness));
        const avgFitness = this.agents.reduce((sum, a) => sum + a.fitness, 0) / this.agents.length;

        // Save stats to chart
        this.chart.addData(this.generation, currentBest, avgFitness);

        // Standard GA evolve
        const evolveResult = this.ga.evolve(
            this.agents, 
            Agent, 
            (brain) => {
                const agent = new Agent(this.spawnPoint.x, this.spawnPoint.y, brain, this.agentType);
                agent.sensorRange = this.sensorRange;
                return agent;
            }
        );

        this.agents = evolveResult.nextGeneration;
        this.bestBrainOfPrevGen = evolveResult.stats.bestBrain;

        // Auto-focus on the elite agent (first in nextGen array is the elite clone)
        this.focusedAgent = this.agents[0];

        // Increment Generation
        this.generation++;
        this.generationTick = 0;
        
        this.updateStatsUI();
    }

    // Load presets
    loadPreset() {
        this.obstacles = [];
        this.obstacleIdCounter = 0;

        const makeId = () => this.obstacleIdCounter++;

        switch (this.selectedPreset) {
            case 'empty':
                // Only canvas borders, handled in agent collision
                break;

            case 'maze':
                // Simple modular maze wall layout
                // Wall 1
                this.obstacles.push(new Obstacle(makeId(), 'rect', 240, 0, { width: 40, height: 220 }));
                this.obstacles.push(new Obstacle(makeId(), 'rect', 240, 330, { width: 40, height: 220 }));
                
                // Wall 2 (Center Circle Obstacle to curve around)
                this.obstacles.push(new Obstacle(makeId(), 'circle', 400, 275, { radius: 60 }));

                // Wall 3
                this.obstacles.push(new Obstacle(makeId(), 'rect', 520, 0, { width: 40, height: 220 }));
                this.obstacles.push(new Obstacle(makeId(), 'rect', 520, 330, { width: 40, height: 220 }));
                break;

            case 'moving':
                // Bouncing dynamic obstacles
                this.obstacles.push(new Obstacle(makeId(), 'circle', 220, 150, { 
                    radius: 45, isDynamic: true, vy: 3, vx: 0, minY: 50, maxY: 500 
                }));
                this.obstacles.push(new Obstacle(makeId(), 'circle', 400, 400, { 
                    radius: 50, isDynamic: true, vy: -4, vx: 0, minY: 50, maxY: 500 
                }));
                this.obstacles.push(new Obstacle(makeId(), 'circle', 580, 200, { 
                    radius: 45, isDynamic: true, vy: 2.5, vx: 0, minY: 50, maxY: 500 
                }));
                break;

            case 'cross':
                // Diagonal cross shapes
                this.obstacles.push(new Obstacle(makeId(), 'rect', 380, 80, { width: 40, height: 160 }));
                this.obstacles.push(new Obstacle(makeId(), 'rect', 380, 310, { width: 40, height: 160 }));
                this.obstacles.push(new Obstacle(makeId(), 'rect', 220, 250, { width: 140, height: 40 }));
                this.obstacles.push(new Obstacle(makeId(), 'rect', 440, 250, { width: 140, height: 40 }));
                break;
        }
    }

    // Set up user settings and interface event handlers
    setupEvents() {
        // Speed Multipliers
        const speedButtons = document.querySelectorAll('.btn-speed');
        speedButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                speedButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.simSpeed = parseInt(btn.getAttribute('data-speed'));
            });
        });

        // Play/Pause
        const playPauseBtn = document.getElementById('btn-play-pause');
        const playPauseIcon = playPauseBtn.querySelector('i');
        const playPauseText = document.getElementById('btn-play-text');
        playPauseBtn.addEventListener('click', () => {
            this.isPlaying = !this.isPlaying;
            if (this.isPlaying) {
                playPauseIcon.setAttribute('data-lucide', 'pause');
                playPauseText.innerText = 'Pause';
            } else {
                playPauseIcon.setAttribute('data-lucide', 'play');
                playPauseText.innerText = 'Lanjutkan';
            }
            lucide.createIcons();
        });

        // Next Gen (Force evolve)
        document.getElementById('btn-next-gen').addEventListener('click', () => {
            // Give remaining alive agents a basic fitness evaluation before force-evolving
            this.agents.forEach(agent => {
                if (agent.alive) {
                    agent.calculateFitness(this.target);
                }
            });
            this.evolvePopulation();
        });

        // Reset Simulation
        document.getElementById('btn-reset').addEventListener('click', () => {
            this.generation = 1;
            this.chart.clear();
            this.initPopulation();
            this.loadPreset();
            this.updateStatsUI();
        });

        // Change Agent Type
        document.getElementById('select-agent-type').addEventListener('change', (e) => {
            this.agentType = e.target.value;
            // Force reset positions and configurations of current agents
            this.agents.forEach(agent => {
                agent.type = this.agentType;
                agent.reset(this.spawnPoint.x, this.spawnPoint.y);
            });
            this.updateStatsUI();
        });

        // Change Preset Obstacles
        document.getElementById('select-preset').addEventListener('change', (e) => {
            this.selectedPreset = e.target.value;
            this.loadPreset();
        });

        // Clear Obstacles
        document.getElementById('btn-clear-obstacles').addEventListener('click', () => {
            this.obstacles = [];
            this.obstacleIdCounter = 0;
            document.getElementById('select-preset').value = 'empty';
            this.selectedPreset = 'empty';
        });

        // Relocate Target randomly
        document.getElementById('btn-relocate-target').addEventListener('click', () => {
            this.target.x = 400 + Math.random() * 340; // right side
            this.target.y = 80 + Math.random() * 390;  // padded vertical
        });

        // Drawing tool select
        const toolButtons = document.querySelectorAll('.btn-tool');
        toolButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                toolButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.drawTool = btn.getAttribute('data-tool');
            });
        });

        // Settings Accordion
        const accordionToggle = document.getElementById('settings-toggle');
        const accordionContent = document.getElementById('settings-content');
        const accordionArrow = document.getElementById('settings-arrow');
        accordionToggle.addEventListener('click', () => {
            const isOpen = accordionContent.classList.contains('open');
            if (isOpen) {
                accordionContent.classList.remove('open');
                accordionArrow.style.transform = 'rotate(0deg)';
            } else {
                accordionContent.classList.add('open');
                accordionArrow.style.transform = 'rotate(180deg)';
            }
        });

        // Sliders Listeners
        document.getElementById('slider-population').addEventListener('input', (e) => {
            this.populationSize = parseInt(e.target.value);
            document.getElementById('val-population').innerText = this.populationSize;
        });
        
        document.getElementById('slider-mutation-rate').addEventListener('input', (e) => {
            this.mutationRate = parseFloat(e.target.value);
            this.ga.mutationRate = this.mutationRate;
            document.getElementById('val-mutation-rate').innerText = Math.round(this.mutationRate * 100) + '%';
        });

        document.getElementById('slider-elitism-rate').addEventListener('input', (e) => {
            this.elitismRate = parseFloat(e.target.value);
            this.ga.elitismRate = this.elitismRate;
            document.getElementById('val-elitism-rate').innerText = Math.round(this.elitismRate * 100) + '%';
        });

        document.getElementById('slider-sensor-range').addEventListener('input', (e) => {
            this.sensorRange = parseInt(e.target.value);
            document.getElementById('val-sensor-range').innerText = this.sensorRange + 'px';
            this.agents.forEach(a => a.sensorRange = this.sensorRange);
        });

        document.getElementById('slider-speed-limit').addEventListener('input', (e) => {
            this.speedLimit = parseFloat(e.target.value);
            document.getElementById('val-speed-limit').innerText = this.speedLimit.toFixed(1) + 'px/f';
        });

        // Mouse Drawing Events on Canvas
        this.simCanvas.addEventListener('mousedown', (e) => this.handleMouseDown(e));
        this.simCanvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
        window.addEventListener('mouseup', (e) => this.handleMouseUp(e));

        // Let user select focused drone by clicking it
        this.simCanvas.addEventListener('click', (e) => {
            // If dragging occurred, don't count as select click
            if (this.isDrawing || this.isDraggingTarget) return;

            const coords = this.getCanvasCoords(e);
            // Check if clicked near target to trigger relocation drag
            const distToTarget = Math.hypot(coords.x - this.target.x, coords.y - this.target.y);
            if (distToTarget < this.target.radius + 10) return;

            // Search for closest agent clicked within range
            let closestAgent = null;
            let minDist = 30; // click radius limit
            
            this.agents.forEach(agent => {
                if (agent.alive) {
                    const dist = Math.hypot(coords.x - agent.x, coords.y - agent.y);
                    if (dist < minDist) {
                        minDist = dist;
                        closestAgent = agent;
                    }
                }
            });

            if (closestAgent) {
                this.focusedAgent = closestAgent;
                document.getElementById('selected-agent-label').innerText = `Drone Manual (ID: ${this.agents.indexOf(closestAgent)})`;
            }
        });

        // Watch window resize for NN Canvas
        window.addEventListener('resize', () => {
            this.resizeNNCanvas();
        });
    }

    // Get Mouse Coordinate normalized to simulation space (800x550)
    getCanvasCoords(e) {
        const rect = this.simCanvas.getBoundingClientRect();
        return {
            x: (e.clientX - rect.left) * (this.simWidth / rect.width),
            y: (e.clientY - rect.top) * (this.simHeight / rect.height)
        };
    }

    handleMouseDown(e) {
        const coords = this.getCanvasCoords(e);

        // 1. Check if clicking target to move it
        const distToTarget = Math.hypot(coords.x - this.target.x, coords.y - this.target.y);
        if (distToTarget < this.target.radius + 5) {
            this.isDraggingTarget = true;
            return;
        }

        // 2. Start drawing obstacle
        this.isDrawing = true;
        this.drawStart = coords;
        this.drawCurrent = coords;
    }

    handleMouseMove(e) {
        const coords = this.getCanvasCoords(e);

        if (this.isDraggingTarget) {
            // Constrain target within canvas borders with a margin
            this.target.x = Math.max(50, Math.min(this.simWidth - 50, coords.x));
            this.target.y = Math.max(50, Math.min(this.simHeight - 50, coords.y));
            return;
        }

        if (this.isDrawing) {
            this.drawCurrent = coords;
        }
    }

    handleMouseUp(e) {
        if (this.isDraggingTarget) {
            this.isDraggingTarget = false;
            return;
        }

        if (!this.isDrawing) return;
        this.isDrawing = false;

        const dx = this.drawCurrent.x - this.drawStart.x;
        const dy = this.drawCurrent.y - this.drawStart.y;
        const dist = Math.hypot(dx, dy);

        // Ignore tiny accidental clicks
        if (dist < 5) return;

        const makeId = () => this.obstacleIdCounter++;

        if (this.drawTool === 'circle') {
            const radius = Math.max(10, dist);
            this.obstacles.push(new Obstacle(
                makeId(),
                'circle',
                this.drawStart.x,
                this.drawStart.y,
                { radius }
            ));
        } else if (this.drawTool === 'rect') {
            const width = Math.abs(dx);
            const height = Math.abs(dy);
            const x = Math.min(this.drawStart.x, this.drawCurrent.x);
            const y = Math.min(this.drawStart.y, this.drawCurrent.y);
            
            this.obstacles.push(new Obstacle(
                makeId(),
                'rect',
                x,
                y,
                { width, height }
            ));
        } else if (this.drawTool === 'dynamic') {
            // Spawn dynamic circular obstacle with a random initial velocity vector
            const radius = Math.max(12, dist / 2);
            const vx = (Math.random() - 0.5) * 4;
            const vy = (Math.random() - 0.5) * 4;
            this.obstacles.push(new Obstacle(
                makeId(),
                'circle',
                this.drawStart.x,
                this.drawStart.y,
                { 
                    radius, 
                    isDynamic: true, 
                    vx: vx !== 0 ? vx : 2, 
                    vy: vy !== 0 ? vy : 2 
                }
            ));
        }
    }

    // Neural Network Canvas setup
    resizeNNCanvas() {
        const rect = this.nnCanvas.parentElement.getBoundingClientRect();
        this.nnCanvas.width = rect.width;
        this.nnCanvas.height = rect.height;
    }

    // MAIN PHYSICS ENGINE UPDATE TICK
    update() {
        // Handle obstacle updates (specifically movements for dynamic ones)
        this.obstacles.forEach(obs => {
            obs.update(this.simWidth, this.simHeight);
        });

        let allDead = true;

        // Speed settings apply speed limits dynamically
        this.agents.forEach(agent => {
            if (agent.alive) {
                allDead = false;
                // Run update
                agent.update(this.obstacles, this.target, this.simWidth, this.simHeight);
            }
        });

        // Trigger evolution if all crashed
        if (allDead) {
            this.evolvePopulation();
            return;
        }

        // Increment generation tick limit
        this.generationTick++;
        if (this.generationTick >= this.maxGenerationTicks) {
            // Force evolve if generation runs out of time
            this.agents.forEach(agent => {
                if (agent.alive) {
                    agent.calculateFitness(this.target);
                }
            });
            this.evolvePopulation();
        }

        // Auto-reassign focused agent if selected agent dies
        if (this.focusedAgent && !this.focusedAgent.alive) {
            // Find next alive agent
            const nextAlive = this.agents.find(a => a.alive);
            if (nextAlive) {
                this.focusedAgent = nextAlive;
            } else if (this.agents.length > 0) {
                // If all dead, default back to index 0 (which is elite)
                this.focusedAgent = this.agents[0];
            }
        }
    }

    // MAIN RENDERING LOOP
    draw() {
        const ctx = this.simCtx;
        const w = this.simWidth;
        const h = this.simHeight;

        // Clear Arena
        ctx.clearRect(0, 0, w, h);

        // 1. Draw glowing digital grid background
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.015)';
        ctx.lineWidth = 1;
        const gridSize = 30;
        for (let x = 0; x < w; x += gridSize) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
            ctx.stroke();
        }
        for (let y = 0; y < h; y += gridSize) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
        }
        ctx.restore();

        // 2. Draw Spawn Point
        ctx.save();
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.4)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(this.spawnPoint.x, this.spawnPoint.y, 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(16, 185, 129, 0.05)';
        ctx.fill();
        ctx.restore();

        // 3. Draw Target Point (glowing double circle)
        ctx.save();
        ctx.shadowBlur = 15;
        ctx.shadowColor = '#eab308'; // gold glow
        ctx.fillStyle = '#eab308';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        
        // Pulse animation
        const pulse = 2 * Math.sin(Date.now() * 0.005);
        ctx.beginPath();
        ctx.arc(this.target.x, this.target.y, this.target.radius + pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(this.target.x, this.target.y, this.target.radius - 6, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.stroke();
        ctx.restore();

        // 4. Draw Obstacles
        this.obstacles.forEach(obs => obs.draw(ctx));

        // 5. Draw Obstacle drawing preview (when active click-drag is ongoing)
        if (this.isDrawing) {
            ctx.save();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([5, 5]);

            const dx = this.drawCurrent.x - this.drawStart.x;
            const dy = this.drawCurrent.y - this.drawStart.y;
            const dist = Math.hypot(dx, dy);

            if (this.drawTool === 'circle' || this.drawTool === 'dynamic') {
                ctx.beginPath();
                ctx.arc(this.drawStart.x, this.drawStart.y, dist, 0, Math.PI * 2);
                ctx.stroke();
                ctx.fillStyle = 'rgba(255, 74, 90, 0.1)';
                ctx.fill();
            } else if (this.drawTool === 'rect') {
                const x = Math.min(this.drawStart.x, this.drawCurrent.x);
                const y = Math.min(this.drawStart.y, this.drawCurrent.y);
                const w = Math.abs(dx);
                const h = Math.abs(dy);
                ctx.strokeRect(x, y, w, h);
                ctx.fillStyle = 'rgba(255, 74, 90, 0.1)';
                ctx.fillRect(x, y, w, h);
            }
            ctx.restore();
        }

        // 6. Draw Agents
        // Split agents to draw dead ones (just their particles) and then alive ones
        // Draw normal agents first, then elite agents, and finally draw focused agent sensors last so they overlap on top
        this.agents.forEach(agent => {
            if (!agent.alive) agent.draw(ctx);
        });

        this.agents.forEach(agent => {
            if (agent.alive && !agent.isElite && agent !== this.focusedAgent) {
                agent.draw(ctx, false);
            }
        });

        this.agents.forEach(agent => {
            if (agent.alive && agent.isElite && agent !== this.focusedAgent) {
                agent.draw(ctx, false);
            }
        });

        // Focused agent is drawn on top with ray sensors
        if (this.focusedAgent && this.focusedAgent.alive) {
            this.focusedAgent.draw(ctx, true);

            // Draw a tiny visual indicator circle surrounding the selected drone
            ctx.save();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1;
            ctx.setLineDash([2, 2]);
            ctx.beginPath();
            ctx.arc(this.focusedAgent.x, this.focusedAgent.y, this.focusedAgent.radius + 6, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        // 7. Update UI status bar
        const progressPercentage = (this.generationTick / this.maxGenerationTicks) * 100;
        document.getElementById('generation-progress').style.width = `${progressPercentage}%`;
        
        this.updateStatsUI();
        this.drawNNVisualizer();
    }

    // DRAW NEURAL NETWORK ACTIVATION DIAGRAM
    drawNNVisualizer() {
        if (!this.focusedAgent || !this.focusedAgent.alive) {
            // If focused agent died, try using the saved best brain from previous generation, or first index
            if (this.agents.length > 0) {
                this.focusedAgent = this.agents[0];
            } else {
                return;
            }
        }

        const ctx = this.nnCtx;
        const w = this.nnCanvas.width;
        const h = this.nnCanvas.height;
        ctx.clearRect(0, 0, w, h);

        const brain = this.focusedAgent.brain;

        // Perform mock prediction check to grab real-time node activations
        // Re-read sensors values or grab from active readings
        const dx = this.target.x - this.focusedAgent.x;
        const dy = this.target.y - this.focusedAgent.y;
        const dist = Math.hypot(dx, dy);
        const targetAngle = Math.atan2(dy, dx);
        let relAngle = targetAngle - this.focusedAgent.angle;
        while (relAngle < -Math.PI) relAngle += Math.PI * 2;
        while (relAngle > Math.PI) relAngle -= Math.PI * 2;

        const inputs = [...this.focusedAgent.sensorReadings, relAngle / Math.PI, Math.min(1.0, dist / 800)];
        const activations = brain.predict(inputs, true); // returns {inputs, hidden, outputs}

        // Layer coordinates layout mapping
        const nodeRadius = 6;
        const layerX = [30, w / 2, w - 30]; // 3 layers X coords
        
        // Generate Y coords for each layer
        const getYCoords = (nodeCount) => {
            const coords = [];
            const spacing = (h - 20) / (nodeCount - 1 || 1);
            for (let i = 0; i < nodeCount; i++) {
                coords.push(10 + i * spacing);
            }
            return coords;
        };

        const inputY = getYCoords(brain.inputSize);
        const hiddenY = getYCoords(brain.hiddenSize);
        const outputY = getYCoords(brain.outputSize);

        // 1. Draw connections (Weights)
        // Connections Input -> Hidden
        for (let i = 0; i < brain.inputSize; i++) {
            for (let j = 0; j < brain.hiddenSize; j++) {
                const wValue = brain.weightsInputHidden[i][j];
                const activeVal = activations.inputs[i]; // input activation

                ctx.beginPath();
                ctx.moveTo(layerX[0], inputY[i]);
                ctx.lineTo(layerX[1], hiddenY[j]);

                // Width indicates weight size
                ctx.lineWidth = Math.abs(wValue) * 1.5;
                
                // Color codes: Cyan for positive, magenta/red for negative
                // Opacity is affected by input activation
                const alpha = Math.max(0.1, Math.min(0.8, 0.1 + Math.abs(activeVal) * 0.7));
                if (wValue > 0) {
                    ctx.strokeStyle = `rgba(34, 211, 238, ${alpha})`;
                } else {
                    ctx.strokeStyle = `rgba(239, 68, 68, ${alpha})`;
                }
                ctx.stroke();
            }
        }

        // Connections Hidden -> Output
        for (let j = 0; j < brain.hiddenSize; j++) {
            for (let k = 0; k < brain.outputSize; k++) {
                const wValue = brain.weightsHiddenOutput[j][k];
                const activeVal = activations.hidden[j]; // hidden activation

                ctx.beginPath();
                ctx.moveTo(layerX[1], hiddenY[j]);
                ctx.lineTo(layerX[2], outputY[k]);

                ctx.lineWidth = Math.abs(wValue) * 1.5;
                const alpha = Math.max(0.1, Math.min(0.8, 0.1 + Math.abs(activeVal) * 0.7));
                if (wValue > 0) {
                    ctx.strokeStyle = `rgba(34, 211, 238, ${alpha})`;
                } else {
                    ctx.strokeStyle = `rgba(239, 68, 68, ${alpha})`;
                }
                ctx.stroke();
            }
        }

        // Helper to draw node circles
        const drawNodes = (x, yArray, nodeValues) => {
            yArray.forEach((y, idx) => {
                const val = nodeValues[idx];
                
                ctx.save();
                
                // Outer circle glowing effect based on active state
                const activeStrength = Math.abs(val);
                ctx.shadowBlur = activeStrength * 8;
                ctx.shadowColor = val >= 0 ? 'rgba(34, 211, 238, 0.8)' : 'rgba(239, 68, 68, 0.8)';
                
                ctx.beginPath();
                ctx.arc(x, y, nodeRadius, 0, Math.PI * 2);

                // Node coloring matching its value (cyan for positive, red for negative)
                if (val >= 0) {
                    ctx.fillStyle = `rgb(${34 + (1 - val) * 15}, 211, 238)`;
                } else {
                    ctx.fillStyle = `rgb(239, ${68 + (1 + val) * 100}, 68)`;
                }
                ctx.fill();

                // Draw white border
                ctx.strokeStyle = '#fff';
                ctx.lineWidth = 1;
                ctx.stroke();

                ctx.restore();
            });
        };

        // 2. Draw nodes
        drawNodes(layerX[0], inputY, activations.inputs);
        drawNodes(layerX[1], hiddenY, activations.hidden);
        drawNodes(layerX[2], outputY, activations.outputs);
    }

    // MAIN ANIMATION TICK AND LOOP ORCHESTRATOR
    animate() {
        if (this.isPlaying) {
            // Speed factor updates the game states multiples times per render frame
            for (let i = 0; i < this.simSpeed; i++) {
                this.update();
            }
        }
        
        this.draw();
        
        // Loop standard requestAnimationFrame
        requestAnimationFrame(() => this.animate());
    }
}

// Instantiate simulator on document load
window.addEventListener('DOMContentLoaded', () => {
    window.simulator = new Simulator();
});
