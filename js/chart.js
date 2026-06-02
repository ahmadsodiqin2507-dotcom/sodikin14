// js/chart.js

export class EvolutionChart {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        if (!this.canvas) {
            console.error(`Canvas with ID ${canvasId} not found.`);
            return;
        }
        this.ctx = this.canvas.getContext('2d');
        this.history = [];
        this.resize();

        // Listen for canvas resizing
        window.addEventListener('resize', () => this.resize());
    }

    resize() {
        if (!this.canvas) return;
        const rect = this.canvas.getBoundingClientRect();
        // Use device pixel ratio for sharp rendering on retina screens
        const dpr = window.devicePixelRatio || 1;
        this.canvas.width = rect.width * dpr;
        this.canvas.height = rect.height * dpr;
        this.ctx.scale(dpr, dpr);
        this.width = rect.width;
        this.height = rect.height;
        this.draw();
    }

    addData(generation, bestFitness, avgFitness) {
        this.history.push({
            generation,
            best: bestFitness,
            avg: avgFitness
        });
        this.draw();
    }

    clear() {
        this.history = [];
        this.draw();
    }

    draw() {
        if (!this.canvas || !this.ctx) return;
        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;

        ctx.clearRect(0, 0, w, h);

        // Styling configuration
        const padding = { top: 20, right: 20, bottom: 30, left: 55 };
        const chartW = w - padding.left - padding.right;
        const chartH = h - padding.top - padding.bottom;

        // Draw background grid lines and border
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.lineWidth = 1;
        
        // Draw chart boundaries
        ctx.strokeRect(padding.left, padding.top, chartW, chartH);

        // Draw placeholder text if no data exists
        if (this.history.length === 0) {
            ctx.fillStyle = '#64748b';
            ctx.font = '12px system-ui, -apple-system, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('Menunggu data evolusi...', w / 2, h / 2);
            return;
        }

        // Determine min and max values for scaling
        let maxVal = -Infinity;
        let minVal = 0; // standard base is 0

        this.history.forEach(d => {
            if (d.best > maxVal) maxVal = d.best;
            if (d.avg > maxVal) maxVal = d.avg;
        });

        // Add 15% head room so the line doesn't hug the top border
        maxVal = maxVal === 0 ? 100 : maxVal * 1.15;

        const maxGen = Math.max(1, this.history.length - 1);

        // Helper to convert data coordinates to screen canvas coordinates
        const getX = (index) => padding.left + (index / maxGen) * chartW;
        const getY = (val) => padding.top + chartH - ((val - minVal) / (maxVal - minVal)) * chartH;

        // 1. Draw horizontal grid lines and Y-axis scale labels
        const gridLines = 4;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#94a3b8';
        ctx.font = '10px "Space Mono", monospace, system-ui';
        
        for (let i = 0; i <= gridLines; i++) {
            const val = minVal + (i / gridLines) * (maxVal - minVal);
            const y = getY(val);

            // Grid line
            ctx.beginPath();
            ctx.moveTo(padding.left, y);
            ctx.lineTo(w - padding.right, y);
            ctx.stroke();

            // Format numbers nicely (e.g. 1.2k or decimals)
            let formattedVal = val.toFixed(0);
            if (val >= 1000) {
                formattedVal = (val / 1000).toFixed(1) + 'k';
            }
            ctx.fillText(formattedVal, padding.left - 8, y);
        }

        // 2. Draw X-axis labels (Generations)
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#94a3b8';

        // Select a reasonable frequency for showing generations
        const labelInterval = Math.max(1, Math.ceil(this.history.length / 5));
        for (let i = 0; i < this.history.length; i += labelInterval) {
            const x = getX(i);
            ctx.fillText(`G${this.history[i].generation}`, x, padding.top + chartH + 8);
        }
        // Ensure last generation is always labeled if not already done
        if ((this.history.length - 1) % labelInterval !== 0) {
            const x = getX(this.history.length - 1);
            ctx.fillText(`G${this.history[this.history.length - 1].generation}`, x, padding.top + chartH + 8);
        }

        // 3. Plot paths
        // Helper to draw a glowing line and gradient underneath
        const drawLine = (dataKey, strokeColor, shadowColor, gradientStartColor) => {
            // Gradient fill
            const fillGrad = ctx.createLinearGradient(0, padding.top, 0, padding.top + chartH);
            fillGrad.addColorStop(0, gradientStartColor);
            fillGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

            ctx.save();
            
            // Build the stroke path
            ctx.beginPath();
            ctx.moveTo(getX(0), getY(this.history[0][dataKey]));
            for (let i = 1; i < this.history.length; i++) {
                ctx.lineTo(getX(i), getY(this.history[i][dataKey]));
            }

            // Draw line stroke with glow
            ctx.strokeStyle = strokeColor;
            ctx.lineWidth = 2.5;
            ctx.shadowBlur = 10;
            ctx.shadowColor = shadowColor;
            ctx.stroke();

            // Finish gradient polygon
            ctx.lineTo(getX(this.history.length - 1), padding.top + chartH);
            ctx.lineTo(getX(0), padding.top + chartH);
            ctx.closePath();
            ctx.shadowBlur = 0; // reset
            ctx.fillStyle = fillGrad;
            ctx.fill();

            ctx.restore();
        };

        // Draw Average Fitness line (Purple)
        drawLine(
            'avg', 
            '#c084fc', // purple-400
            'rgba(192, 132, 252, 0.4)', 
            'rgba(192, 132, 252, 0.15)'
        );

        // Draw Best Fitness line (Cyan)
        drawLine(
            'best', 
            '#22d3ee', // cyan-400
            'rgba(34, 211, 238, 0.5)', 
            'rgba(34, 211, 238, 0.2)'
        );

        // 4. Draw interactive points at the very end
        const lastIdx = this.history.length - 1;
        const lastBest = this.history[lastIdx].best;
        const lastAvg = this.history[lastIdx].avg;

        const drawDot = (yVal, color) => {
            ctx.beginPath();
            ctx.arc(getX(lastIdx), getY(yVal), 4, 0, Math.PI * 2);
            ctx.fillStyle = '#fff';
            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.fill();
            ctx.stroke();
        };

        drawDot(lastBest, '#22d3ee');
        drawDot(lastAvg, '#c084fc');
    }
}
