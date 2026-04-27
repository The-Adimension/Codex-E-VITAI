import { BaseBadge } from './BaseBadge.js';

/**
 * DimensionsBadge.js
 * Renders Dimensions.ai badges with support for both DOI and PMID.
 */
export class DimensionsBadge extends BaseBadge {
    constructor() {
        super('Dimensions');
        this._ensureScriptLoaded();
    }

    _ensureScriptLoaded() {
        if (!document.getElementById('dimensions-badge-script')) {
            const script = document.createElement('script');
            script.id = 'dimensions-badge-script';
            script.src = 'https://badge.dimensions.ai/badge.js';
            script.async = true;
            script.onerror = () => console.warn('Failed to load Dimensions badge script');
            document.head.appendChild(script);
        }
    }

    /**
     * Render the Dimensions badge.
     * @param {HTMLElement} container 
     * @param {string} doi - The DOI
     * @param {Object} options - Additional options { pmid, style, legend }
     */
    async render(container, doi, options = {}) {
        const { pmid, style = 'small_rectangle', legend = 'always' } = options;
        
        // Need at least DOI or PMID
        if (!doi && !pmid) {
            container.innerHTML = '<small class="text-muted">No identifier available</small>';
            return;
        }

        // Create the badge element structure expected by Dimensions script
        const span = document.createElement('span');
        span.className = '__dimensions_badge_embed__';
        
        // Dimensions prefers PMID when available (more reliable for medical literature)
        if (pmid && pmid !== 'N/A') {
            span.setAttribute('data-pmid', pmid);
        } else if (doi) {
            span.setAttribute('data-doi', doi);
        }
        
        span.setAttribute('data-style', style);
        span.setAttribute('data-legend', legend);

        container.innerHTML = '';
        container.appendChild(span);

        // Trigger re-scan if window.__dimensions_embed is available
        this._reinit();
    }

    _reinit() {
        if (window.__dimensions_embed && window.__dimensions_embed.addBadges) {
            window.__dimensions_embed.addBadges();
        }
    }
}
