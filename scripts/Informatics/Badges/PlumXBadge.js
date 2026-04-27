import { BaseBadge } from './BaseBadge.js';

/**
 * PlumXBadge.js
 * Renders PlumX Metrics widgets with summary display.
 */
export class PlumXBadge extends BaseBadge {
    constructor() {
        super('PlumX');
        this._ensureScriptLoaded();
    }

    _ensureScriptLoaded() {
        // Load the summary widget script (more comprehensive display)
        if (!document.getElementById('plumx-summary-script')) {
            const script = document.createElement('script');
            script.id = 'plumx-summary-script';
            script.src = 'https://cdn.plu.mx/widget-summary.js';
            script.async = true;
            script.onerror = () => console.warn('Failed to load PlumX summary script');
            document.head.appendChild(script);
        }
        
        // Also load the popup widget script for the plum print
        if (!document.getElementById('plumx-popup-script')) {
            const script = document.createElement('script');
            script.id = 'plumx-popup-script';
            script.src = 'https://cdn.plu.mx/widget-popup.js';
            script.async = true;
            document.head.appendChild(script);
        }
    }

    /**
     * Render the PlumX badge with summary widget.
     * @param {HTMLElement} container 
     * @param {string} doi 
     * @param {Object} options - Additional options { useSummary, orientation }
     */
    async render(container, doi, options = {}) {
        const { useSummary = true, orientation = 'horizontal' } = options;
        
        if (!doi) {
            container.innerHTML = '<small class="text-muted">No DOI available</small>';
            return;
        }

        container.innerHTML = '';

        if (useSummary) {
            // PlumX Summary Widget - shows comprehensive metrics breakdown
            const a = document.createElement('a');
            a.href = `https://plu.mx/plum/a/?doi=${doi}`;
            a.className = 'plumx-summary';
            a.setAttribute('data-orientation', orientation);
            a.setAttribute('data-hide-when-empty', 'false');
            a.setAttribute('data-hide-print', 'false');
            a.setAttribute('data-hide-usage', 'false');
            a.setAttribute('data-hide-captures', 'false');
            a.setAttribute('data-hide-mentions', 'false');
            a.setAttribute('data-hide-socialmedia', 'false');
            a.setAttribute('data-hide-citations', 'false');
            a.setAttribute('data-pass-hidden-categories', 'false');
            container.appendChild(a);
        } else {
            // PlumX Plum Print Popup - simpler visual
            const a = document.createElement('a');
            a.className = 'plumx-plum-print-popup';
            a.href = `https://plu.mx/plum/a/?doi=${doi}`;
            a.setAttribute('data-popup', 'top');
            a.setAttribute('data-badge', 'true');
            a.setAttribute('data-site', 'plum');
            a.setAttribute('data-hide-when-empty', 'false');
            container.appendChild(a);
        }

        // Add fallback link
        const fallback = document.createElement('a');
        fallback.href = `https://plu.mx/plum/a/?doi=${doi}`;
        fallback.className = 'btn btn-link btn-sm p-0 ms-2 text-muted';
        fallback.target = '_blank';
        fallback.rel = 'noopener';
        fallback.innerHTML = '<small>View on PlumX</small>';
        container.appendChild(fallback);

        // Trigger PlumX widget initialization
        this._reinit();
    }

    _reinit() {
        if (window.__plumX && window.__plumX.widgets) {
            window.__plumX.widgets.init();
        }
    }
}
