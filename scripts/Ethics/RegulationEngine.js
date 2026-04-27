/**
 * @file RegulationEngine.js
 * @description Loads, validates, merges, and enforces regulatory compliance requirements.
 * Provides unified API for Ethics modules to query regulation conditions and user answers.
 * Supports GDPR, HIPAA, CCPA, and baseline privacy standards.
 * @module Ethics/RegulationEngine
 */

import logger from '../Technology/Logger.js';
import auditLogger from './Audit.js';

const STORAGE_KEY = 'vitai_regulation_template';
const TEMPLATE_VERSION = '1.0.0';

/**
 * @typedef {Object} Condition
 * @property {string} id - Unique condition identifier
 * @property {string} category - Category: consent | data_rights | data_handling | transparency
 * @property {string} label - Display label
 * @property {string} description - Detailed description
 * @property {'boolean'|'number'|'text'|'date'|'not_applicable'} valueType - Type of answer expected
 * @property {boolean} required - Whether this condition must be answered
 * @property {*} defaultValue - Default value if not answered
 * @property {string[]} appliesToFeatures - Features this condition governs
 * @property {string} [legalBasis] - Legal article/section reference
 */

/**
 * @typedef {Object} Answer
 * @property {*} value - The user's answer
 * @property {string} answeredAt - ISO timestamp when answered
 * @property {string} answeredBy - 'USER' | 'SYSTEM' | 'DEFAULT'
 * @property {string} source - Which regulation required this condition
 */

/**
 * @typedef {Object} Regulation
 * @property {string} id - Regulation ID (gdpr, hipaa, ccpa, baseline)
 * @property {string} name - Short name
 * @property {string} fullName - Full legal name
 * @property {string} jurisdiction - Geographic jurisdiction
 * @property {string} version - Regulation definition version
 * @property {string} lastUpdated - ISO date of last update
 * @property {boolean} enabled - Whether this regulation is available
 * @property {Condition[]} conditions - List of conditions
 * @property {Object} categories - Category definitions
 */

class RegulationEngine {
    constructor() {
        if (RegulationEngine.instance) {
            return RegulationEngine.instance;
        }
        RegulationEngine.instance = this;

        /** @type {Map<string, Regulation>} */
        this.regulations = new Map();
        
        /** @type {string|null} */
        this.activeRegulationId = null;
        
        /** @type {Map<string, Condition>} */
        this.mergedConditions = new Map();
        
        /** @type {Map<string, Answer>} */
        this.answers = new Map();
        
        /** @type {Object} */
        this.categories = {};
        
        this.initialized = false;
        this._initPromise = null;
    }

    /**
     * Initialize the regulation engine
     * Loads all regulation files and restores user answers
     * @returns {Promise<void>}
     */
    async initialize() {
        if (this.initialized) return;
        if (this._initPromise) return this._initPromise;

        this._initPromise = this._doInit();
        return this._initPromise;
    }

    async _doInit() {
        try {
            logger.info('RegulationEngine: Initializing...');

            // Load all regulation JSON files
            await this._loadRegulations();

            // Restore saved template (active regulation + answers)
            this._restoreTemplate();

            // Merge conditions from active regulation
            this._mergeConditions();

            this.initialized = true;
            logger.info(`RegulationEngine: Initialized with ${this.regulations.size} regulations. Active: ${this.activeRegulationId || 'none'}`);

        } catch (error) {
            logger.error('RegulationEngine: Initialization failed', error);
            // Fall back to baseline
            this.activeRegulationId = 'baseline';
            this._mergeConditions();
            this.initialized = true;
        }
    }

