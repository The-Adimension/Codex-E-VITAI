/**
 * SummaryMethodBadge.js
 * Visual badge component for displaying summary method and trust level.
 * 
 * DEITY Framework: You > Human > Components
 * 
 * Renders a consistent badge showing:
 * - Method icon and name
 * - Trust level indicator (color-coded dot)
 * - Trust label
 * - Freshness timestamp (for cached summaries)
 */

import summaryMethodRegistry from '../Machine/SummaryMethodRegistry.js';
import { trustPolicy } from '../../Ethics/Transparency.js';
import { freshnessIndicator } from './FreshnessIndicator.js';

export class SummaryMethodBadge {
    constructor() {
        if (SummaryMethodBadge.instance) {
            return SummaryMethodBadge.instance;
        }
        SummaryMethodBadge.instance = this;
    }

    /**
     * Render a complete method badge with trust indicator
     * @param {string} methodId - The method ID
     * @param {Object} options - Rendering options
     * @param {number} [options.timestamp] - Generation timestamp (for cached)
     * @param {string} [options.originalMethod] - Original method if cached
     * @param {boolean} [options.showDescription=false] - Show method description
     * @param {boolean} [options.compact=false] - Compact mode for small spaces
     * @param {string} [options.resolutionReason] - Human-readable explanation of why this method was chosen (C8)
     * @returns {string} HTML string
     */
    render(methodId, options = {}) {
        const method = summaryMethodRegistry.get(methodId);
        if (!method) {
            return this._renderUnknown();
        }

        const { 
            timestamp = null, 
            originalMethod = null,
            showDescription = false,
            compact = false,
            resolutionReason = null
        } = options;

        const trust = trustPolicy.getTrustConfig(method.trustLevel);
        const freshnessHTML = timestamp ? freshnessIndicator.render(timestamp) : '';

        // Build tooltip text — method description, optionally augmented with the
        // resolution reason so users (and clinicians) can see exactly why this
        // method was selected for the summary they are reading.
        const tooltip = resolutionReason
            ? `${method.description}\n\nWhy this method: ${resolutionReason}`
            : method.description;

        if (compact) {
            return this._renderCompact(method, trust, freshnessHTML, tooltip);
        }

        return this._renderFull(method, trust, freshnessHTML, showDescription, originalMethod, tooltip);
    }

    /**
     * Render compact badge (for tight spaces)
     * @private
     */
    _renderCompact(method, trust, freshnessHTML, tooltip) {
        const safeTooltip = this._escapeAttr(tooltip || method.description);
        return `
            <div class="summary-method-badge summary-method-badge-compact d-inline-flex align-items-center gap-1" 
                 data-method="${method.id}"
                 title="${safeTooltip}">
                <span class="trust-dot" style="width: 6px; height: 6px; border-radius: 50%; background-color: ${trust.dotColor};"></span>
                <span class="badge bg-${method.color}-subtle text-${method.color} border border-${method.color}-subtle small">
                    <i class="${method.icon}"></i> ${method.name}
                </span>
                ${freshnessHTML}
            </div>
        `;
    }

