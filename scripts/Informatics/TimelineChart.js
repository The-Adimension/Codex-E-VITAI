/**
 * @file TimelineChart.js
 * @description Publication timeline visualization with inline chart registry.
 * @module Informatics/Visualizations/TimelineChart
 * 
 * Consolidates:
 * - BaseChart: Abstract base class for charts
 * - TimelineChart: SVG bar chart of publication years
 * - ChartRegistry: Chart renderer registry (inlined)
 */

// ============================================================================
// BASE CHART - Abstract base class
// ============================================================================

export class BaseChart {
    constructor(name) {
        if (this.constructor === BaseChart) {
            throw new Error("Abstract classes can't be instantiated.");
        }
        this.name = name;
    }

    /**
     * Render the chart.
     * @param {HTMLElement} container 
     * @param {Array} data 
     */
    render(container, data) {
        throw new Error("Method 'render()' must be implemented.");
    }
}

// ============================================================================
// TIMELINE CHART - Publication year histogram
// ============================================================================

export class TimelineChart extends BaseChart {
    constructor() {
        super('Timeline');
    }

    /**
     * Render publication timeline.
     * @param {HTMLElement} container 
     * @param {Array} articles - Array of article objects
     */
    render(container, articles) {
        if (!articles || articles.length === 0) {
            container.innerHTML = '<p class="text-muted">No data for timeline.</p>';
            return;
        }

        // Extract years
        const years = articles.map(a => {
            const d = new Date(a.pubDate || a.date);
            return isNaN(d.getFullYear()) ? 'Unknown' : d.getFullYear();
        }).filter(y => y !== 'Unknown');

        if (years.length === 0) return;

        // Count frequency
        const counts = {};
        years.forEach(y => counts[y] = (counts[y] || 0) + 1);

        // Sort years
        const sortedYears = Object.keys(counts).sort();
        const maxCount = Math.max(...Object.values(counts));

        // SVG Dimensions
        const width = container.clientWidth || 300;
        const height = 150;
        const padding = 30;
        const barWidth = (width - (padding * 2)) / sortedYears.length;
        const maxBarHeight = height - (padding * 2);

        let svg = `<svg width="${width}" height="${height}" style="background: var(--bg-secondary); border-radius: 8px;">`;

        // Draw bars
        sortedYears.forEach((year, index) => {
            const count = counts[year];
            const barHeight = (count / maxCount) * maxBarHeight;
            const x = padding + (index * barWidth);
            const y = height - padding - barHeight;

            // Bar
            svg += `<rect x="${x + 2}" y="${y}" width="${Math.max(barWidth - 4, 2)}" height="${barHeight}" fill="var(--accent-primary)" opacity="0.8">
                        <title>${year}: ${count} articles</title>
                    </rect>`;
            
            // Label (only if enough space)
            if (sortedYears.length < 10 || index % 2 === 0) {
                svg += `<text x="${x + (barWidth/2)}" y="${height - 10}" text-anchor="middle" fill="var(--text-secondary)" font-size="10">${year}</text>`;
            }
        });

        // Axis lines
        svg += `<line x1="${padding}" y1="${height - padding}" x2="${width - padding}" y2="${height - padding}" stroke="var(--border-color)" stroke-width="1"/>`;
        
        svg += `</svg>`;

        container.innerHTML = svg;
    }
}

// ============================================================================
// CHART REGISTRY - Manages chart renderers (inlined)
// ============================================================================

export class ChartRegistry {
    constructor() {
        if (ChartRegistry.instance) {
            return ChartRegistry.instance;
        }
        ChartRegistry.instance = this;
        
        this.renderers = new Map();
        this.init();
    }

    init() {
        this.registerRenderer('timeline', new TimelineChart());
        console.log('ChartRegistry initialized');
    }

    registerRenderer(key, renderer) {
        this.renderers.set(key, renderer);
    }

    /**
     * Render a specific chart.
     * @param {string} key 
     * @param {HTMLElement} container 
     * @param {any} data 
     */
    render(key, container, data) {
        const renderer = this.renderers.get(key);
        if (renderer) {
            renderer.render(container, data);
        } else {
            console.warn(`Chart renderer '${key}' not found.`);
        }
    }
}

// ============================================================================
// SINGLETON EXPORTS
// ============================================================================

export const chartRegistry = new ChartRegistry();
window.chartRegistry = chartRegistry;