    /**
     * Load all regulation JSON files
     * @private
     */
    async _loadRegulations() {
        const regulationFiles = ['baseline', 'gdpr', 'ukgdpr', 'hipaa', 'ccpa'];
        
        for (const id of regulationFiles) {
            try {
                const response = await fetch(`./scripts/Ethics/Regulations/${id}.json`);
                if (!response.ok) {
                    logger.warn(`RegulationEngine: Failed to load ${id}.json (${response.status})`);
                    continue;
                }
                const regulation = await response.json();
                
                // Validate required fields
                if (regulation.id && regulation.conditions) {
                    this.regulations.set(regulation.id, regulation);
                    logger.debug(`RegulationEngine: Loaded ${regulation.name} (${regulation.conditions.length} conditions)`);
                }
            } catch (error) {
                logger.warn(`RegulationEngine: Error loading ${id}.json`, error);
            }
        }

        // Ensure baseline is always available
        if (!this.regulations.has('baseline')) {
            this.regulations.set('baseline', this._createFallbackBaseline());
        }
    }

    /**
     * Create fallback baseline if JSON fails to load
     * @private
     */
    _createFallbackBaseline() {
        return {
            id: 'baseline',
            name: 'Baseline',
            fullName: 'Baseline Privacy Standards',
            jurisdiction: 'Global',
            version: '1.0.0',
            lastUpdated: new Date().toISOString().split('T')[0],
            enabled: true,
            conditions: [
                { id: 'consent_withdraw', category: 'consent', label: 'Right to Withdraw', valueType: 'boolean', required: true, defaultValue: true, appliesToFeatures: ['all'] },
                { id: 'right_access', category: 'data_rights', label: 'Right to Access', valueType: 'boolean', required: true, defaultValue: true, appliesToFeatures: ['all'] },
                { id: 'right_deletion', category: 'data_rights', label: 'Right to Deletion', valueType: 'boolean', required: true, defaultValue: true, appliesToFeatures: ['all'] },
                { id: 'data_local_only', category: 'data_handling', label: 'Local Storage Only', valueType: 'boolean', required: true, defaultValue: true, appliesToFeatures: ['all'] },
                { id: 'transparency_audit', category: 'transparency', label: 'Audit Trail', valueType: 'boolean', required: true, defaultValue: true, appliesToFeatures: ['all'] }
            ],
            categories: {
                consent: { label: 'Consent', icon: 'bi-check-circle' },
                data_rights: { label: 'Data Rights', icon: 'bi-person-check' },
                data_handling: { label: 'Data Handling', icon: 'bi-database' },
                transparency: { label: 'Transparency', icon: 'bi-eye' }
            }
        };
    }