    /**
     * Escape a string for safe use in an HTML attribute.
     * Tooltip text comes from method descriptions and selector resolution
     * reasons — both internally produced — but escaping is applied
     * defensively so any future external input cannot break out of the
     * attribute.
     * @private
     */
    _escapeAttr(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/\n/g, '&#10;');
    }

    /**
     * Render full badge with all information
     * @private
     */
    _renderFull(method, trust, freshnessHTML, showDescription, originalMethod, tooltip) {
        const descriptionHTML = showDescription 
            ? `<small class="text-muted d-block mt-1">${method.description}</small>` 
            : '';

        const originalMethodHTML = originalMethod && originalMethod !== method.id
            ? `<small class="text-muted ms-2">(via ${summaryMethodRegistry.get(originalMethod)?.name || originalMethod})</small>`
            : '';

        const safeTooltip = this._escapeAttr(tooltip || method.description);

        return `
            <div class="summary-method-badge d-flex flex-wrap align-items-center gap-2 mb-2 p-2 rounded bg-body-tertiary" 
                 data-method="${method.id}"
                 title="${safeTooltip}">
                <!-- Trust indicator dot -->
                <span class="trust-dot flex-shrink-0" 
                      style="width: 10px; height: 10px; border-radius: 50%; background-color: ${trust.dotColor};"
                      title="${trust.label}: ${trust.description}">
                </span>
                
                <!-- Method badge -->
                <span class="badge bg-${method.color}-subtle text-${method.color} border border-${method.color}-subtle">
                    <i class="${method.icon} me-1"></i>${method.name}
                </span>
                
                <!-- Trust level badge -->
                <span class="${trust.badgeClass}">
                    ${trust.emoji} ${trust.label}
                </span>
                
                <!-- Freshness timestamp -->
                ${freshnessHTML}
                
                <!-- Original method indicator -->
                ${originalMethodHTML}
                
                <!-- Description (optional) -->
                ${descriptionHTML}
            </div>
        `;
    }

    /**
     * Render unknown method badge
     * @private
     */
    _renderUnknown() {
        return `
            <div class="summary-method-badge d-flex align-items-center gap-2 mb-2">
                <span class="badge bg-secondary-subtle text-secondary border border-secondary-subtle">
                    <i class="fas fa-question-circle me-1"></i>Unknown Method
                </span>
            </div>
        `;
    }

    /**
     * Render just the trust indicator dot
     * @param {string} methodId 
     * @returns {string} HTML string
     */
    renderTrustDot(methodId) {
        const method = summaryMethodRegistry.get(methodId);
        if (!method) return '';
        
        const trust = trustPolicy.getTrustConfig(method.trustLevel);
        return trustPolicy.getTrustDotHTML(method.trustLevel);
    }

    /**
     * Render medical safety warning if needed
     * @param {string} methodId 
     * @returns {string} HTML string
     */
    renderSafetyWarning(methodId) {
        const method = summaryMethodRegistry.get(methodId);
        if (!method) return '';
        
        return trustPolicy.getMedicalSafetyWarning(method.trustLevel);
    }

    /**
     * Get CSS classes for styling summary container based on method
     * @param {string} methodId 
     * @returns {string} CSS class string
     */
    getContainerClasses(methodId) {
        const method = summaryMethodRegistry.get(methodId);
        if (!method) return '';
        
        return `summary-method-${method.id} trust-level-${method.trustLevel}`;
    }

    /**
     * Render a legend of all methods (for help/info sections)
     * @returns {string} HTML string
     */
    renderLegend() {
        const methods = summaryMethodRegistry.getAll().filter(m => m.type !== 'cached');
        
        return `
            <div class="summary-method-legend p-3 rounded border">
                <h6 class="mb-3"><i class="fas fa-info-circle me-2"></i>Summarization Methods</h6>
                <div class="row g-2">
                    ${methods.map(method => {
                        const trust = trustPolicy.getTrustConfig(method.trustLevel);
                        return `
                            <div class="col-12 col-md-6">
                                <div class="d-flex align-items-start p-2 rounded bg-body-tertiary">
                                    <span class="trust-dot flex-shrink-0 mt-1" 
                                          style="width: 10px; height: 10px; border-radius: 50%; background-color: ${trust.dotColor};">
                                    </span>
                                    <div class="ms-2">
                                        <div class="d-flex align-items-center gap-2">
                                            <i class="${method.icon} text-${method.color}"></i>
                                            <strong class="small">${method.name}</strong>
                                            <span class="${trust.badgeClass} small">${trust.emoji} ${trust.label}</span>
                                        </div>
                                        <small class="text-muted">${method.description}</small>
                                        ${method.requiresAI ? '<span class="badge bg-info-subtle text-info small ms-1">Requires AI</span>' : ''}
                                    </div>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    }
}

// Singleton instance
export const summaryMethodBadge = new SummaryMethodBadge();
export default summaryMethodBadge;
