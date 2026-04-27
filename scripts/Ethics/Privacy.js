/**
 * @file Privacy.js
 * @description Unified privacy and consent management for VITAI.
 * Consolidates: PrivacyConsentManager, ConsentManager, PrivacyManager
 * Handles first-run consent modal, granular privacy controls, badge consent, and settings storage.
 * Integrates with RegulationEngine for regulatory compliance enforcement.
 * @module Ethics/Privacy
 */

import logger from '../Technology/Logger.js';
import auditLogger from './Audit.js';

// ============================================================================
// C6 FIX — CANONICAL CONSENT KEYS & REGULATION-DRIVEN DEFAULTS
// ----------------------------------------------------------------------------
// Two stores existed historically:
//   - 'vitai-boot-consent'    (set by index.html boot modal; canonical entry gate;
//                              shape: { accepted, version, timestamp, regulation,
//                              sessionId, explicitRegulationChoice })
//   - 'vitai-privacy-consent' (set by Privacy.js; granular feature toggles;
//                              shape: { analytics, aiProcessing, dataRetention,
//                              errorReporting, personalization, networkAccess })
// They could drift, causing a second consent modal after the boot modal.
// C6 unifies READS through a single `consent` accessor and reconciles the two
// stores at initialize() time using REGULATION_DEFAULTS instead of re-prompting.
// No store is deleted (medical-research compliance: granular prefs are real state).
// ============================================================================
const CONSENT_KEYS = Object.freeze({
    BOOT: 'vitai-boot-consent',
    PREFS: 'vitai-privacy-consent',
    PREFS_VERSION: 'vitai-consent-version',
    PREFS_TIMESTAMP: 'vitai-consent-timestamp'
});

// Regulation -> default granular preferences. Strict-by-default for medical use.
// All regulations keep aiProcessing=true (essential) and dataRetention=true
// (local cache for offline). Only HIPAA/baseline differ on personalization.
const REGULATION_DEFAULTS = Object.freeze({
    hipaa: { analytics: false, aiProcessing: true, dataRetention: true, errorReporting: false, personalization: false, networkAccess: true },
    gdpr:  { analytics: false, aiProcessing: true, dataRetention: true, errorReporting: false, personalization: false, networkAccess: true },
    ukgdpr:{ analytics: false, aiProcessing: true, dataRetention: true, errorReporting: false, personalization: false, networkAccess: true },
    ccpa:  { analytics: false, aiProcessing: true, dataRetention: true, errorReporting: false, personalization: true,  networkAccess: true },
    baseline: { analytics: false, aiProcessing: true, dataRetention: true, errorReporting: false, personalization: false, networkAccess: true }
});

function _safeParse(jsonOrNull) {
    if (!jsonOrNull) return null;
    try { return JSON.parse(jsonOrNull); } catch { return null; }
}

/**
 * Canonical consent accessor — the single read path for both stores.
 * All modules SHOULD route through `consent.*` rather than calling
 * `localStorage.getItem('vitai-*-consent')` directly. Existing direct reads
 * remain functional (same keys) and will be migrated incrementally.
 */
export const consent = Object.freeze({
    KEYS: CONSENT_KEYS,
    REGULATION_DEFAULTS,
    getBootRecord() { return _safeParse(localStorage.getItem(CONSENT_KEYS.BOOT)); },
    isAccepted() { return this.getBootRecord()?.accepted === true; },
    getRegulation() { return this.getBootRecord()?.regulation || 'baseline'; },
    getPreferences() {
        const stored = _safeParse(localStorage.getItem(CONSENT_KEYS.PREFS));
        return stored || REGULATION_DEFAULTS[this.getRegulation()] || REGULATION_DEFAULTS.baseline;
    },
    isGranted(feature) { return this.getPreferences()?.[feature] === true; },
    /** Returns true iff a granular pref store exists matching the running version. */
    hasFreshPrefs(currentVersion) {
        return localStorage.getItem(CONSENT_KEYS.PREFS) !== null
            && localStorage.getItem(CONSENT_KEYS.PREFS_VERSION) === currentVersion;
    }
});

// ============================================================================
// PRIVACY CONSENT MANAGER - Primary consent modal and preferences
// ============================================================================