    /**
     * Restore saved template from localStorage
     * @private
     */
    _restoreTemplate() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) {
                const template = JSON.parse(saved);
                
                // Validate template version
                if (template.templateVersion === TEMPLATE_VERSION) {
                    this.activeRegulationId = template.activeRegulation || 'baseline';
                    
                    // Restore answers
                    if (template.answers) {
                        for (const [key, answer] of Object.entries(template.answers)) {
                            this.answers.set(key, answer);
                        }
                    }
                    
                    logger.debug(`RegulationEngine: Restored template with ${this.answers.size} answers`);
                } else {
                    logger.info('RegulationEngine: Template version mismatch, starting fresh');
                    this.activeRegulationId = 'baseline';
                }
            } else {
                this.activeRegulationId = 'baseline';
            }
        } catch (error) {
            logger.warn('RegulationEngine: Failed to restore template', error);
            this.activeRegulationId = 'baseline';
        }
    }

    /**
     * Merge conditions from active regulation
     * @private
     */
    _mergeConditions() {
        this.mergedConditions.clear();
        
        const regulation = this.regulations.get(this.activeRegulationId);
        if (!regulation) {
            logger.warn(`RegulationEngine: Unknown regulation ${this.activeRegulationId}, falling back to baseline`);
            this.activeRegulationId = 'baseline';
            return this._mergeConditions();
        }

        // Add all conditions from active regulation
        for (const condition of regulation.conditions) {
            this.mergedConditions.set(condition.id, {
                ...condition,
                sourceRegulation: regulation.id
            });
        }

        // Store categories
        this.categories = regulation.categories || {};

        logger.debug(`RegulationEngine: Merged ${this.mergedConditions.size} conditions from ${regulation.name}`);
    }

    /**
     * Save current template to localStorage
     * @private
     */
    _saveTemplate() {
        const template = {
            templateVersion: TEMPLATE_VERSION,
            activeRegulation: this.activeRegulationId,
            generatedAt: new Date().toISOString(),
            answers: Object.fromEntries(this.answers)
        };

        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(template));
        } catch (error) {
            logger.error('RegulationEngine: Failed to save template', error);
        }
    }

    // ========================================================================
    // PUBLIC API - Regulation Management
    // ========================================================================

    /**
     * Get all available regulations
     * @returns {Array<{id: string, name: string, fullName: string, jurisdiction: string}>}
     */
    getAvailableRegulations() {
        return Array.from(this.regulations.values())
            .filter(r => r.enabled !== false)
            .map(r => ({
                id: r.id,
                name: r.name,
                fullName: r.fullName,
                jurisdiction: r.jurisdiction,
                description: r.description,
                version: r.version,
                lastUpdated: r.lastUpdated,
                conditionCount: r.conditions.length
            }));
    }

    /**
     * Get currently active regulation ID
     * @returns {string|null}
     */
    getActiveRegulation() {
        return this.activeRegulationId;
    }

    /**
     * Get full details of active regulation
     * @returns {Regulation|null}
     */
    getActiveRegulationDetails() {
        return this.regulations.get(this.activeRegulationId) || null;
    }

    /**
     * Set active regulation
     * @param {string} regulationId - ID of regulation to activate
     * @returns {boolean} Success
     */
    setActiveRegulation(regulationId) {
        if (!this.regulations.has(regulationId)) {
            logger.warn(`RegulationEngine: Unknown regulation ${regulationId}`);
            return false;
        }

        const oldId = this.activeRegulationId;
        this.activeRegulationId = regulationId;
        this._mergeConditions();
        this._saveTemplate();

        // Audit log
        auditLogger.log('REGULATION_CHANGED', {
            from: oldId,
            to: regulationId
        }, 'USER');

        logger.info(`RegulationEngine: Active regulation changed to ${regulationId}`);
        
        // Dispatch event for UI updates
        window.dispatchEvent(new CustomEvent('regulationChanged', {
            detail: { oldId, newId: regulationId }
        }));

        return true;
    }

    // ========================================================================
    // PUBLIC API - Conditions
    // ========================================================================

    /**
     * Get all merged conditions
     * @returns {Condition[]}
     */
    getAllConditions() {
        return Array.from(this.mergedConditions.values());
    }

    /**
     * Get conditions by category
     * @param {string} category - Category ID
     * @returns {Condition[]}
     */
    getConditionsByCategory(category) {
        return Array.from(this.mergedConditions.values())
            .filter(c => c.category === category);
    }

    /**
     * Get a specific condition
     * @param {string} conditionId - Condition ID
     * @returns {Condition|null}
     */
    getCondition(conditionId) {
        return this.mergedConditions.get(conditionId) || null;
    }

    /**
     * Get all categories
     * @returns {Object}
     */
    getCategories() {
        return this.categories;
    }

    // ========================================================================
    // PUBLIC API - Answers
    // ========================================================================

    /**
     * Set user's answer for a condition
     * @param {string} conditionId - Condition ID
     * @param {*} value - Answer value
     * @returns {boolean} Success
     */
    answerCondition(conditionId, value) {
        const condition = this.mergedConditions.get(conditionId);
        if (!condition) {
            logger.warn(`RegulationEngine: Unknown condition ${conditionId}`);
            return false;
        }

        // Validate value type
        if (!this._validateValue(condition, value)) {
            logger.warn(`RegulationEngine: Invalid value type for ${conditionId}`);
            return false;
        }

        const answer = {
            value,
            answeredAt: new Date().toISOString(),
            answeredBy: 'USER',
            source: condition.sourceRegulation
        };

        this.answers.set(conditionId, answer);
        this._saveTemplate();

        // Audit log
        auditLogger.log('CONDITION_ANSWERED', {
            conditionId,
            value,
            regulation: this.activeRegulationId
        }, 'USER');

        // Dispatch event for UI updates
        window.dispatchEvent(new CustomEvent('conditionAnswered', {
            detail: { conditionId, answer }
        }));

        return true;
    }

    /**
     * Validate answer value against condition type
     * @private
     */
    _validateValue(condition, value) {
        switch (condition.valueType) {
            case 'boolean':
                return typeof value === 'boolean';
            case 'number':
                if (typeof value !== 'number') return false;
                if (condition.minValue !== undefined && value < condition.minValue) return false;
                if (condition.maxValue !== undefined && value > condition.maxValue) return false;
                return true;
            case 'text':
            case 'date':
                return typeof value === 'string';
            case 'not_applicable':
                return value === null || value === undefined;
            default:
                return true;
        }
    }

    /**
     * Get answer for a condition
     * @param {string} conditionId - Condition ID
     * @returns {Answer|null}
     */
    getAnswer(conditionId) {
        return this.answers.get(conditionId) || null;
    }

    /**
     * Get effective value for a condition (answer or default)
     * @param {string} conditionId - Condition ID
     * @returns {*} The value
     */
    getEffectiveValue(conditionId) {
        const answer = this.answers.get(conditionId);
        if (answer) return answer.value;

        const condition = this.mergedConditions.get(conditionId);
        return condition ? condition.defaultValue : null;
    }

    /**
     * Get all answers
     * @returns {Object}
     */
    getAllAnswers() {
        return Object.fromEntries(this.answers);
    }

    /**
     * Reset all answers
     */
    resetAnswers() {
        this.answers.clear();
        this._saveTemplate();

        auditLogger.log('ANSWERS_RESET', {
            regulation: this.activeRegulationId
        }, 'USER');

        window.dispatchEvent(new CustomEvent('answersReset'));
    }

    // ========================================================================
    // PUBLIC API - Compliance Checking
    // ========================================================================

    /**
     * Check if all required conditions are satisfied
     * @returns {boolean}
     */
    isCompliant() {
        for (const condition of this.mergedConditions.values()) {
            if (condition.required && condition.valueType !== 'not_applicable') {
                const value = this.getEffectiveValue(condition.id);
                if (value === null || value === undefined || value === false) {
                    return false;
                }
            }
        }
        return true;
    }

    /**
     * Get detailed compliance report
     * @returns {Object}
     */
    getComplianceReport() {
        const report = {
            regulation: this.activeRegulationId,
            regulationName: this.regulations.get(this.activeRegulationId)?.name || 'Unknown',
            generatedAt: new Date().toISOString(),
            templateVersion: TEMPLATE_VERSION,
            isCompliant: true,
            totalConditions: this.mergedConditions.size,
            requiredConditions: 0,
            metConditions: 0,
            unmetConditions: [],
            byCategory: {}
        };

        for (const condition of this.mergedConditions.values()) {
            // Initialize category
            if (!report.byCategory[condition.category]) {
                report.byCategory[condition.category] = {
                    label: this.categories[condition.category]?.label || condition.category,
                    total: 0,
                    required: 0,
                    met: 0,
                    conditions: []
                };
            }

            const cat = report.byCategory[condition.category];
            cat.total++;

            const effectiveValue = this.getEffectiveValue(condition.id);
            const answer = this.getAnswer(condition.id);
            
            const conditionStatus = {
                id: condition.id,
                label: condition.label,
                required: condition.required,
                valueType: condition.valueType,
                value: effectiveValue,
                answeredAt: answer?.answeredAt || null,
                answeredBy: answer?.answeredBy || 'DEFAULT',
                isMet: false
            };

            if (condition.valueType === 'not_applicable') {
                conditionStatus.isMet = true;
            } else if (condition.required) {
                report.requiredConditions++;
                cat.required++;
                
                if (effectiveValue !== null && effectiveValue !== undefined && effectiveValue !== false) {
                    conditionStatus.isMet = true;
                    report.metConditions++;
                    cat.met++;
                } else {
                    report.isCompliant = false;
                    report.unmetConditions.push({
                        id: condition.id,
                        label: condition.label,
                        category: condition.category
                    });
                }
            } else {
                // Non-required conditions
                if (effectiveValue !== null && effectiveValue !== undefined && effectiveValue !== false) {
                    conditionStatus.isMet = true;
                    cat.met++;
                }
            }

            cat.conditions.push(conditionStatus);
        }

        return report;
    }

    /**
     * Check if a specific feature is allowed by current regulation settings
     * @param {string} featureId - Feature ID (analytics, aiProcessing, dataRetention, networkAccess)
     * @returns {boolean}
     */
    canUseFeature(featureId) {
        // Get all conditions that apply to this feature
        for (const condition of this.mergedConditions.values()) {
            if (condition.appliesToFeatures.includes(featureId) || condition.appliesToFeatures.includes('all')) {
                if (condition.required) {
                    const value = this.getEffectiveValue(condition.id);
                    if (value === false || value === null || value === undefined) {
                        return false;
                    }
                }
            }
        }
        return true;
    }

    /**
     * Get conditions that block a feature
     * @param {string} featureId - Feature ID
     * @returns {Condition[]}
     */
    getBlockingConditions(featureId) {
        const blocking = [];
        
        for (const condition of this.mergedConditions.values()) {
            if (condition.appliesToFeatures.includes(featureId) || condition.appliesToFeatures.includes('all')) {
                if (condition.required) {
                    const value = this.getEffectiveValue(condition.id);
                    if (value === false || value === null || value === undefined) {
                        blocking.push(condition);
                    }
                }
            }
        }
        
        return blocking;
    }

    // ========================================================================
    // PUBLIC API - Export
    // ========================================================================

    /**
     * Export full compliance template as JSON
     * @returns {Object}
     */
    exportTemplate() {
        return {
            templateVersion: TEMPLATE_VERSION,
            exportedAt: new Date().toISOString(),
            activeRegulation: this.activeRegulationId,
            regulationDetails: this.regulations.get(this.activeRegulationId),
            answers: Object.fromEntries(this.answers),
            complianceReport: this.getComplianceReport()
        };
    }

    /**
     * Export template as downloadable JSON string
     * @returns {string}
     */
    exportAsJSON() {
        return JSON.stringify(this.exportTemplate(), null, 2);
    }

    /**
     * Import answers from a template
     * @param {Object} template - Template object
     * @returns {boolean} Success
     */
    importTemplate(template) {
        try {
            if (template.templateVersion !== TEMPLATE_VERSION) {
                logger.warn('RegulationEngine: Template version mismatch');
            }

            // Set regulation if present
            if (template.activeRegulation && this.regulations.has(template.activeRegulation)) {
                this.activeRegulationId = template.activeRegulation;
                this._mergeConditions();
            }

            // Import answers
            if (template.answers) {
                this.answers.clear();
                for (const [key, answer] of Object.entries(template.answers)) {
                    this.answers.set(key, answer);
                }
            }

            this._saveTemplate();

            auditLogger.log('TEMPLATE_IMPORTED', {
                regulation: this.activeRegulationId,
                answerCount: this.answers.size
            }, 'USER');

            return true;
        } catch (error) {
            logger.error('RegulationEngine: Import failed', error);
            return false;
        }
    }

    /**
     * Get template version
     * @returns {string}
     */
    getVersion() {
        return TEMPLATE_VERSION;
    }
}

// Singleton export
const regulationEngine = new RegulationEngine();
window.regulationEngine = regulationEngine;
export default regulationEngine;
