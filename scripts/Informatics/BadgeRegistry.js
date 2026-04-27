import { DimensionsBadge } from './Badges/DimensionsBadge.js';
import { AltmetricBadge } from './Badges/AltmetricBadge.js';
import { PlumXBadge } from './Badges/PlumXBadge.js';
import { SciteBadge } from './Badges/SciteBadge.js';

/**
 * BadgeRegistry.js
 * Manages badge providers and rendering for article metrics.
 * Supports Dimensions, Altmetric, PlumX, and Scite badges.
 * Enhanced with PMID support and error handling.
 */
export class BadgeRegistry {
    constructor() {
        if (BadgeRegistry.instance) {
            return BadgeRegistry.instance;
        }
        BadgeRegistry.instance = this;
        
        this.providers = new Map();
        this.scriptsLoaded = false;
        this.init();
    }

    init() {
        // Register all badge providers
        this.registerProvider('dimensions', new DimensionsBadge());
        this.registerProvider('altmetric', new AltmetricBadge());
        this.registerProvider('plumx', new PlumXBadge());
        this.registerProvider('scite', new SciteBadge());
        console.log('BadgeRegistry initialized with all providers');
    }

    /**
     * Preload all badge scripts for faster rendering.
     */
    preloadScripts() {
        if (this.scriptsLoaded) return;
        this.providers.forEach(provider => {
            if (provider._ensureScriptLoaded) {
                provider._ensureScriptLoaded();
            }
        });
        this.scriptsLoaded = true;
    }

    registerProvider(key, provider) {
        this.providers.set(key, provider);
    }

    /**
     * Render all registered badges for an article into a container.
     * @param {HTMLElement} container 
     * @param {string} doi - The DOI
     * @param {Object} options - Optional settings { pmid, selectedBadges }
     */
    renderAll(container, doi, options = {}) {
        const { pmid, selectedBadges } = options;
        
        if (!doi && !pmid) {
            container.innerHTML = `
                <div class="text-muted small text-center py-3">
                    <i class="fas fa-info-circle me-1"></i>No DOI or PMID available for metrics
                </div>
            `;
            return;
        }

        container.innerHTML = '';
        
        // Create wrapper - clean, minimal
        const wrapper = document.createElement('div');
        wrapper.className = 'badges-grid';
        container.appendChild(wrapper);

        // Filter providers if selectedBadges specified
        const providersToRender = selectedBadges 
            ? Array.from(this.providers.entries()).filter(([key]) => selectedBadges.includes(key))
            : Array.from(this.providers.entries());

        providersToRender.forEach(([key, provider]) => {
            const badgeContainer = document.createElement('div');
            badgeContainer.className = `badge-cell badge-${key}`;
            badgeContainer.id = `badge-${key}-${pmid || doi.replace(/[^a-zA-Z0-9]/g, '')}`;
            
            // Badge content area (direct - no label overhead)
            const contentArea = document.createElement('div');
            contentArea.className = 'badge-content';
            badgeContainer.appendChild(contentArea);
            
            wrapper.appendChild(badgeContainer);
            
            try {
                // Pass both doi and pmid via options
                provider.render(contentArea, doi, { pmid });
            } catch (e) {
                console.warn(`Failed to render badge ${key}:`, e);
                contentArea.innerHTML = `
                    <small class="text-danger">
                        <i class="fas fa-exclamation-circle me-1"></i>Failed to load
                    </small>
                `;
            }
        });

        // Delayed re-initialization for scripts that need it
        setTimeout(() => {
            this._reinitAllBadges();
        }, 500);

        // Store context for refresh
        container.dataset.doi = doi || '';
        container.dataset.pmid = pmid || '';
    }

    /**
     * Get badge label with icon.
     * @private
     */
    _getBadgeLabel(key) {
        const labels = {
            'dimensions': '<i class="fas fa-chart-line me-1"></i>Dimensions',
            'altmetric': '<i class="fas fa-share-alt me-1"></i>Altmetric',
            'plumx': '<i class="fas fa-chart-pie me-1"></i>PlumX',
            'scite': '<i class="fas fa-quote-right me-1"></i>Scite'
        };
        return labels[key] || key;
    }

    /**
     * Refresh badges in a container.
     */
    refreshBadges(containerId) {
        const container = document.getElementById(containerId);
        if (!container) return;
        
        const doi = container.dataset.doi;
        const pmid = container.dataset.pmid;
        
        if (doi || pmid) {
            this.renderAll(container, doi, { pmid });
            window.toastNotification?.show('Badges refreshed', 'info', 1500);
        }
    }

    /**
     * Render specific badges only.
     * @param {HTMLElement} container 
     * @param {string} doi 
     * @param {Array<string>} badgeKeys - Array of badge keys to render
     * @param {Object} options - Additional options { pmid }
     */
    renderSelected(container, doi, badgeKeys = [], options = {}) {
        if ((!doi && !options.pmid) || badgeKeys.length === 0) return;

        this.renderAll(container, doi, { ...options, selectedBadges: badgeKeys });
    }

    /**
     * Re-initialize all badge scripts (for dynamically added content).
     */
    _reinitAllBadges() {
        // Dimensions
        if (window.__dimensions_embed && window.__dimensions_embed.addBadges) {
            window.__dimensions_embed.addBadges();
        }
        // Altmetric
        if (typeof _altmetric_embed_init === 'function') {
            _altmetric_embed_init();
        }
        // PlumX
        if (window.__plumX && window.__plumX.widgets) {
            window.__plumX.widgets.init();
        }
        // Scite
        if (window.__SCITE__ && window.__SCITE__.insertBadges) {
            window.__SCITE__.insertBadges();
        }
    }
}

// Singleton & Global
export const badgeRegistry = new BadgeRegistry();
window.badgeRegistry = badgeRegistry;
