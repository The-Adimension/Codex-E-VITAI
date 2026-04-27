/**
 * @file AppLifecycle.js
 * @description Centralized application lifecycle and initialization coordinator.
 * Manages initialization phases and dependency resolution.
 * @module Technology/AppLifecycle
 */

import logger from './Logger.js';

class AppLifecycle {
    constructor() {
        this.phases = {
            SECURITY_BOOT: 'security_boot', // Cryptographic checks (C16)
            PRIVACY_CONSENT: 'privacy_consent', // Privacy consent check (C2)
            REGULATION: 'regulation',     // Regulation rules engine
            CORE: 'core',           // Essential DOM/UI setup
            DATA: 'data',           // Data repositories and sources
            INFORMATICS: 'informatics', // Analysis and visualization
            TEMPLATES: 'templates',   // DOM Templates (Must run early)
            DEVICE: 'device',       // Device capability detection
            OFFLINE_SETUP: 'offline_setup', // Setup SW
            AI_WORKER: 'ai_worker', // Web Worker setup
            AI_MODEL: 'ai_model',   // Model loading (deferred)
            PROGRESSIVE_ENHANCEMENT: 'progressive_enhancement',
            UI_POLISH: 'ui_polish'  // Tooltips, badges, etc.
        };

        // Compatibility support: Map numeric phases to phase names (compatibility)
        this.phaseMap = {
            0: 'device',     // Critical device info
            1: 'core',       // Core UI
            2: 'ui_polish',  // Features
            3: 'ui_polish'   // Polish (same as features)
        };

        this.completed = new Set();
        this.callbacks = new Map();
        this.errors = [];
    }

    /**
     * Register a callback for a specific phase (Legacy compatibility wrapper).
     * @param {string} name - Name of the task.
     * @param {Function} callback - Function to execute.
     * @param {number} phaseNum - Numeric phase ID.
     * @param {string} [dependency] - Optional dependency (unused in this version).
     */
    register(name, callback, phaseNum = 1, dependency = null) {
        const phase = this.phaseMap[phaseNum] || 'ui_polish';
        this.onPhase(phase, callback, name);
    }

    /**
     * Register a callback for a specific phase.
     * @param {string} phase - Phase name.
     * @param {Function} callback - Function to execute.
     * @param {string} [name] - Name of the task.
     */
    onPhase(phase, callback, name = 'anonymous') {
        if (!this.callbacks.has(phase)) {
            this.callbacks.set(phase, []);
        }
        this.callbacks.get(phase).push({ callback, name });
    }

    /**
     * Alias for onPhase - register a callback for a specific phase.
     * @param {string} phase - Phase name (e.g., 'CORE', 'DEVICE', 'UI_POLISH').
     * @param {Function} callback - Async function to execute during phase.
     */
    registerPhase(phase, callback) {
        // Map phase names to internal phase values
        const phaseKey = this.phases[phase] || phase.toLowerCase();
        this.onPhase(phaseKey, callback, phase);
    }

    /**
     * Mark a phase as complete.
     * @param {string} phase 
     */
    completePhase(phase) {
        this.completed.add(phase);
        logger.info(`[AppLifecycle] Phase '${phase}' completed`);
    }

    /**
     * Check if a phase is complete.
     * @param {string} phase 
     * @returns {boolean}
     */
    isPhaseComplete(phase) {
        return this.completed.has(phase);
    }

    /**
     * Run all callbacks for a phase with error isolation.
     * @param {string} phase 
     */
    async runPhase(phase) {
        const callbacks = this.callbacks.get(phase) || [];
        logger.info(`[AppLifecycle] Running phase '${phase}' with ${callbacks.length} callbacks`);

        for (const { callback, name } of callbacks) {
            try {
                await callback();
                logger.debug(`[AppLifecycle] '${name}' completed in phase '${phase}'`);
            } catch (error) {
                // Log error but continue with other callbacks
                logger.error(`[AppLifecycle] '${name}' failed in phase '${phase}':`, error);
                this.errors.push({ phase, name, error: error.message });
            }
        }

        this.completePhase(phase);
    }

    /**
     * Master initialization sequence.
     */
    async initialize() {
        const startTime = performance.now();
        logger.info('[AppLifecycle] Starting master initialization...');

        try {
            // Priority 0: Security & Boot checking (C16)
            await this.runPhase(this.phases.SECURITY_BOOT);

            // Priority 1: User Privacy Consent (C2)
            await this.runPhase(this.phases.PRIVACY_CONSENT);

            // Priority 2: Regulation & Policies (C6)
            await this.runPhase(this.phases.REGULATION);

            // Priority 3: DOM Extraction (C10)
            await this.runPhase(this.phases.TEMPLATES);

            // Core UI Setup
            await this.runPhase(this.phases.CORE);

            // Data Repositories and Sources
            await this.runPhase(this.phases.DATA);

            // Informatics (Analysis and Visualization)
            await this.runPhase(this.phases.INFORMATICS);

            // Device Detection (needed before AI decisions)
            await this.runPhase(this.phases.DEVICE);

            // Progressive Enhancement (Offline SW setup + Error boundaries)
            await this.runPhase(this.phases.PROGRESSIVE_ENHANCEMENT);
            this.runPhase(this.phases.OFFLINE_SETUP).catch(e => logger.warn('[AppLifecycle] Offline SW failed:', e));

            // AI Worker Setup (non-blocking)
            // Don't await - let it run in background
            this.runPhase(this.phases.AI_WORKER).catch(e => {
                logger.warn('[AppLifecycle] AI Worker phase had issues:', e);
            });

            // UI Polish
            await this.runPhase(this.phases.UI_POLISH);

            // AI Model loading is intentionally NOT auto-started
            // User must click to load for privacy/bandwidth reasons

            const duration = (performance.now() - startTime).toFixed(0);
            logger.info(`[AppLifecycle] Initialization complete in ${duration}ms`);

            if (this.errors.length > 0) {
                logger.warn(`[AppLifecycle] ${this.errors.length} non-fatal errors during init:`, this.errors);
            }

        } catch (error) {
            logger.error('[AppLifecycle] Critical initialization error:', error);
            if (typeof window.showToast === 'function') {
                window.showToast('Some features may not work correctly. Try refreshing the page.', 'warning');
            }
        }
    }
}

// Singleton Instance
const appLifecycle = new AppLifecycle();

// Global Exposure
if (typeof window !== 'undefined') {
    window.appLifecycle = appLifecycle;
    window.InitializationCoordinator = appLifecycle; // Maintains API compatibility
}

export default appLifecycle;