class PrivacyConsentManager {
    constructor() {
        if (PrivacyConsentManager.instance) {
            return PrivacyConsentManager.instance;
        }
        PrivacyConsentManager.instance = this;

        this.consentGiven = false;
        this.consentVersion = '1.1.0';
        this.preferences = {
            analytics: false,
            aiProcessing: true,
            dataRetention: true,
            errorReporting: false,
            personalization: false,
            networkAccess: true
        };

        this.consentModal = null;
        this.consentBanner = null;
    }

    /**
     * Initialize privacy consent management.
     *
     * C6 FIX — Reconciliation flow (no second modal when boot consent is valid):
     *   1. Fresh granular prefs present at current version -> adopt and return.
     *   2. Boot consent record exists & accepted -> derive granular prefs from
     *      the user-chosen regulation (REGULATION_DEFAULTS), persist them,
     *      emit ONE `CONSENT_RECONCILED` audit event, return true (no modal).
     *   3. Otherwise (true cold start) -> fall back to legacy modal flow.
     *
     * This eliminates the prior bug where users who accepted the boot modal
     * were re-prompted by Privacy.js because the granular prefs key had not
     * been written yet (or its version differed from this.consentVersion).
     *
     * @returns {Promise<boolean>} True if consent is valid, false if consent needed.
     */
    async initialize() {
        // (1) Fresh granular prefs at current version — adopt directly.
        if (consent.hasFreshPrefs(this.consentVersion)) {
            const stored = _safeParse(localStorage.getItem(CONSENT_KEYS.PREFS));
            if (stored) {
                this.consentGiven = true;
                this.preferences = { ...this.preferences, ...stored };
                return true;
            }
        }

        // (2) Boot consent valid but granular prefs missing/stale — reconcile.
        const bootRecord = consent.getBootRecord();
        if (bootRecord?.accepted === true) {
            const regulation = bootRecord.regulation || 'baseline';
            const derived = REGULATION_DEFAULTS[regulation] || REGULATION_DEFAULTS.baseline;
            this.preferences = { ...this.preferences, ...derived };
            this.saveConsent();
            try {
                auditLogger.log('CONSENT_RECONCILED', {
                    source: 'boot-consent',
                    regulation,
                    derivedFrom: 'REGULATION_DEFAULTS',
                    bootVersion: bootRecord.version,
                    privacyVersion: this.consentVersion
                }, 'SYSTEM');
            } catch (e) { /* audit is best-effort */ }
            logger.info(`PrivacyConsentManager: Reconciled granular prefs from boot consent (regulation=${regulation})`);
            return true;
        }

        // (3) True cold start — show legacy modal (only path that ever displays it).
        return await this.showConsentModal();
    }

    /**
     * Show the privacy consent modal
     * @returns {Promise<boolean>} User's consent decision
     */
    async showConsentModal() {
        return new Promise((resolve) => {
            this.createConsentModal();
            this.consentModal.style.display = 'flex';

            document.getElementById('consent-accept-all').onclick = () => {
                this.preferences = {
                    analytics: true,
                    aiProcessing: true,
                    dataRetention: true,
                    errorReporting: true,
                    personalization: true,
                    networkAccess: true
                };
                this.saveConsent();
                this.consentModal.style.display = 'none';
                resolve(true);
            };

            document.getElementById('consent-essential-only').onclick = () => {
                this.preferences = {
                    analytics: false,
                    aiProcessing: true,
                    dataRetention: true,
                    errorReporting: false,
                    personalization: false,
                    networkAccess: true
                };
                this.saveConsent();
                this.consentModal.style.display = 'none';
                resolve(true);
            };

            document.getElementById('consent-customize').onclick = () => {
                this.showCustomizationOptions();
            };

            document.getElementById('consent-save-custom').onclick = () => {
                this.saveCustomPreferences();
                this.consentModal.style.display = 'none';
                resolve(true);
            };

            document.getElementById('consent-reject-all').onclick = () => {
                this.preferences = {
                    analytics: false,
                    aiProcessing: false,
                    dataRetention: false,
                    errorReporting: false,
                    personalization: false,
                    networkAccess: false
                };
                this.saveConsent();
                this.consentModal.style.display = 'none';
                resolve(false);
            };
        });
    }

