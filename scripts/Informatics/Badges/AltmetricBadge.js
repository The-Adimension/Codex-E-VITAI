import { BaseBadge } from './BaseBadge.js';

/**
 * AltmetricBadge.js
 * Renders Altmetric attention score badges with extended details.
 */
export class AltmetricBadge extends BaseBadge {
    constructor() {
        super('Altmetric');
        this._ensureScriptLoaded();
    }

    _ensureScriptLoaded() {
        if (!document.getElementById('altmetric-badge-script')) {
            const script = document.createElement('script');
            script.id = 'altmetric-badge-script';
            script.src = 'https://d1bxh8uas1mnw7.cloudfront.net/assets/embed.js';
            script.async = true;
            script.onerror = () => console.warn('Failed to load Altmetric badge script');
            document.head.appendChild(script);
        }
    }

    /**
     * Render the Altmetric badge with extended details.
     * @param {HTMLElement} container 
     * @param {string} doi 
     * @param {Object} options - Additional options { pmid, badgeType, showDetails }
     */
    async render(container, doi, options = {}) {
        const { pmid, badgeType = 'donut', showDetails = true } = options;
        
        if (!doi && !pmid) {
            container.innerHTML = '<small class="text-muted">No DOI available</small>';
            return;
        }

        // Create Altmetric badge element with extended options
        const div = document.createElement('div');
        div.className = 'altmetric-embed';
        div.setAttribute('data-badge-type', badgeType);
        div.setAttribute('data-badge-popover', 'right');
        
        // Show details breakdown on hover/click
        if (showDetails) {
            div.setAttribute('data-badge-details', 'right');
        }
        
        // Prefer DOI but support PMID as fallback
        if (doi) {
            div.setAttribute('data-doi', doi);
        } else if (pmid && pmid !== 'N/A') {
            div.setAttribute('data-pmid', pmid);
        }
        
        div.setAttribute('data-condensed', 'true');
        div.setAttribute('data-hide-no-mentions', 'false');

        container.innerHTML = '';
        container.appendChild(div);

        // Trigger Altmetric embed initialization
        this._reinit();
    }

    _reinit() {
        if (typeof _altmetric_embed_init === 'function') {
            _altmetric_embed_init();
        }
    }
}
