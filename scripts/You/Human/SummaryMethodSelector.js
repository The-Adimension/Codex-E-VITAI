/**
 * SummaryMethodSelector.js
 * Dropdown component for user selection of summarization method.
 * 
 * DEITY Framework: You > Human
 * 
 * Provides:
 * - Method selection dropdown
 * - Auto mode (best available based on AI status)
 * - Visual indicators for AI availability
 * - Event dispatching for method changes
 */

import summaryMethodRegistry from '../Machine/SummaryMethodRegistry.js';
import { trustPolicy } from '../../Ethics/Transparency.js';
import logger from '../../Technology/Logger.js';

export class SummaryMethodSelector {
    constructor() {
        if (SummaryMethodSelector.instance) {
            return SummaryMethodSelector.instance;
        }
        SummaryMethodSelector.instance = this;

        // Default selections
        this.currentSelection = 'auto';
        this.aiAvailable = false;

        // Last resolution metadata — populated whenever getEffectiveMethod()
        // resolves. Used by getResolutionReason() to surface a transparent
        // explanation in the method-badge tooltip (C8).
        // Shape: { method, reason, basis, selection, aiAvailable, timestamp }
        this._lastResolution = null;

        // Callbacks
        this._onChangeCallbacks = [];
    }

    /**
     * Set AI availability status
     * @param {boolean} available 
     */
    setAIAvailable(available) {
        this.aiAvailable = available;
        this._updateAllSelectors();
    }

    /**
     * Get the currently selected method
     * @returns {string} Method ID or 'auto'
     */
    getSelection() {
        return this.currentSelection;
    }

    /**
     * Get the effective method (resolves 'auto' to actual method)
     * Records the resolution metadata for getResolutionReason().
     * @returns {string} Actual method ID
     */
    getEffectiveMethod() {
        const resolution = this._resolve();
        this._lastResolution = resolution;
        return resolution.method;
    }

    /**
     * Get a human-readable explanation of the most recent resolution.
     * Returns null if no resolution has happened yet.
     * Safe to call repeatedly; never throws.
     * @returns {string|null}
     */
    getResolutionReason() {
        return this._lastResolution?.reason || null;
    }

    /**
     * Get the structured resolution metadata (method, reason, basis, etc.).
     * @returns {Object|null}
     */
    getLastResolution() {
        return this._lastResolution ? { ...this._lastResolution } : null;
    }

    /**
     * Resolve current selection into a method + reason pair.
     * Pure function over (currentSelection, aiAvailable, registry).
     * @private
     */
    _resolve() {
        const ts = Date.now();
        // Explicit user choice — respected unless it requires AI that is unavailable
        if (this.currentSelection !== 'auto') {
            const explicit = summaryMethodRegistry.get(this.currentSelection);
            if (explicit && explicit.requiresAI && !this.aiAvailable) {
                // User picked an AI method but AI is not loaded — must auto-resolve
                const auto = this._resolveAutoMethod();
                return {
                    method: auto.method,
                    reason: `Selected method "${explicit.name}" requires AI which is not loaded; falling back to ${auto.methodName}.`,
                    basis: 'explicit-blocked-by-ai',
                    selection: this.currentSelection,
                    aiAvailable: this.aiAvailable,
                    timestamp: ts
                };
            }
            return {
                method: this.currentSelection,
                reason: `User explicitly selected "${explicit?.name || this.currentSelection}".`,
                basis: 'explicit',
                selection: this.currentSelection,
                aiAvailable: this.aiAvailable,
                timestamp: ts
            };
        }

        // Auto resolution
        const auto = this._resolveAutoMethod();
        const aiPart = this.aiAvailable ? 'AI is loaded' : 'AI is not loaded';
        return {
            method: auto.method,
            reason: `Auto mode: ${aiPart}, choosing ${auto.methodName}.`,
            basis: 'auto',
            selection: 'auto',
            aiAvailable: this.aiAvailable,
            timestamp: ts
        };
    }

    /**
     * Resolve 'auto' to the best available method.
     * Returns { method, methodName }.
     * @private
     */
    _resolveAutoMethod() {
        // Priority order: BART > LLM > Template > Extractive
        const priority = ['bart-abstractive', 'llm-generative', 'template-structured', 'extractive-fallback'];
        
        for (const methodId of priority) {
            const method = summaryMethodRegistry.get(methodId);
            if (method && (!method.requiresAI || this.aiAvailable)) {
                return { method: methodId, methodName: method.name };
            }
        }
        
        // Ultimate fallback (registry empty/misconfigured)
        return { method: 'extractive-fallback', methodName: 'Extractive Fallback' };
    }