    /**
     * Create the consent modal HTML
     */
    createConsentModal() {
        if (this.consentModal) return;

        const modal = document.createElement('div');
        modal.id = 'privacy-consent-modal';
        modal.className = 'privacy-consent-modal';
        modal.innerHTML = `
            <div class="privacy-consent-overlay">
                <div class="privacy-consent-dialog" role="dialog" aria-labelledby="consent-title" aria-describedby="consent-description">
                    <div class="privacy-consent-header">
                        <h2 id="consent-title">Privacy & Data Protection</h2>
                        <p id="consent-description">Help us improve VITAI while protecting your privacy. Choose what you're comfortable with.</p>
                    </div>

                    <div class="privacy-consent-body">
                        <div class="consent-section essential">
                            <div class="consent-section-header">
                                <i class="fas fa-shield-alt"></i>
                                <h3>Essential Features</h3>
                                <span class="required-badge">Required</span>
                            </div>
                            <p>Local AI processing and basic session management for core functionality.</p>
                        </div>

                        <div class="consent-section">
                            <div class="consent-section-header">
                                <i class="fas fa-chart-line"></i>
                                <h3>Analytics & Performance</h3>
                                <label class="consent-toggle">
                                    <input type="checkbox" id="consent-analytics">
                                    <span class="toggle-slider"></span>
                                </label>
                            </div>
                            <p>Anonymous usage statistics to help improve the application.</p>
                        </div>

                        <div class="consent-section">
                            <div class="consent-section-header">
                                <i class="fas fa-bug"></i>
                                <h3>Error Reporting</h3>
                                <label class="consent-toggle">
                                    <input type="checkbox" id="consent-error-reporting">
                                    <span class="toggle-slider"></span>
                                </label>
                            </div>
                            <p>Send anonymous error reports to help fix issues.</p>
                        </div>

                        <div class="consent-section">
                            <div class="consent-section-header">
                                <i class="fas fa-user-cog"></i>
                                <h3>Personalization</h3>
                                <label class="consent-toggle">
                                    <input type="checkbox" id="consent-personalization">
                                    <span class="toggle-slider"></span>
                                </label>
                            </div>
                            <p>Remember your preferences and customize your experience.</p>
                        </div>
                    </div>

                    <div class="privacy-consent-actions">
                        <button id="consent-reject-all" class="btn-consent btn-secondary">Reject All</button>
                        <button id="consent-customize" class="btn-consent btn-outline">Customize</button>
                        <button id="consent-essential-only" class="btn-consent btn-outline">Essential Only</button>
                        <button id="consent-accept-all" class="btn-consent btn-primary">Accept All</button>
                        <button id="consent-save-custom" class="btn-consent btn-primary d-none">Save Preferences</button>
                    </div>

                    <div class="privacy-consent-footer">
                        <a href="#" onclick="event.preventDefault(); window.privacyConsentManager?.showPrivacyPolicy()">Privacy Policy</a>
                        <a href="#" onclick="event.preventDefault(); window.privacyConsentManager?.showCookiePolicy()">Cookie Policy</a>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        this.consentModal = modal;
    }

    /**
     * Show customization options
     */
    showCustomizationOptions() {
        const actions = this.consentModal.querySelector('.privacy-consent-actions');
        actions.querySelectorAll('.btn-consent:not(#consent-save-custom)').forEach(btn => btn.classList.add('d-none'));
        document.getElementById('consent-save-custom').classList.remove('d-none');

        this.consentModal.querySelectorAll('.consent-toggle').forEach(toggle => {
            toggle.style.display = 'block';
        });
    }

    /**
     * Save custom preferences from toggles
     */
    saveCustomPreferences() {
        this.preferences = {
            analytics: document.getElementById('consent-analytics').checked,
            aiProcessing: true,
            dataRetention: true,
            errorReporting: document.getElementById('consent-error-reporting').checked,
            personalization: document.getElementById('consent-personalization').checked,
            networkAccess: true
        };
        this.saveConsent();
    }

    /**
     * Save consent to localStorage. C6: writes the canonical key triple.
     */
    saveConsent() {
        this.consentGiven = true;
        localStorage.setItem(CONSENT_KEYS.PREFS, JSON.stringify(this.preferences));
        localStorage.setItem(CONSENT_KEYS.PREFS_VERSION, this.consentVersion);
        localStorage.setItem(CONSENT_KEYS.PREFS_TIMESTAMP, Date.now());

        document.dispatchEvent(new CustomEvent('vitai:privacyConsentChanged', {
            detail: { preferences: this.preferences, consentGiven: true }
        }));
    }

    /**
     * Check if a specific privacy preference is granted
     * @param {string} preference - The preference to check
     * @returns {boolean}
     */
    isGranted(preference) {
        // First check user's preference
        const userAllowed = this.preferences[preference] === true;
        
        // Then check regulation requirements if RegulationEngine is available
        if (window.regulationEngine && window.regulationEngine.initialized) {
            const featureMap = {
                'analytics': 'analytics',
                'aiProcessing': 'aiProcessing',
                'dataRetention': 'dataRetention',
                'networkAccess': 'networkAccess'
            };
            const featureId = featureMap[preference];
            if (featureId) {
                const regulationAllowed = window.regulationEngine.canUseFeature(featureId);
                return userAllowed && regulationAllowed;
            }
        }
        
        return userAllowed;
    }

    /**
     * Update a privacy preference
     * @param {string} preference - The preference to update
     * @param {boolean} value - The new value
     */
    updatePreference(preference, value) {
        this.preferences[preference] = value;
        this.saveConsent();
    }

    /**
     * Show privacy policy
     */
    showPrivacyPolicy() {
        alert('Privacy Policy: VITAI processes data locally when possible and respects your privacy choices.');
    }

    /**
     * Show cookie policy
     */
    showCookiePolicy() {
        alert('Cookie Policy: VITAI uses minimal local storage for functionality and your preferences.');
    }

    /**
     * Reset all consent
     */
    resetConsent() {
        // C6: clear the canonical key triple (do NOT touch vitai-boot-consent here;
        // boot revocation is handled by VITAI_OS.revokeConsent which clears all VITAI keys).
        localStorage.removeItem(CONSENT_KEYS.PREFS);
        localStorage.removeItem(CONSENT_KEYS.PREFS_VERSION);
        localStorage.removeItem(CONSENT_KEYS.PREFS_TIMESTAMP);
        localStorage.removeItem('vitai_consent_prefs');
        this.consentGiven = false;
        this.preferences = {
            analytics: false,
            aiProcessing: true,
            dataRetention: true,
            errorReporting: false,
            personalization: false,
            networkAccess: true
        };
    }

    /**
     * Check if a specific privacy preference is granted (legacy compatibility)
     * @param {string} preference - The preference to check
     * @returns {boolean}
     */
    hasConsent(preference) {
        const keyMap = {
            'localProcessing': 'aiProcessing',
            'networkAccess': 'networkAccess',
            'dataRetention': 'dataRetention',
            'analytics': 'analytics'
        };
        const mappedKey = keyMap[preference] || preference;
        return this.preferences[mappedKey] === true;
    }

    /**
     * Get all current preferences
     * @returns {Object}
     */
    getPreferences() {
        return {
            ...this.preferences,
            localProcessing: this.preferences.aiProcessing,
            networkAccess: this.preferences.networkAccess
        };
    }
}

// ============================================================================
// CONSENT MANAGER - Backward-compatible API (delegates to PrivacyConsentManager)
// ============================================================================

class ConsentManager {
    constructor() {
        this._keyMap = {
            'analytics': 'analytics',
            'localProcessing': 'aiProcessing',
            'dataRetention': 'dataRetention',
            'networkAccess': 'networkAccess'
        };
        this._reverseKeyMap = {
            'analytics': 'analytics',
            'aiProcessing': 'localProcessing',
            'dataRetention': 'dataRetention',
            'networkAccess': 'networkAccess'
        };
    }

    /**
     * Initialize consent settings.
     */
    initialize() {
        logger.info('ConsentManager: Using consolidated PrivacyConsentManager');
    }

    /**
     * Check if a specific permission is granted.
     * @param {string} key - The permission key (legacy or new format).
     * @returns {boolean}
     */
    hasConsent(key) {
        const mappedKey = this._keyMap[key] || key;
        return privacyConsentManager.isGranted(mappedKey);
    }

    /**
     * Update a permission setting.
     * @param {string} key - The permission key.
     * @param {boolean} value - The new value.
     */
    updateConsent(key, value) {
        const mappedKey = this._keyMap[key] || key;
        const oldValue = privacyConsentManager.isGranted(mappedKey);
        
        privacyConsentManager.updatePreference(mappedKey, value);
        
        auditLogger.log('CONSENT_UPDATE', { 
            setting: key, 
            oldValue, 
            newValue: value 
        }, 'USER');
        
        logger.info(`ConsentManager: Updated ${key} to ${value}`);
    }

    /**
     * Get all current preferences in legacy format.
     * @returns {Object}
     */
    getPreferences() {
        const prefs = privacyConsentManager.getPreferences();
        return {
            analytics: prefs.analytics,
            localProcessing: prefs.aiProcessing,
            dataRetention: prefs.dataRetention,
            networkAccess: prefs.networkAccess
        };
    }
}

// ============================================================================
// PRIVACY MANAGER - Badge consent, settings storage
// ============================================================================

class PrivacyManager {
    constructor() {
        this.storageKey = 'VITAI_settings';
        this.consentKey = 'VITAI_privacy_consent';
    }

    /**
     * Show badge consent dialog for privacy-first loading.
     * @returns {Promise<boolean>} User consent decision.
     */
    showBadgeConsentDialog() {
        return new Promise((resolve) => {
            const dialog = document.createElement('div');
            dialog.className = 'privacy-consent-dialog';
            dialog.innerHTML = `
                <div class="consent-overlay"></div>
                <div class="consent-modal">
                    <div class="consent-header">
                        <i class="fas fa-shield-alt text-success me-2"></i>
                        <h5 class="mb-0">Privacy Notice: External Research Metrics</h5>
                    </div>
                    <div class="consent-body">
                        <p><strong>You've selected to display research metrics badges (Dimensions, Altmetric, PlumX, Scite).</strong></p>
                        <p>These badges require loading scripts from external services:</p>
                        <ul class="mb-3">
                            <li><strong>Dimensions</strong>: badge.dimensions.ai</li>
                            <li><strong>Altmetric</strong>: d1bxh8uas1mnw7.cloudfront.net</li>
                            <li><strong>PlumX</strong>: cdn.plu.mx</li>
                            <li><strong>Scite</strong>: cdn.scite.ai</li>
                        </ul>
                        <p class="text-muted small mb-3">
                            <i class="fas fa-info-circle me-1"></i>
                            Loading these scripts will connect to external servers to display citation metrics. 
                            This is the only external data loaded by VITAI for research metrics visualization.
                        </p>
                        <div class="alert alert-info small">
                            <i class="fas fa-lightbulb me-1"></i>
                            <strong>Privacy-First Alternative:</strong> You can decline and we'll show direct links 
                            to view metrics on each service's website instead (no external scripts loaded).
                        </div>
                    </div>
                    <div class="consent-footer">
                        <button class="btn btn-outline-secondary" id="btn-privacy-decline">
                            <i class="fas fa-times me-1"></i>Use Links Only (Privacy)
                        </button>
                        <button class="btn btn-primary" id="btn-privacy-accept">
                            <i class="fas fa-check me-1"></i>Load Badge Scripts
                        </button>
                    </div>
                </div>
            `;
            document.body.appendChild(dialog);

            dialog.querySelector('#btn-privacy-decline').addEventListener('click', () => {
                this._saveConsentDecision('badges', false);
                dialog.remove();
                resolve(false);
            });

            dialog.querySelector('#btn-privacy-accept').addEventListener('click', () => {
                this._saveConsentDecision('badges', true);
                dialog.remove();
                resolve(true);
            });

            logger.info('PrivacyManager: Badge consent dialog shown');
        });
    }

    /**
     * Save a consent decision to localStorage.
     * @param {string} type - Consent type (e.g., 'badges', 'analytics').
     * @param {boolean} consented - Whether user consented.
     */
    _saveConsentDecision(type, consented) {
        try {
            const consent = this._loadConsent();
            consent[type] = {
                consented,
                timestamp: Date.now()
            };
            localStorage.setItem(this.consentKey, JSON.stringify(consent));
            logger.info(`PrivacyManager: Consent for '${type}' set to ${consented}`);
        } catch (e) {
            logger.warn('PrivacyManager: Failed to save consent', e);
        }
    }

    /**
     * Load consent decisions from localStorage.
     * @returns {Object} Consent decisions object.
     */
    _loadConsent() {
        try {
            const saved = localStorage.getItem(this.consentKey);
            return saved ? JSON.parse(saved) : {};
        } catch (e) {
            return {};
        }
    }

    /**
     * Check if user has consented to a specific type.
     * @param {string} type - Consent type.
     * @returns {boolean|null} True/false if decision made, null if not asked.
     */
    hasConsent(type) {
        const consent = this._loadConsent();
        return consent[type]?.consented ?? null;
    }

    /**
     * Save current checkbox settings to localStorage.
     */
    saveCurrentSettings() {
        try {
            const selectedFields = [];
            document.querySelectorAll('input[type="checkbox"][id^="field-"]').forEach(cb => {
                if (cb.checked) {
                    selectedFields.push(cb.id.replace('field-', ''));
                }
            });

            const articlesCount = document.getElementById('article-count')?.value || 10;
            const settings = {
                selectedFields,
                articlesCount,
                savedAt: Date.now()
            };
            
            localStorage.setItem(this.storageKey, JSON.stringify(settings));
            logger.debug('PrivacyManager: Settings saved');
        } catch (e) {
            logger.warn('PrivacyManager: Failed to save settings', e);
        }
    }

    /**
     * Load saved settings from localStorage.
     * @returns {Object|null} Saved settings or null if none.
     */
    loadSavedSettings() {
        try {
            const savedSettings = localStorage.getItem(this.storageKey);
            if (!savedSettings) return null;
            
            const settings = JSON.parse(savedSettings);
            logger.debug('PrivacyManager: Settings loaded', settings);

            if (settings.selectedFields && Array.isArray(settings.selectedFields)) {
                settings.selectedFields.forEach(field => {
                    const checkbox = document.querySelector(`#field-${field}`);
                    if (checkbox) {
                        checkbox.checked = true;
                    }
                });
            }

            if (settings.articlesCount) {
                const articlesCountInput = document.getElementById('articles-count');
                if (articlesCountInput) {
                    articlesCountInput.value = settings.articlesCount;
                }
            }

            return settings;
        } catch (e) {
            logger.warn('PrivacyManager: Failed to load settings', e);
            return null;
        }
    }

    /**
     * Clear all application data from localStorage.
     * @param {boolean} showConfirmation - Whether to show toast confirmation.
     */
    clearAllData(showConfirmation = true) {
        try {
            localStorage.removeItem(this.storageKey);
            localStorage.removeItem(this.consentKey);
            localStorage.removeItem('app_errors');
            
            const keysToRemove = [];
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key && key.startsWith('ai_summary_')) {
                    keysToRemove.push(key);
                }
            }
            keysToRemove.forEach(key => localStorage.removeItem(key));
            
            logger.info('PrivacyManager: All application data cleared');
            
            if (showConfirmation && window.showToast) {
                window.showToast('All local data cleared successfully');
            }
        } catch (e) {
            logger.error('PrivacyManager: Failed to clear data', e);
        }
    }

    /**
     * Get storage usage statistics.
     * @returns {Object} Storage stats (itemCount, estimatedSize).
     */
    getStorageStats() {
        try {
            let totalSize = 0;
            let itemCount = 0;
            
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key) {
                    const value = localStorage.getItem(key);
                    if (value) {
                        totalSize += key.length + value.length;
                        itemCount++;
                    }
                }
            }
            
            return {
                itemCount,
                estimatedSize: `${(totalSize / 1024).toFixed(2)} KB`
            };
        } catch (e) {
            return { itemCount: 0, estimatedSize: '0 KB' };
        }
    }
}

// ============================================================================
// SINGLETON INSTANCES
// ============================================================================

const privacyConsentManager = new PrivacyConsentManager();
const consentManager = new ConsentManager();
const privacyManager = new PrivacyManager();

// Window registrations for global access
window.privacyConsentManager = privacyConsentManager;
window.consentManager = consentManager;
window.privacyManager = privacyManager;

// Exports
export { privacyConsentManager, consentManager, privacyManager };
export default privacyConsentManager;
