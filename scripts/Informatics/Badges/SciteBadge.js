import { BaseBadge } from './BaseBadge.js';

/**
 * SciteBadge.js
 * Renders Scite.ai smart citation badges with full options.
 */
export class SciteBadge extends BaseBadge {
    constructor() {
        super('Scite');
        this._ensureScriptLoaded();
    }

    _ensureScriptLoaded() {
        if (!document.getElementById('scite-badge-script')) {
            const script = document.createElement('script');
            script.id = 'scite-badge-script';
            script.src = 'https://cdn.scite.ai/badge/scite-badge-latest.min.js';
            script.async = true;
            script.onerror = () => {
                console.warn('Failed to load Scite badge script');
                // Set flag for rate limiting handling
                window._sciteLoadError = true;
            };
            document.head.appendChild(script);
        }
    }

    /**
     * Render the Scite badge with comprehensive options.
     * @param {HTMLElement} container 
     * @param {string} doi 
     * @param {Object} options - Additional options { layout, showLabels, showTally }
     */
    async render(container, doi, options = {}) {
        const { 
            layout = 'horizontal', 
            showLabels = true, 
            showTally = true,
            showSectionTally = true
        } = options;
        
        if (!doi) {
            container.innerHTML = '<small class="text-muted">No DOI available</small>';
            return;
        }

        // Check if we hit load error (e.g., rate limiting)
        if (window._sciteLoadError) {
            container.innerHTML = `
                <div class="text-muted small">
                    <i class="fas fa-exclamation-circle me-1"></i>
                    <a href="https://scite.ai/reports/${doi}" target="_blank" rel="noopener">View on Scite.ai</a>
                </div>
            `;
            return;
        }

        // Create Scite badge element with full options from certus.html
        const div = document.createElement('div');
        div.className = 'scite-badge';
        div.setAttribute('data-doi', doi);
        div.setAttribute('data-tooltip-placement', 'top');
        div.setAttribute('data-show-zero', 'true');
        div.setAttribute('data-small', 'false');
        div.setAttribute('data-show-labels', showLabels.toString());
        div.setAttribute('data-tally-show', showTally.toString());
        div.setAttribute('data-section-tally-show', showSectionTally.toString());
        div.setAttribute('data-layout', layout);
        div.setAttribute('data-section-tally-layout', 'horizontal');

        container.innerHTML = '';
        container.appendChild(div);

        // Add fallback link
        const fallback = document.createElement('p');
        fallback.className = 'text-muted small mt-2 mb-0';
        fallback.innerHTML = `If badge doesn't appear, <a href="https://scite.ai/reports/${doi}" target="_blank" rel="noopener">view on scite.ai</a>`;
        container.appendChild(fallback);

        // Trigger Scite badge initialization with delay
        setTimeout(() => this._reinit(), 100);
    }

    _reinit() {
        if (window.__SCITE__ && window.__SCITE__.insertBadges) {
            window.__SCITE__.insertBadges();
        }
    }
}