    /**
     * Set the selected method
     * @param {string} methodId 
     */
    setSelection(methodId) {
        const previous = this.currentSelection;
        this.currentSelection = methodId;
        
        // Notify callbacks
        if (previous !== methodId) {
            this._notifyChange(methodId, previous);
        }
        
        // Update all selector UIs
        this._updateAllSelectors();
    }

    /**
     * Register a change callback
     * @param {Function} callback - Called with (newMethod, oldMethod)
     */
    onChange(callback) {
        this._onChangeCallbacks.push(callback);
    }

    /**
     * Notify change callbacks
     * @private
     */
    _notifyChange(newMethod, oldMethod) {
        this._onChangeCallbacks.forEach(cb => {
            try {
                cb(newMethod, oldMethod);
            } catch (e) {
                logger.error('[SummaryMethodSelector] Callback error:', e);
            }
        });

        // Also dispatch a custom event
        document.dispatchEvent(new CustomEvent('summaryMethodChanged', {
            detail: { newMethod, oldMethod, effective: this.getEffectiveMethod() }
        }));
    }

    /**
     * Render selector dropdown
     * @param {Object} options - Rendering options
     * @param {string} [options.id] - Element ID
     * @param {string} [options.size='normal'] - Size: 'small', 'normal', 'large'
     * @param {boolean} [options.showDescriptions=false] - Show method descriptions
     * @param {boolean} [options.showTrust=true] - Show trust indicators
     * @returns {string} HTML string
     */
    render(options = {}) {
        const {
            id = `method-selector-${Date.now()}`,
            size = 'normal',
            showDescriptions = false,
            showTrust = true
        } = options;

        const methods = summaryMethodRegistry.getAll().filter(m => m.type !== 'cached');
        const sizeClass = size === 'small' ? 'form-select-sm' : (size === 'large' ? 'form-select-lg' : '');

        // Build auto option description
        const autoResolved = this._resolveAutoMethod();
        const autoLabel = this.aiAvailable 
            ? `Auto (${autoResolved.methodName || 'Best Available'})` 
            : 'Auto (No AI - Template/Extractive)';

        return `
            <div class="summary-method-selector" data-selector-id="${id}">
                <label for="${id}" class="form-label small text-muted mb-1">
                    <i class="fas fa-magic me-1"></i>Summarization Method
                </label>
                <select class="form-select ${sizeClass}" id="${id}" 
                        onchange="window.VITAI?.summaryMethodSelector?.setSelection(this.value)">
                    <option value="auto" ${this.currentSelection === 'auto' ? 'selected' : ''}>
                        🔄 ${autoLabel}
                    </option>
                    <optgroup label="Available Methods">
                        ${methods.map(method => this._renderOption(method, showTrust)).join('')}
                    </optgroup>
                </select>
                ${showDescriptions ? this._renderDescriptionBox() : ''}
                ${!this.aiAvailable ? this._renderAIWarning() : ''}
            </div>
        `;
    }

    /**
     * Render a single option
     * @private
     */
    _renderOption(method, showTrust) {
        const trust = trustPolicy.getTrustConfig(method.trustLevel);
        const disabled = method.requiresAI && !this.aiAvailable;
        const selected = this.currentSelection === method.id;
        const trustLabel = showTrust ? ` [${trust.emoji} ${trust.label}]` : '';
        const aiIndicator = method.requiresAI ? ' 🤖' : '';
        const disabledAttr = disabled ? 'disabled' : '';
        const disabledLabel = disabled ? ' (AI Required)' : '';

        return `
            <option value="${method.id}" ${selected ? 'selected' : ''} ${disabledAttr}>
                ${method.name}${trustLabel}${aiIndicator}${disabledLabel}
            </option>
        `;
    }

    /**
     * Render description box that updates with selection
     * @private
     */
    _renderDescriptionBox() {
        const currentMethod = this.currentSelection === 'auto' 
            ? summaryMethodRegistry.get(this._resolveAutoMethod().method)
            : summaryMethodRegistry.get(this.currentSelection);
        
        if (!currentMethod) return '';

        const trust = trustPolicy.getTrustConfig(currentMethod.trustLevel);

        return `
            <div class="method-description mt-2 p-2 rounded bg-body-tertiary small">
                <div class="d-flex align-items-center gap-2 mb-1">
                    <i class="${currentMethod.icon} text-${currentMethod.color}"></i>
                    <strong>${currentMethod.name}</strong>
                    <span class="${trust.badgeClass}">${trust.emoji} ${trust.label}</span>
                </div>
                <p class="text-muted mb-0">${currentMethod.description}</p>
            </div>
        `;
    }

