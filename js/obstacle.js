// js/obstacle.js

export class Obstacle {
    constructor(id, type, x, y, options = {}) {
        this.id = id;
        this.type = type; // 'circle' or 'rect'
        this.x = x;
        this.y = y;

        // Rectangle properties
        this.width = options.width || 0;
        this.height = options.height || 0;

        // Circle properties
        this.radius = options.radius || 0;

        // Dynamic motion properties
        this.isDynamic = options.isDynamic || false;
        this.vx = options.vx || 0;
        this.vy = options.vy || 0;
        this.minX = options.minX || null;
        this.maxX = options.maxX || null;
        this.minY = options.minY || null;
        this.maxY = options.maxY || null;

        // Colors
        this.color = options.color || '#ff4a5a'; // Glowing red-ish pink
        this.glowColor = options.glowColor || 'rgba(255, 74, 90, 0.4)';
    }

    update(canvasWidth, canvasHeight, dt = 1) {
        if (!this.isDynamic) return;

        // Move obstacle
        this.x += this.vx * dt;
        this.y += this.vy * dt;

        // Boundary checks and bouncing
        if (this.type === 'circle') {
            // Horizontal bounce
            const leftLimit = this.minX !== null ? this.minX + this.radius : this.radius;
            const rightLimit = this.maxX !== null ? this.maxX - this.radius : canvasWidth - this.radius;
            
            if (this.x < leftLimit) {
                this.x = leftLimit;
                this.vx *= -1;
            } else if (this.x > rightLimit) {
                this.x = rightLimit;
                this.vx *= -1;
            }

            // Vertical bounce
            const topLimit = this.minY !== null ? this.minY + this.radius : this.radius;
            const bottomLimit = this.maxY !== null ? this.maxY - this.radius : canvasHeight - this.radius;

            if (this.y < topLimit) {
                this.y = topLimit;
                this.vy *= -1;
            } else if (this.y > bottomLimit) {
                this.y = bottomLimit;
                this.vy *= -1;
            }
        } else if (this.type === 'rect') {
            // Horizontal bounce
            const leftLimit = this.minX !== null ? this.minX : 0;
            const rightLimit = this.maxX !== null ? this.maxX - this.width : canvasWidth - this.width;

            if (this.x < leftLimit) {
                this.x = leftLimit;
                this.vx *= -1;
            } else if (this.x > rightLimit) {
                this.x = rightLimit;
                this.vx *= -1;
            }

            // Vertical bounce
            const topLimit = this.minY !== null ? this.minY : 0;
            const bottomLimit = this.maxY !== null ? this.maxY - this.height : canvasHeight - this.height;

            if (this.y < topLimit) {
                this.y = topLimit;
                this.vy *= -1;
            } else if (this.y > bottomLimit) {
                this.y = bottomLimit;
                this.vy *= -1;
            }
        }
    }

    draw(ctx) {
        ctx.save();
        ctx.shadowBlur = 15;
        ctx.shadowColor = this.glowColor;
        ctx.fillStyle = this.color;

        // Dynamic obstacles can have a slightly different look (e.g. pulse or dashed stroke)
        if (this.isDynamic) {
            ctx.shadowBlur = 20 + Math.sin(Date.now() * 0.01) * 5;
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1.5;
        }

        if (this.type === 'circle') {
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
            ctx.fill();
            if (this.isDynamic) {
                ctx.stroke();
            }
        } else if (this.type === 'rect') {
            ctx.beginPath();
            ctx.rect(this.x, this.y, this.width, this.height);
            ctx.fill();
            if (this.isDynamic) {
                ctx.stroke();
            }
        }
        ctx.restore();
    }

    // Check if a point (x, y) is inside the obstacle (with optional safety padding)
    containsPoint(px, py, padding = 0) {
        if (this.type === 'circle') {
            const dist = Math.hypot(px - this.x, py - this.y);
            return dist < (this.radius + padding);
        } else if (this.type === 'rect') {
            return px >= (this.x - padding) &&
                   px <= (this.x + this.width + padding) &&
                   py >= (this.y - padding) &&
                   py <= (this.y + this.height + padding);
        }
        return false;
    }

    // Calculate raycast intersection
    // Returns distance to intersection if hit, or null
    getRayIntersection(rayStart, rayDir) {
        if (this.type === 'circle') {
            return this.getRayCircleIntersection(rayStart, rayDir);
        } else if (this.type === 'rect') {
            return this.getRayRectIntersection(rayStart, rayDir);
        }
        return null;
    }

    // Ray vs Circle analytical intersection
    getRayCircleIntersection(S, D) {
        // S = start point {x, y}, D = dir vector {x, y}
        const V = { x: S.x - this.x, y: S.y - this.y };
        const b = 2 * (D.x * V.x + D.y * V.y);
        const c = (V.x * V.x + V.y * V.y) - this.radius * this.radius;
        const discriminant = b * b - 4 * c;

        if (discriminant < 0) {
            return null;
        }

        const t1 = (-b - Math.sqrt(discriminant)) / 2;
        const t2 = (-b + Math.sqrt(discriminant)) / 2;

        // We want the closest positive t
        if (t1 >= 0) return t1;
        if (t2 >= 0) return t2;

        return null;
    }

    // Ray vs Rectangle (check intersection with 4 line segments)
    getRayRectIntersection(S, D) {
        const x1 = this.x;
        const y1 = this.y;
        const x2 = this.x + this.width;
        const y2 = this.y + this.height;

        // 4 lines of the rectangle
        const segments = [
            { p1: { x: x1, y: y1 }, p2: { x: x2, y: y1 } }, // Top
            { p1: { x: x2, y: y1 }, p2: { x: x2, y: y2 } }, // Right
            { p1: { x: x2, y: y2 }, p2: { x: x1, y: y2 } }, // Bottom
            { p1: { x: x1, y: y2 }, p2: { x: x1, y: y1 } }  // Left
        ];

        let minT = Infinity;

        for (const seg of segments) {
            const t = this.getRaySegmentIntersection(S, D, seg.p1, seg.p2);
            if (t !== null && t < minT) {
                minT = t;
            }
        }

        return minT === Infinity ? null : minT;
    }

    // Ray vs Line Segment intersection
    getRaySegmentIntersection(S, D, A, B) {
        const vSeg = { x: B.x - A.x, y: B.y - A.y };
        const denom = D.x * vSeg.y - D.y * vSeg.x;

        if (Math.abs(denom) < 1e-8) {
            return null; // Parallel
        }

        const t = ((A.x - S.x) * vSeg.y - (A.y - S.y) * vSeg.x) / denom;
        const u = ((A.x - S.x) * D.y - (A.y - S.y) * D.x) / denom;

        if (t >= 0 && u >= 0 && u <= 1) {
            return t;
        }

        return null;
    }
}
