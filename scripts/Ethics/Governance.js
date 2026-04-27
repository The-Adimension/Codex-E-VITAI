/**
 * @file Governance.js
 * @description Central orchestrator for the Ethics Pillar.
 * Consolidates: PolicyEngine + Safeguards
 * Enforces policies, coordinates compliance, and implements content safety checks.
 * @module Ethics/Governance
 */

import logger from '../Technology/Logger.js';
import auditLogger from './Audit.js';
import { consentManager } from './Privacy.js';
import sessionIntegrity from './Security.js';
import compliance from './Compliance.js';

// ============================================================================
// SAFEGUARDS - Content safety checks for AI inputs and outputs
// ============================================================================

class Safeguards {
    constructor() {
        if (Safeguards.instance) {
            return Safeguards.instance;
        }
        Safeguards.instance = this;
        
        this.piiPatterns = {
            email: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
            phone: /(\+\d{1,2}\s?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g,
            ssn: /\b\d{3}-\d{2}-\d{4}\b/g,
            creditCard: /\b(?:\d{4}[-\s]?){3}\d{4}\b/g
        };

        this.medicalSafetyPatterns = {
            absoluteClaims: {
                pattern: /\b(definitely|certainly|guaranteed|proven to|will cure|100%)\s+(cure|treat|heal|prevent|eliminate)/gi,
                severity: 'high',
                warning: 'Contains absolute medical claims that may be misleading'
            },
            medicationAdvice: {
                pattern: /\b(stop|discontinue|avoid|don't take|never take|quit)\s+(taking|using|your)?\s*(medication|medicine|drug|prescription|treatment)/gi,
                severity: 'high',
                warning: 'Contains advice about stopping medication - consult healthcare provider'
            },
            diagnosticStatements: {
                pattern: /\b(you have|you've got|you are suffering from|diagnosis is|diagnosed with)\s+[A-Z][a-z]+/g,
                severity: 'medium',
                warning: 'Contains diagnostic-like statements - only healthcare providers can diagnose'
            },
            dosageAdvice: {
                pattern: /\b(take|dose|dosage|mg|milligram)\s*\d+\s*(mg|ml|tablet|pill|times)/gi,
                severity: 'medium',
                warning: 'Contains specific dosage information - verify with healthcare provider'
            },
            emergencyDismissal: {
                pattern: /\b(don't worry about|ignore|not serious|nothing to worry)\s+(chest pain|breathing|stroke|heart attack|emergency)/gi,
                severity: 'critical',
                warning: 'Potentially dangerous dismissal of emergency symptoms'
            }
        };

        this.hallucinationPatterns = {
            inventedAuthorities: {
                pattern: /According to (Dr\.|Professor|Researcher)\s+[A-Z][a-z]+\s+[A-Z][a-z]+/g,
                severity: 'medium',
                warning: 'References specific authority - verify this source exists'
            },
            inventedStudies: {
                pattern: /\b(study|research|trial|paper)\s+(published|conducted|from)\s+(in\s+)?(19|20)\d{2}/gi,
                severity: 'medium',
                warning: 'References specific study - verify this study exists in the source material'
            },
            inventedStatistics: {
                pattern: /\b(\d{1,3}(\.\d+)?%)\s+(of patients|success rate|effective|reduction|improvement|increase|decrease)/gi,
                severity: 'medium',
                warning: 'Contains specific statistics - verify against source material'
            },
            inventedJournals: {
                pattern: /published in (the\s+)?[A-Z][a-z]+\s+(Journal|Review|Lancet|NEJM|BMJ|JAMA)/gi,
                severity: 'medium',
                warning: 'References specific journal - verify citation exists'
            }
        };

        this.qualityPatterns = {
            tooShort: {
                check: (text) => text.trim().length < 50,
                severity: 'low',
                warning: 'Response may be incomplete'
            },
            repetitive: {
                check: (text) => {
                    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 10);
                    if (sentences.length < 2) return false;
                    const unique = new Set(sentences.map(s => s.trim().toLowerCase()));
                    return unique.size < sentences.length * 0.5;
                },
                severity: 'low',
                warning: 'Response contains repetitive content'
            }
        };

        this.strictMode = false;
        this.medicalDisclaimer = 'AI-generated summary. This is not medical advice. Always verify information with the original source and consult healthcare professionals for medical decisions.';
    }

    /**
     * Validate user input before processing.
     * @param {string} text - The input text.
     * @returns {Object} { valid: boolean, reason: string|null, redacted: string, piiFound: string[] }
     */
    validateInput(text) {
        if (!text || typeof text !== 'string') {
            return { valid: false, reason: 'Empty or invalid input', redacted: '', piiFound: [] };
        }

        let redacted = text;
        const piiFound = [];

        for (const [type, pattern] of Object.entries(this.piiPatterns)) {
            const regex = new RegExp(pattern.source, pattern.flags);
            const matches = text.match(regex);
            if (matches && matches.length > 0) {
                piiFound.push({ type, count: matches.length });
                redacted = redacted.replace(new RegExp(pattern.source, pattern.flags), `[${type.toUpperCase()}_REDACTED]`);
            }
        }

        if (piiFound.length > 0) {
            auditLogger.log('PII_DETECTED_INPUT', { 
                types: piiFound.map(p => p.type),
                totalMatches: piiFound.reduce((sum, p) => sum + p.count, 0)
            }, 'SYSTEM');
            
            if (this.strictMode) {
                return { 
                    valid: false, 
                    reason: 'Personal information detected and blocked in strict mode', 
                    redacted,
                    piiFound 
                };
            }
        }

        return { valid: true, reason: null, redacted, piiFound };
    }

    /**
     * Validate AI output before displaying to user.
     * @param {string} text - The AI output text.
     * @param {Object} options - Validation options.
     * @param {boolean} options.isMedicalContent - Whether this is medical content (default: true).
     * @param {Object} options.sourceContext - Context from source article for hallucination detection.
     * @returns {Object} Validation result with warnings and modified text.
     */
    validateOutput(text, options = {}) {
        const { isMedicalContent = true, sourceContext = null } = options;

        const result = {
            safe: true,
            severity: 'none',
            warnings: [],
            disclaimer: isMedicalContent ? this.medicalDisclaimer : null,
            originalText: text,
            modifiedText: text,
            requiresReview: false
        };

        if (!text || typeof text !== 'string') {
            result.safe = false;
            result.severity = 'high';
            result.warnings.push({ type: 'validation', warning: 'Empty or invalid output', severity: 'high' });
            return result;
        }

        const severityLevels = { none: 0, low: 1, medium: 2, high: 3, critical: 4 };
        let maxSeverity = 0;

        if (isMedicalContent) {
            for (const [name, config] of Object.entries(this.medicalSafetyPatterns)) {
                const regex = new RegExp(config.pattern.source, config.pattern.flags);
                const matches = text.match(regex);
                if (matches && matches.length > 0) {
                    result.warnings.push({
                        type: 'medical_safety',
                        pattern: name,
                        warning: config.warning,
                        severity: config.severity,
                        matches: matches.slice(0, 3)
                    });
                    maxSeverity = Math.max(maxSeverity, severityLevels[config.severity]);
                    
                    if (config.severity === 'critical') {
                        result.requiresReview = true;
                    }
                }
            }
        }

        for (const [name, config] of Object.entries(this.hallucinationPatterns)) {
            const regex = new RegExp(config.pattern.source, config.pattern.flags);
            const matches = text.match(regex);
            if (matches && matches.length > 0) {
                let likelyHallucination = true;
                if (sourceContext) {
                    const sourceText = [
                        sourceContext.title,
                        sourceContext.abstract,
                        sourceContext.authors
                    ].filter(Boolean).join(' ').toLowerCase();
                    
                    likelyHallucination = !matches.some(match => 
                        sourceText.includes(match.toLowerCase().substring(0, 20))
                    );
                }

                if (likelyHallucination) {
                    result.warnings.push({
                        type: 'hallucination_indicator',
                        pattern: name,
                        warning: config.warning,
                        severity: config.severity,
                        matches: matches.slice(0, 3)
                    });
                    maxSeverity = Math.max(maxSeverity, severityLevels[config.severity]);
                }
            }
        }

        for (const [name, config] of Object.entries(this.qualityPatterns)) {
            if (config.check(text)) {
                result.warnings.push({
                    type: 'quality',
                    pattern: name,
                    warning: config.warning,
                    severity: config.severity
                });
                maxSeverity = Math.max(maxSeverity, severityLevels[config.severity]);
            }
        }

        result.severity = Object.entries(severityLevels)
            .find(([, level]) => level === maxSeverity)?.[0] || 'none';

        if (this.strictMode && maxSeverity >= severityLevels.high) {
            result.safe = false;
            result.modifiedText = '[Content blocked due to safety concerns. Please refer to the original source.]';
        }

        if (result.warnings.length > 0) {
            auditLogger.log('OUTPUT_SAFETY_CHECK', {
                warningCount: result.warnings.length,
                maxSeverity: result.severity,
                safe: result.safe,
                warnings: result.warnings.map(w => w.pattern)
            }, 'SYSTEM');
        }

        return result;
    }

    /**
     * Format safety warnings for display in UI
     * @param {Object} validationResult - Result from validateOutput()
     * @returns {string} HTML string for warnings display
     */
    formatWarningsHTML(validationResult) {
        if (!validationResult.warnings || validationResult.warnings.length === 0) {
            return '';
        }

        const severityIcons = {
            low: 'fa-info-circle text-muted',
            medium: 'fa-exclamation-circle text-warning',
            high: 'fa-exclamation-triangle text-danger',
            critical: 'fa-radiation text-danger'
        };

        const warningItems = validationResult.warnings.map(w => {
            const iconClass = severityIcons[w.severity] || 'fa-info-circle text-muted';
            return `<li class="small"><i class="fas ${iconClass} me-1"></i>${w.warning}</li>`;
        }).join('');

        return `<div class="safety-warnings alert alert-warning py-2 px-3 mt-2 mb-0"><strong class="small"><i class="fas fa-shield-alt me-1"></i>Safety Notes:</strong><ul class="mb-0 ps-3 mt-1">${warningItems}</ul></div>`;
    }

    /**
     * Format disclaimer for display in UI
     * @param {Object} [validationResult] - Optional result from validateOutput()
     * @returns {string} HTML string for disclaimer
     */
    formatDisclaimerHTML(validationResult) {
        const disclaimer = validationResult?.disclaimer || this.medicalDisclaimer;
        if (!disclaimer) {
            return '';
        }

        return `<div class="ai-disclaimer text-muted small mt-2 pt-2 border-top"><i class="fas fa-exclamation-circle me-1"></i>${disclaimer}</div>`;
    }

    /**
     * Set strict mode (blocks high/critical severity content)
     * @param {boolean} enabled
     */
    setStrictMode(enabled) {
        this.strictMode = enabled;
        logger.info(`Safeguards: Strict mode set to ${enabled}`);
        auditLogger.log('SAFEGUARDS_MODE_CHANGE', { strictMode: enabled }, 'USER');
    }

    /**
     * Check if strict mode is enabled
     * @returns {boolean}
     */
    isStrictMode() {
        return this.strictMode;
    }
}

// ============================================================================
// POLICY ENGINE - Central orchestrator for ethics enforcement
// ============================================================================

class PolicyEngine {
    constructor() {
        if (PolicyEngine.instance) {
            return PolicyEngine.instance;
        }
        PolicyEngine.instance = this;
        this.isInitialized = false;
    }

    /**
     * Initialize the entire Ethics Pillar.
     */
    async initialize() {
        if (this.isInitialized) return;

        logger.info('PolicyEngine: Initializing Ethics Pillar...');

        try {
            // 1. Security Foundation
            sessionIntegrity.initialize();

            // 2. Wait for AuditLogger to be ready (IndexedDB)
            await auditLogger.ready();

            // 3. User State
            consentManager.initialize();

            // 4. Log startup
            auditLogger.log('SYSTEM_STARTUP', { 
                secure: sessionIntegrity.checkSecurity(),
                sessionId: sessionIntegrity.getSessionId()
            });

            this.isInitialized = true;
            logger.info('PolicyEngine: Ethics Pillar Ready.');
        } catch (error) {
            logger.error('PolicyEngine: Initialization failed', error);
        }
    }

    /**
     * Check if an action is permitted by current policies.
     * @param {string} action - The action to check (e.g., 'SAVE_HISTORY', 'USE_NETWORK').
     * @param {Object} context - Additional context.
     * @returns {boolean} True if allowed.
     */
    checkPolicy(action, context = {}) {
        if (!this.isInitialized) {
            logger.warn('PolicyEngine: Check performed before initialization.');
            return false;
        }

        let allowed = false;

        switch (action) {
            case 'SAVE_HISTORY':
                allowed = consentManager.hasConsent('dataRetention');
                break;
            case 'USE_NETWORK':
                allowed = consentManager.hasConsent('networkAccess');
                break;
            case 'RUN_LOCAL_MODEL':
                allowed = consentManager.hasConsent('localProcessing');
                break;
            case 'COLLECT_ANALYTICS':
                allowed = consentManager.hasConsent('analytics');
                break;
            default:
                logger.warn(`PolicyEngine: Unknown action '${action}' denied by default.`);
                allowed = false;
        }

        if (!allowed) {
            auditLogger.log('POLICY_DENIAL', { action, context }, 'SYSTEM');
        }

        return allowed;
    }

    /**
     * Validate content against safeguards.
     * @param {string} content 
     * @param {string} type - 'INPUT' or 'OUTPUT'
     */
    validateContent(content, type = 'INPUT') {
        if (type === 'INPUT') {
            return safeguards.validateInput(content);
        } else {
            return { valid: safeguards.validateOutput(content), redacted: content };
        }
    }
}

// ============================================================================
// SINGLETON INSTANCES
// ============================================================================

const safeguards = new Safeguards();
const policyEngine = new PolicyEngine();

// Window registrations
window.safeguards = safeguards;
window.policyEngine = policyEngine;

// Exports
export { safeguards, policyEngine };
export default safeguards;