    /**
     * Render AI unavailable warning
     * @private
     */
    _renderAIWarning() {
        return `
            <div class="ai-warning mt-2 p-2 rounded bg-warning-subtle border border-warning-subtle small">
                <i class="fas fa-exclamation-triangle text-warning me-1"></i>
                <strong>AI Unavailable:</strong> BART and LLM methods require AI to be loaded.
                <br><small class="text-muted">Template and Extractive methods are always available.</small>
            </div>
        `;
    }

    /**
     * Render a compact inline selector (for tight spaces)
     * @param {string} [id] - Element ID
     * @returns {string} HTML string
     */
    renderCompact(id = `method-selector-compact-${Date.now()}`) {
        const methods = summaryMethodRegistry.getAll().filter(m => m.type !== 'cached');
        
        return `
            <div class="summary-method-selector-compact d-inline-flex align-items-center gap-1" data-selector-id="${id}">
                <select class="form-select form-select-sm" id="${id}" style="width: auto;"
                        onchange="window.VITAI?.summaryMethodSelector?.setSelection(this.value)"
                        title="Select summarization method">
                    <option value="auto" ${this.currentSelection === 'auto' ? 'selected' : ''}>Auto</option>
                    ${methods.map(method => {
                        const disabled = method.requiresAI && !this.aiAvailable;
                        const selected = this.currentSelection === method.id;
                        return `<option value="${method.id}" ${selected ? 'selected' : ''} ${disabled ? 'disabled' : ''}>
                            ${method.name}
                        </option>`;
                    }).join('')}
                </select>
            </div>
        `;
    }

    /**
     * Render button group selector (alternative UI)
     * @returns {string} HTML string
     */
    renderButtonGroup() {
        const methods = summaryMethodRegistry.getAll().filter(m => m.type !== 'cached');

        return `
            <div class="summary-method-selector-buttons btn-group btn-group-sm" role="group" aria-label="Summarization method">
                <input type="radio" class="btn-check" name="summaryMethod" id="method-auto" value="auto" 
                       ${this.currentSelection === 'auto' ? 'checked' : ''}
                       onchange="window.VITAI?.summaryMethodSelector?.setSelection('auto')">
                <label class="btn btn-outline-primary" for="method-auto" title="Automatically select best method">
                    <i class="fas fa-magic"></i> Auto
                </label>
                
                ${methods.map(method => {
                    const disabled = method.requiresAI && !this.aiAvailable;
                    const trust = trustPolicy.getTrustConfig(method.trustLevel);
                    return `
                        <input type="radio" class="btn-check" name="summaryMethod" id="method-${method.id}" 
                               value="${method.id}"
                               ${this.currentSelection === method.id ? 'checked' : ''}
                               ${disabled ? 'disabled' : ''}
                               onchange="window.VITAI?.summaryMethodSelector?.setSelection('${method.id}')">
                        <label class="btn btn-outline-${method.color}" for="method-${method.id}" 
                               title="${method.description} (${trust.label})"
                               ${disabled ? 'style="opacity: 0.5;"' : ''}>
                            <i class="${method.icon}"></i>
                        </label>
                    `;
                }).join('')}
            </div>
        `;
    }

    /**
     * Update all selector UIs to reflect current state
     * @private
     */
    _updateAllSelectors() {
        document.querySelectorAll('.summary-method-selector select, .summary-method-selector-compact select').forEach(select => {
            select.value = this.currentSelection;
            
            // Update disabled states
            const options = select.querySelectorAll('option');
            options.forEach(option => {
                const methodId = option.value;
                if (methodId !== 'auto') {
                    const method = summaryMethodRegistry.get(methodId);
                    if (method && method.requiresAI && !this.aiAvailable) {
                        option.disabled = true;
                    } else {
                        option.disabled = false;
                    }
                }
            });
        });

        // Update button groups
        document.querySelectorAll('.summary-method-selector-buttons input').forEach(input => {
            const methodId = input.value;
            if (methodId !== 'auto') {
                const method = summaryMethodRegistry.get(methodId);
                if (method && method.requiresAI && !this.aiAvailable) {
                    input.disabled = true;
                } else {
                    input.disabled = false;
                }
            }
            input.checked = methodId === this.currentSelection;
        });
    }

    /**
     * Initialize selector from a container element
     * @param {HTMLElement} container 
     */
    initFromContainer(container) {
        const select = container.querySelector('select');
        if (select && select.value) {
            this.currentSelection = select.value;
        }
    }
}

// Singleton instance
export const summaryMethodSelector = new SummaryMethodSelector();
export default summaryMethodSelector;
