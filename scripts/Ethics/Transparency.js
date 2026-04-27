/**
 * @file Transparency.js
 * @description Real-time Privacy Dashboard and Trust Policy for transparent user communication.
 * Consolidates: PrivacyDashboard + TrustPolicy
 * Implements Privacy by Design and provides trust level framework for AI content.
 * @module Ethics/Transparency
 */

import logger from '../Technology/Logger.js';
import auditLogger from './Audit.js';
import { consentManager } from './Privacy.js';
import regulationEngine from './RegulationEngine.js';

// ============================================================================
// TRUST POLICY - Trust framework for AI-generated content
// ============================================================================

class TrustPolicy {
    constructor() {
        if (TrustPolicy.instance) {
            return TrustPolicy.instance;
        }
        TrustPolicy.instance = this;

        this.trustLevels = {
            highest: {
                level: 'highest',
                label: 'Verified',
                emoji: '🛡️',
                color: 'success',
                bgClass: 'bg-success',
                textClass: 'text-success',
                badgeClass: 'badge bg-success-subtle text-success border border-success-subtle',
                dotColor: '#198754',
                description: 'Zero hallucination risk. Content extracted directly from source.',
                medicalSafety: 'Safe for clinical reference',
                showWarning: false
            },
            high: {
                level: 'high',
                label: 'Reliable',
                emoji: '✅',
                color: 'success',
                bgClass: 'bg-success',
                textClass: 'text-success',
                badgeClass: 'badge bg-success-subtle text-success border border-success-subtle',
                dotColor: '#198754',
                description: 'Low hallucination risk. AI-generated but trained for accuracy.',
                medicalSafety: 'Suitable for research support',
                showWarning: false
            },
            medium: {
                level: 'medium',
                label: 'Cached',
                emoji: '💾',
                color: 'secondary',
                bgClass: 'bg-secondary',
                textClass: 'text-secondary',
                badgeClass: 'badge bg-secondary-subtle text-secondary border border-secondary-subtle',
                dotColor: '#6c757d',
                description: 'Previously generated content. Original method trust level applies.',
                medicalSafety: 'Review freshness before clinical use',
                showWarning: false
            },
            low: {
                level: 'low',
                label: 'Experimental',
                emoji: '⚠️',
                color: 'warning',
                bgClass: 'bg-warning',
                textClass: 'text-warning',
                badgeClass: 'badge bg-warning-subtle text-warning border border-warning-subtle',
                dotColor: '#ffc107',
                description: 'Higher hallucination risk. AI-generated creative content.',
                medicalSafety: 'Always verify against original source',
                showWarning: true
            }
        };
    }

    /**
     * Get trust configuration for a level
     * @param {string} level - 'highest' | 'high' | 'medium' | 'low'
     * @returns {TrustConfig}
     */
    getTrustConfig(level) {
        return this.trustLevels[level] || this.trustLevels.medium;
    }

    /**
     * Get trust badge HTML
     * @param {string} level - Trust level
     * @returns {string} HTML string
     */
    getTrustBadgeHTML(level) {
        const config = this.getTrustConfig(level);
        return `<span class="${config.badgeClass}" title="${config.description}">
            ${config.emoji} ${config.label}
        </span>`;
    }

    /**
     * Get trust dot indicator HTML
     * @param {string} level - Trust level
     * @returns {string} HTML string
     */
    getTrustDotHTML(level) {
        const config = this.getTrustConfig(level);
        return `<span class="trust-dot" 
            style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background-color: ${config.dotColor};"
            title="${config.label}: ${config.description}">
        </span>`;
    }

    /**
     * Get medical safety warning HTML (only for low trust)
     * @param {string} level - Trust level
     * @returns {string} HTML string or empty
     */
    getMedicalSafetyWarning(level) {
        const config = this.getTrustConfig(level);
        
        if (!config.showWarning) {
            return '';
        }

        return `
            <div class="alert alert-warning small py-2 px-3 mt-2 mb-0 d-flex align-items-start" role="alert">
                <i class="fas fa-exclamation-triangle me-2 mt-1 flex-shrink-0"></i>
                <div>
                    <strong>Medical Safety Notice:</strong> ${config.medicalSafety}. 
                    This AI-generated content may contain inaccuracies. 
                    <strong>Always verify against the original source.</strong>
                </div>
            </div>
        `;
    }

    /**
     * Get a short safety label
     * @param {string} level - Trust level
     * @returns {string}
     */
    getSafetyLabel(level) {
        const config = this.getTrustConfig(level);
        return config.medicalSafety;
    }

    /**
     * Check if level requires warning
     * @param {string} level - Trust level
     * @returns {boolean}
     */
    requiresWarning(level) {
        const config = this.getTrustConfig(level);
        return config.showWarning;
    }

    /**
     * Get all trust levels ordered by safety (safest first)
     * @returns {TrustConfig[]}
     */
    getAllLevels() {
        return ['highest', 'high', 'medium', 'low'].map(l => this.trustLevels[l]);
    }

    /**
     * Compare trust levels
     * @param {string} level1 
     * @param {string} level2 
     * @returns {number} -1 if level1 < level2, 0 if equal, 1 if level1 > level2
     */
    compareTrust(level1, level2) {
        const order = { highest: 4, high: 3, medium: 2, low: 1 };
        const val1 = order[level1] || 0;
        const val2 = order[level2] || 0;
        return val1 - val2;
    }

    /**
     * Get CSS custom properties for trust colors (for dynamic theming)
     * @returns {string} CSS string
     */
    getCSSVariables() {
        return `
            :root {
                --trust-highest: ${this.trustLevels.highest.dotColor};
                --trust-high: ${this.trustLevels.high.dotColor};
                --trust-medium: ${this.trustLevels.medium.dotColor};
                --trust-low: ${this.trustLevels.low.dotColor};
            }
        `;
    }
}

// ============================================================================
// PRIVACY DASHBOARD - Real-time privacy transparency UI
// ============================================================================

class PrivacyDashboard {
    constructor() {
        if (PrivacyDashboard.instance) {
            return PrivacyDashboard.instance;
        }
        PrivacyDashboard.instance = this;

        this.state = {
            dataProcessingLocal: true,
            externalConnections: [],
            dataStoredLocally: [],
            thirdPartyScripts: [],
            sessionData: {},
            privacyScore: 100
        };

        this.privacyCommitments = [
            {
                id: 'local-ai',
                icon: 'fa-brain',
                title: 'Local AI Processing',
                description: 'AI summarization uses WebGPU/WASM models that run in your browser. Text is processed locally without sending to external servers.',
                status: 'active',
                verifiable: true,
                linkedTo: 'You/Machine/LifecycleManager.js'
            },
            {
                id: 'no-accounts',
                icon: 'fa-user-slash',
                title: 'No Account Required',
                description: 'VITAI works without user accounts. Your preferences are stored locally in your browser.',
                status: 'active',
                verifiable: true,
                linkedTo: 'localStorage'
            },
            {
                id: 'transparent-external',
                icon: 'fa-globe',
                title: 'Transparent External Connections',
                description: 'External API calls (EuropePMC, PubMed, OpenAlex) are made only when you search. Badge scripts require explicit consent.',
                status: 'active',
                verifiable: true,
                linkedTo: 'Data/Sources/'
            },
            {
                id: 'data-control',
                icon: 'fa-trash-alt',
                title: 'Data Control',
                description: 'You can clear all locally stored data at any time using the controls below.',
                status: 'active',
                verifiable: true,
                linkedTo: 'clearAllData()'
            },
            {
                id: 'session-only',
                icon: 'fa-clock',
                title: 'Session-Based Processing',
                description: 'Search results, AI models, and processing data exist only in memory and are cleared when you close the tab.',
                status: 'active',
                verifiable: true,
                linkedTo: 'sessionStorage'
            }
        ];

        this.dataInventory = {
            localStorage: [
                { key: 'vitai_consent_prefs', purpose: 'Privacy control settings (analytics, network, history)', sensitive: false, userControl: true },
                { key: 'VITAI_privacy_consent', purpose: 'Badge script consent decision', sensitive: false, userControl: true },
                { key: 'VITAI_settings', purpose: 'UI field selections and article count', sensitive: false, userControl: true },
                { key: 'vitai_theme', purpose: 'Theme preference (light/dark)', sensitive: false, userControl: true }
            ],
            indexedDB: [
                { db: 'vitai_summaries', purpose: 'AI-generated summaries for articles', sensitive: false, userControl: true },
                { db: 'vitai_search_cache', purpose: 'Cached API responses for performance', sensitive: false, userControl: true },
                { db: 'vitai_audit_log', purpose: 'Audit trail of system actions (max 1000 entries, persistent)', sensitive: false, userControl: true }
            ],
            sessionStorage: [
                { key: 'vitai_session_*', purpose: 'Current session state and temporary data', sensitive: false, userControl: true }
            ],
            memory: [
                { type: 'Search Results', purpose: 'Display articles from API responses', lifetime: 'Until page close or new search', sensitive: false },
                { type: 'AI Model', purpose: 'Transformer model weights for local summarization', lifetime: 'Until page close', sensitive: false }
            ],
            externalApis: [
                { service: 'EuropePMC', domain: 'europepmc.org', purpose: 'Search and retrieve publication metadata', dataShared: 'Search query terms' },
                { service: 'PubMed', domain: 'eutils.ncbi.nlm.nih.gov', purpose: 'Fetch article abstracts and metadata', dataShared: 'Article PMIDs' },
                { service: 'OpenAlex', domain: 'api.openalex.org', purpose: 'Retrieve citation data', dataShared: 'Article DOIs' }
                // ArXiv intentionally omitted: disabled by default in
                // SourceRegistry due to missing CORS headers (C4). Re-add only
                // when the source is actually enabled to keep transparency
                // disclosures factually accurate.
            ]
        };

        this.dashboardElement = null;
        this.indicatorElement = null;
        this.isInitialized = false;
    }

    /**
     * Initialize the Privacy Dashboard
     */
    initialize() {
        if (this.isInitialized) return;

        this.createPrivacyIndicator();
        this.updatePrivacyScore();
        this.startMonitoring();
        
        // Listen for regulation changes
        window.addEventListener('regulationChanged', () => {
            this.updatePrivacyIndicatorRegulation();
            if (this.dashboardElement?.classList.contains('visible')) {
                this.refreshDashboard();
            }
        });

        window.addEventListener('conditionAnswered', () => {
            this.updateComplianceSummary();
        });
        
        this.isInitialized = true;
        logger.info('PrivacyDashboard: Initialized');
        auditLogger.log('PRIVACY_DASHBOARD_INIT', { score: this.state.privacyScore }, 'SYSTEM');
    }

    /**
     * Create the persistent privacy indicator in the UI
     */
    createPrivacyIndicator() {
        const indicator = document.getElementById('vitai-privacy-indicator');
        if (!indicator) {
            logger.warn('PrivacyDashboard: Header placeholder #vitai-privacy-indicator not found');
            return;
        }

        const activeReg = regulationEngine.getActiveRegulation();
        const regDetails = regulationEngine.getActiveRegulationDetails();
        const regLabel = regDetails ? regDetails.name : 'None';

        indicator.innerHTML = `
            <button class="privacy-indicator-btn" onclick="window.privacyDashboard.toggleDashboard()" title="Privacy Status">
                <i class="fas fa-shield-alt"></i>
                <span class="privacy-score">${this.state.privacyScore}</span>
                <span class="regulation-indicator">${regLabel}</span>
            </button>
        `;
        
        this.indicatorElement = indicator;
        this.updateIndicatorStatus();
    }

    /**
     * Update the regulation part of the privacy indicator
     */
    updatePrivacyIndicatorRegulation() {
        if (!this.indicatorElement) return;
        
        const regIndicator = this.indicatorElement.querySelector('.regulation-indicator');
        if (regIndicator) {
            const regDetails = regulationEngine.getActiveRegulationDetails();
            regIndicator.textContent = regDetails ? regDetails.name : 'None';
        }
    }

    /**
     * Update the indicator visual status
     */
    updateIndicatorStatus() {
        if (!this.indicatorElement) return;

        const btn = this.indicatorElement.querySelector('.privacy-indicator-btn');
        if (!btn) return;
        
        const score = this.state.privacyScore;

        btn.classList.remove('privacy-excellent', 'privacy-good', 'privacy-warning', 'privacy-alert');

        if (score >= 90) {
            btn.classList.add('privacy-excellent');
            btn.title = `Privacy: Excellent (${score}/100)`;
        } else if (score >= 70) {
            btn.classList.add('privacy-good');
            btn.title = `Privacy: Good (${score}/100)`;
        } else if (score >= 50) {
            btn.classList.add('privacy-warning');
            btn.title = `Privacy: Some external connections active (${score}/100)`;
        } else {
            btn.classList.add('privacy-alert');
            btn.title = `Privacy: Review your settings (${score}/100)`;
        }

        const scoreEl = btn.querySelector('.privacy-score');
        if (scoreEl) scoreEl.textContent = score;
    }

    /**
     * Calculate and update privacy score based on actual settings
     */
    updatePrivacyScore() {
        let score = 100;

        const prefs = consentManager.getPreferences();
        
        if (prefs.networkAccess) score -= 10;
        if (prefs.dataRetention) score -= 5;
        if (!prefs.localProcessing) score -= 15;

        score -= Math.min(20, this.state.externalConnections.length * 3);
        score -= Math.min(15, this.state.thirdPartyScripts.length * 5);

        this.state.privacyScore = Math.max(0, Math.min(100, score));
        this.updateIndicatorStatus();

        return this.state.privacyScore;
    }

    /**
     * Register an external connection
     * @param {string} service - Name of the service
     * @param {string} purpose - Why the connection is needed
     * @param {string} dataShared - What data is shared
     */
    registerExternalConnection(service, purpose, dataShared = 'None') {
        const connection = {
            service,
            purpose,
            dataShared,
            timestamp: new Date().toISOString(),
            id: crypto.randomUUID()
        };

        this.state.externalConnections.push(connection);
        this.updatePrivacyScore();

        auditLogger.log('EXTERNAL_CONNECTION', { service, purpose, dataShared }, 'SYSTEM');
        logger.info(`PrivacyDashboard: External connection registered - ${service}`);

        this.notifyConnectionChange(connection);

        return connection.id;
    }

    /**
     * Unregister an external connection
     * @param {string} connectionId - The connection ID to remove
     */
    unregisterExternalConnection(connectionId) {
        const index = this.state.externalConnections.findIndex(c => c.id === connectionId);
        if (index > -1) {
            const removed = this.state.externalConnections.splice(index, 1)[0];
            this.updatePrivacyScore();
            auditLogger.log('EXTERNAL_CONNECTION_CLOSED', { service: removed.service }, 'SYSTEM');
        }
    }

    /**
     * Register a third-party script load
     * @param {string} source - Script source domain
     * @param {string} purpose - Why it's loaded
     */
    registerThirdPartyScript(source, purpose) {
        this.state.thirdPartyScripts.push({
            source,
            purpose,
            timestamp: new Date().toISOString()
        });
        this.updatePrivacyScore();
        auditLogger.log('THIRD_PARTY_SCRIPT', { source, purpose }, 'SYSTEM');
    }

    /**
     * Toggle the privacy dashboard panel
     */
    toggleDashboard() {
        if (this.dashboardElement && this.dashboardElement.classList.contains('visible')) {
            this.closeDashboard();
        } else {
            this.openDashboard();
        }
    }

    /**
     * Open the privacy dashboard
     */
    openDashboard() {
        this.createDashboardPanel();
        this.dashboardElement.classList.add('visible');
        auditLogger.log('PRIVACY_DASHBOARD_OPENED', {}, 'USER');
    }

    /**
     * Close the privacy dashboard
     */
    closeDashboard() {
        if (this.dashboardElement) {
            this.dashboardElement.classList.remove('visible');
        }
    }

    /**
     * Create the full privacy dashboard panel
     */
    createDashboardPanel() {
        const existing = document.getElementById('vitai-privacy-dashboard');
        if (existing) existing.remove();

        const dashboard = document.createElement('div');
        dashboard.id = 'vitai-privacy-dashboard';
        dashboard.className = 'privacy-dashboard';
        dashboard.innerHTML = this.generateDashboardHTML();

        document.body.appendChild(dashboard);
        this.dashboardElement = dashboard;

        this.attachDashboardEvents();
    }

    /**
     * Generate the dashboard HTML
     */
    generateDashboardHTML() {
        const score = this.state.privacyScore;
        const scoreClass = score >= 90 ? 'excellent' : score >= 70 ? 'good' : score >= 50 ? 'warning' : 'alert';

        return `
            <div class="privacy-dashboard-overlay" onclick="window.privacyDashboard.closeDashboard()"></div>
            <div class="privacy-dashboard-panel">
                <header class="privacy-dashboard-header">
                    <div class="header-title">
                        <i class="fas fa-shield-alt"></i>
                        <h2>Privacy Dashboard</h2>
                    </div>
                    <div class="header-regulation-badge">
                        ${this.renderRegulationBadge()}
                    </div>
                    <button class="privacy-close-btn" onclick="window.privacyDashboard.closeDashboard()">
                        <i class="fas fa-times"></i>
                    </button>
                </header>

                ${this.renderRegulationSection()}

                <section class="privacy-score-section">
                    <div class="privacy-score-circle ${scoreClass}">
                        <span class="score-value">${score}</span>
                        <span class="score-label">Privacy Score</span>
                    </div>
                    <div class="privacy-score-description">
                        ${this.getScoreDescription(score)}
                    </div>
                </section>

                <section class="privacy-section">
                    <h3><i class="fas fa-check-double"></i> Privacy Commitments</h3>
                    <p class="section-note">These statements are verifiable through the application code.</p>
                    <div class="privacy-promises-grid">
                        ${this.privacyCommitments.map(p => this.renderPrivacyCommitment(p)).join('')}
                    </div>
                </section>

                <section class="privacy-section">
                    <h3><i class="fas fa-broadcast-tower"></i> Real-Time Privacy Status</h3>
                    <div class="privacy-status-grid">
                        <div class="status-item ${this.state.dataProcessingLocal ? 'status-good' : 'status-warning'}">
                            <i class="fas fa-microchip"></i>
                            <div class="status-info">
                                <span class="status-label">AI Processing</span>
                                <span class="status-value">${this.state.dataProcessingLocal ? 'Local (On Device)' : 'Cloud'}</span>
                            </div>
                        </div>
                        <div class="status-item ${this.state.externalConnections.length === 0 ? 'status-good' : 'status-info'}">
                            <i class="fas fa-globe"></i>
                            <div class="status-info">
                                <span class="status-label">External Connections</span>
                                <span class="status-value">${this.state.externalConnections.length} active</span>
                            </div>
                        </div>
                        <div class="status-item ${this.state.thirdPartyScripts.length === 0 ? 'status-good' : 'status-info'}">
                            <i class="fas fa-code"></i>
                            <div class="status-info">
                                <span class="status-label">Third-Party Scripts</span>
                                <span class="status-value">${this.state.thirdPartyScripts.length} loaded</span>
                            </div>
                        </div>
                    </div>
                </section>

                ${this.state.externalConnections.length > 0 ? `
                <section class="privacy-section">
                    <h3><i class="fas fa-link"></i> Active External Connections</h3>
                    <div class="connections-list">
                        ${this.state.externalConnections.map(c => `
                            <div class="connection-item">
                                <div class="connection-info">
                                    <strong>${c.service}</strong>
                                    <span class="connection-purpose">${c.purpose}</span>
                                    <span class="connection-data">Data shared: ${c.dataShared}</span>
                                </div>
                                <span class="connection-time">${this.formatTime(c.timestamp)}</span>
                            </div>
                        `).join('')}
                    </div>
                </section>
                ` : ''}

                <section class="privacy-section">
                    <h3><i class="fas fa-sliders-h"></i> Privacy Controls</h3>
                    <p class="section-note">These settings are saved in your browser.</p>
                    <div class="privacy-controls">
                        <div class="control-item">
                            <div class="control-info">
                                <i class="fas fa-network-wired"></i>
                                <div>
                                    <span class="control-label">Network Access for Search</span>
                                    <span class="control-description">Allow connections to EuropePMC, PubMed, and OpenAlex</span>
                                </div>
                            </div>
                            <label class="privacy-toggle">
                                <input type="checkbox" id="toggle-network" ${consentManager.hasConsent('networkAccess') ? 'checked' : ''}>
                                <span class="toggle-slider"></span>
                            </label>
                        </div>
                        <div class="control-item">
                            <div class="control-info">
                                <i class="fas fa-history"></i>
                                <div>
                                    <span class="control-label">Local Search History</span>
                                    <span class="control-description">Save search queries and preferences locally</span>
                                </div>
                            </div>
                            <label class="privacy-toggle">
                                <input type="checkbox" id="toggle-history" ${consentManager.hasConsent('dataRetention') ? 'checked' : ''}>
                                <span class="toggle-slider"></span>
                            </label>
                        </div>
                        <div class="control-item">
                            <div class="control-info">
                                <i class="fas fa-brain"></i>
                                <div>
                                    <span class="control-label">Local AI Processing</span>
                                    <span class="control-description">Run AI models locally in your browser</span>
                                </div>
                            </div>
                            <label class="privacy-toggle">
                                <input type="checkbox" id="toggle-local-ai" ${consentManager.hasConsent('localProcessing') ? 'checked' : ''}>
                                <span class="toggle-slider"></span>
                            </label>
                        </div>
                    </div>
                </section>

                <section class="privacy-actions">
                    <button class="privacy-action-btn btn-secondary" onclick="window.privacyDashboard.exportPrivacyReport()">
                        <i class="fas fa-download"></i> Export Privacy Report
                    </button>
                    <button class="privacy-action-btn btn-warning" onclick="window.privacyDashboard.clearAllData()">
                        <i class="fas fa-trash-alt"></i> Clear All My Data
                    </button>
                    <button class="privacy-action-btn btn-info" onclick="window.privacyDashboard.viewAuditLog()">
                        <i class="fas fa-clipboard-list"></i> View Audit Log
                    </button>
                </section>

                <footer class="privacy-dashboard-footer">
                    <p><i class="fas fa-info-circle"></i> VITAI processes data locally in your browser. External services are only contacted for search queries.</p>
                </footer>
            </div>
        `;
    }

    /**
     * Render the regulation badge for the header
     */
    renderRegulationBadge() {
        const activeId = regulationEngine.getActiveRegulation();
        const details = regulationEngine.getActiveRegulationDetails();
        
        if (!details) {
            return `<span class="regulation-badge regulation-none" title="No regulation selected">
                <i class="bi bi-shield"></i> None
            </span>`;
        }

        const badgeClass = activeId === 'baseline' ? 'regulation-baseline' : 
                          activeId === 'gdpr' ? 'regulation-gdpr' : 
                          activeId === 'hipaa' ? 'regulation-hipaa' : 
                          activeId === 'ccpa' ? 'regulation-ccpa' : 'regulation-default';

        return `<span class="regulation-badge ${badgeClass}" title="${details.fullName} (${details.jurisdiction})">
            <i class="bi bi-shield-check"></i> ${details.name} v${details.version}
        </span>`;
    }

    /**
     * Render the regulation section in the dashboard
     */
    renderRegulationSection() {
        const regulations = regulationEngine.getAvailableRegulations();
        const activeId = regulationEngine.getActiveRegulation();
        const report = regulationEngine.getComplianceReport();
        const categories = regulationEngine.getCategories();

        return `
            <section class="privacy-section regulation-section">
                <h3><i class="bi bi-clipboard-check"></i> Regulatory Framework</h3>
                <p class="section-note">Select the data protection regulation that applies to you. Settings will be enforced accordingly.</p>
                
                <div class="regulation-selector">
                    <label for="regulation-select">Active Regulation:</label>
                    <select id="regulation-select" class="form-select form-select-sm">
                        ${regulations.map(r => `
                            <option value="${r.id}" ${r.id === activeId ? 'selected' : ''}>
                                ${r.name} - ${r.jurisdiction}
                            </option>
                        `).join('')}
                    </select>
                </div>

                <div class="compliance-summary">
                    <div class="compliance-status ${report.isCompliant ? 'compliant' : 'non-compliant'}">
                        <i class="bi ${report.isCompliant ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill'}"></i>
                        <span>${report.isCompliant ? 'Compliant' : 'Non-Compliant'}</span>
                    </div>
                    <div class="compliance-progress">
                        <div class="progress" style="height: 8px;">
                            <div class="progress-bar ${report.isCompliant ? 'bg-success' : 'bg-warning'}" 
                                 style="width: ${report.requiredConditions > 0 ? (report.metConditions / report.requiredConditions * 100) : 100}%"></div>
                        </div>
                        <span class="compliance-count">${report.metConditions} / ${report.requiredConditions} required conditions met</span>
                    </div>
                </div>

                ${report.unmetConditions.length > 0 ? `
                <div class="unmet-conditions">
                    <strong><i class="bi bi-exclamation-circle"></i> Action Required:</strong>
                    <ul>
                        ${report.unmetConditions.slice(0, 5).map(c => `
                            <li>${c.label} <span class="condition-category">(${categories[c.category]?.label || c.category})</span></li>
                        `).join('')}
                        ${report.unmetConditions.length > 5 ? `<li>... and ${report.unmetConditions.length - 5} more</li>` : ''}
                    </ul>
                </div>
                ` : ''}

                <details class="condition-details">
                    <summary><i class="bi bi-list-check"></i> View All Conditions (${report.totalConditions})</summary>
                    <div class="conditions-by-category">
                        ${Object.entries(report.byCategory).map(([catId, cat]) => `
                            <div class="condition-category-group">
                                <h4><i class="bi ${categories[catId]?.icon || 'bi-check-square'}"></i> ${cat.label} (${cat.met}/${cat.total})</h4>
                                <div class="condition-list">
                                    ${cat.conditions.map(cond => this.renderConditionRow(cond)).join('')}
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </details>

                <div class="regulation-actions">
                    <button class="btn btn-sm btn-outline-secondary" onclick="window.privacyDashboard.exportComplianceTemplate()">
                        <i class="bi bi-download"></i> Export Template
                    </button>
                    <button class="btn btn-sm btn-outline-warning" onclick="window.privacyDashboard.resetRegulationAnswers()">
                        <i class="bi bi-arrow-counterclockwise"></i> Reset Answers
                    </button>
                </div>
            </section>
        `;
    }

    /**
     * Render a single condition row with appropriate input control
     */
    renderConditionRow(cond) {
        const condition = regulationEngine.getCondition(cond.id);
        if (!condition) return '';

        let inputHTML = '';
        const isDisabled = condition.valueType === 'not_applicable';

        switch (condition.valueType) {
            case 'boolean':
                inputHTML = `
                    <label class="privacy-toggle">
                        <input type="checkbox" 
                               data-condition-id="${cond.id}" 
                               ${cond.value === true ? 'checked' : ''}
                               ${isDisabled ? 'disabled' : ''}>
                        <span class="toggle-slider"></span>
                    </label>
                `;
                break;
            case 'number':
                inputHTML = `
                    <input type="number" 
                           class="form-control form-control-sm condition-number-input"
                           data-condition-id="${cond.id}"
                           value="${cond.value || condition.defaultValue || 0}"
                           min="${condition.minValue || 0}"
                           max="${condition.maxValue || 9999}"
                           ${isDisabled ? 'disabled' : ''}>
                `;
                break;
            case 'text':
            case 'date':
                inputHTML = `
                    <input type="${condition.valueType === 'date' ? 'date' : 'text'}" 
                           class="form-control form-control-sm condition-text-input"
                           data-condition-id="${cond.id}"
                           value="${cond.value || ''}"
                           ${isDisabled ? 'disabled' : ''}>
                `;
                break;
            case 'not_applicable':
                inputHTML = `<span class="condition-na">N/A</span>`;
                break;
            default:
                inputHTML = `<span class="condition-na">—</span>`;
        }

        const statusIcon = cond.isMet ? 'bi-check-circle-fill text-success' : 
                          condition.required ? 'bi-exclamation-circle-fill text-warning' : 'bi-circle text-muted';

        return `
            <div class="condition-row ${cond.required ? 'required' : ''} ${cond.isMet ? 'met' : ''}">
                <div class="condition-status">
                    <i class="bi ${statusIcon}"></i>
                </div>
                <div class="condition-info">
                    <span class="condition-label">${cond.label}${cond.required ? ' *' : ''}</span>
                    <span class="condition-description" title="${condition.description}">${condition.description}</span>
                    ${condition.legalBasis ? `<span class="condition-legal" title="Legal basis">${condition.legalBasis}</span>` : ''}
                </div>
                <div class="condition-input">
                    ${inputHTML}
                </div>
                <div class="condition-meta">
                    ${cond.answeredAt ? `<span class="answered-at" title="Last updated">${new Date(cond.answeredAt).toLocaleDateString()}</span>` : ''}
                </div>
            </div>
        `;
    }

    /**
     * Export compliance template as JSON
     */
    exportComplianceTemplate() {
        const template = regulationEngine.exportTemplate();
        const blob = new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `vitai-compliance-template-${regulationEngine.getActiveRegulation()}-${new Date().toISOString().split('T')[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);

        auditLogger.log('COMPLIANCE_TEMPLATE_EXPORTED', { regulation: regulationEngine.getActiveRegulation() }, 'USER');
        window.toastNotification?.show('Compliance template exported', 'success');
    }

    /**
     * Reset all regulation answers
     */
    resetRegulationAnswers() {
        if (confirm('This will reset all your compliance answers to defaults. Continue?')) {
            regulationEngine.resetAnswers();
            this.refreshDashboard();
            window.toastNotification?.show('Answers reset to defaults', 'info');
        }
    }

    /**
     * Render a privacy commitment item
     */
    renderPrivacyCommitment(commitment) {
        return `
            <div class="privacy-promise ${commitment.status}" data-linked="${commitment.linkedTo}">
                <div class="promise-icon">
                    <i class="fas ${commitment.icon}"></i>
                </div>
                <div class="promise-content">
                    <h4>${commitment.title}</h4>
                    <p>${commitment.description}</p>
                    ${commitment.linkedTo ? `<span class="promise-reference" title="Verifiable in: ${commitment.linkedTo}"><i class="fas fa-link"></i> ${commitment.linkedTo}</span>` : ''}
                </div>
                <div class="promise-status" title="Verifiable">
                    <i class="fas fa-check-circle"></i>
                </div>
            </div>
        `;
    }

    /**
     * Get factual description for privacy score
     */
    getScoreDescription(score) {
        if (score >= 90) {
            return '<span class="score-excellent"><i class="fas fa-check-circle"></i> Maximum privacy: All processing is local, no external connections active.</span>';
        } else if (score >= 70) {
            return '<span class="score-good"><i class="fas fa-thumbs-up"></i> Good privacy: Network access enabled for search. Data sent: query terms only.</span>';
        } else if (score >= 50) {
            return '<span class="score-warning"><i class="fas fa-exclamation-triangle"></i> Moderate: Multiple external connections active. Review active services below.</span>';
        } else {
            return '<span class="score-alert"><i class="fas fa-exclamation-circle"></i> Limited privacy: External scripts loaded. Check badge consent settings.</span>';
        }
    }

    /**
     * Format timestamp for display
     */
    formatTime(timestamp) {
        const date = new Date(timestamp);
        return date.toLocaleTimeString();
    }

    /**
     * Attach event listeners to dashboard controls
     */
    attachDashboardEvents() {
        // Regulation selector
        const regulationSelect = document.getElementById('regulation-select');
        if (regulationSelect) {
            regulationSelect.addEventListener('change', (e) => {
                regulationEngine.setActiveRegulation(e.target.value);
                this.refreshDashboard();
                window.toastNotification?.show(`Switched to ${e.target.value.toUpperCase()} regulation`, 'info');
            });
        }

        // Condition inputs - boolean toggles
        const conditionToggles = document.querySelectorAll('[data-condition-id]');
        conditionToggles.forEach(input => {
            input.addEventListener('change', (e) => {
                const conditionId = e.target.dataset.conditionId;
                let value;
                
                if (e.target.type === 'checkbox') {
                    value = e.target.checked;
                } else if (e.target.type === 'number') {
                    value = parseInt(e.target.value, 10);
                } else {
                    value = e.target.value;
                }
                
                regulationEngine.answerCondition(conditionId, value);
                this.updateComplianceSummary();
            });
        });

        const networkToggle = document.getElementById('toggle-network');
        if (networkToggle) {
            networkToggle.addEventListener('change', (e) => {
                consentManager.updateConsent('networkAccess', e.target.checked);
                this.updatePrivacyScore();
                this.refreshDashboard();
            });
        }

        const historyToggle = document.getElementById('toggle-history');
        if (historyToggle) {
            historyToggle.addEventListener('change', (e) => {
                consentManager.updateConsent('dataRetention', e.target.checked);
                this.updatePrivacyScore();
                this.refreshDashboard();
            });
        }

        const localAiToggle = document.getElementById('toggle-local-ai');
        if (localAiToggle) {
            localAiToggle.addEventListener('change', (e) => {
                consentManager.updateConsent('localProcessing', e.target.checked);
                this.updatePrivacyScore();
                this.refreshDashboard();
            });
        }
    }

    /**
     * Refresh dashboard content
     */
    refreshDashboard() {
        if (this.dashboardElement && this.dashboardElement.classList.contains('visible')) {
            this.createDashboardPanel();
            this.dashboardElement.classList.add('visible');
        }
    }

    /**
     * Update compliance summary without full refresh
     */
    updateComplianceSummary() {
        const report = regulationEngine.getComplianceReport();
        const summaryEl = document.querySelector('.compliance-summary');
        if (!summaryEl) return;

        const statusEl = summaryEl.querySelector('.compliance-status');
        if (statusEl) {
            statusEl.className = `compliance-status ${report.isCompliant ? 'compliant' : 'non-compliant'}`;
            statusEl.innerHTML = `
                <i class="bi ${report.isCompliant ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill'}"></i>
                <span>${report.isCompliant ? 'Compliant' : 'Non-Compliant'}</span>
            `;
        }

        const progressBar = summaryEl.querySelector('.progress-bar');
        if (progressBar) {
            const percent = report.requiredConditions > 0 ? (report.metConditions / report.requiredConditions * 100) : 100;
            progressBar.style.width = `${percent}%`;
            progressBar.className = `progress-bar ${report.isCompliant ? 'bg-success' : 'bg-warning'}`;
        }

        const countEl = summaryEl.querySelector('.compliance-count');
        if (countEl) {
            countEl.textContent = `${report.metConditions} / ${report.requiredConditions} required conditions met`;
        }
    }

    /**
     * Export a privacy report with factual data
     */
    exportPrivacyReport() {
        const report = {
            generatedAt: new Date().toISOString(),
            application: 'VITAI - Visual Intelligence Tool for AI',
            version: '1.0.0',
            privacyScore: this.state.privacyScore,
            privacyCommitments: this.privacyCommitments.map(c => ({
                title: c.title,
                description: c.description,
                linkedTo: c.linkedTo
            })),
            runtimeState: {
                localProcessing: this.state.dataProcessingLocal,
                activeExternalConnections: this.state.externalConnections.length,
                thirdPartyScriptsLoaded: this.state.thirdPartyScripts.length
            },
            userPreferences: consentManager.getPreferences(),
            dataInventory: this.dataInventory,
            recentAuditLog: auditLogger.getHistory().slice(0, 20).map(log => ({
                timestamp: log.timestamp,
                actor: log.actor,
                action: log.action
            }))
        };

        const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `vitai-privacy-report-${new Date().toISOString().split('T')[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);

        auditLogger.log('PRIVACY_REPORT_EXPORTED', {}, 'USER');
        window.toastNotification?.show('Privacy report downloaded', 'success');
    }

    /**
     * Clear all user data
     */
    clearAllData() {
        if (confirm('This will clear all VITAI data from your browser including preferences, search history, and cached data. Continue?')) {
            const keysToRemove = [];
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key && (key.startsWith('vitai') || key.startsWith('VITAI'))) {
                    keysToRemove.push(key);
                }
            }
            keysToRemove.forEach(key => localStorage.removeItem(key));

            sessionStorage.clear();

            auditLogger.log('ALL_DATA_CLEARED', { keysRemoved: keysToRemove.length }, 'USER');

            window.toastNotification?.show('All your data has been cleared', 'success');
            
            setTimeout(() => location.reload(), 1500);
        }
    }

    /**
     * View the audit log
     */
    viewAuditLog() {
        const logs = auditLogger.getHistory();
        
        const logModal = document.createElement('div');
        logModal.className = 'audit-log-modal';
        logModal.innerHTML = `
            <div class="audit-log-overlay" onclick="this.parentElement.remove()"></div>
            <div class="audit-log-panel">
                <header class="audit-log-header">
                    <h3><i class="fas fa-clipboard-list"></i> Audit Log</h3>
                    <button onclick="this.closest('.audit-log-modal').remove()"><i class="fas fa-times"></i></button>
                </header>
                <div class="audit-log-content">
                    ${logs.length === 0 ? '<p class="no-logs">No actions recorded yet.</p>' : `
                        <table class="audit-log-table">
                            <thead>
                                <tr>
                                    <th>Time</th>
                                    <th>Actor</th>
                                    <th>Action</th>
                                    <th>Details</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${logs.slice(0, 50).map(log => `
                                    <tr>
                                        <td>${new Date(log.timestamp).toLocaleString()}</td>
                                        <td><span class="actor-badge actor-${log.actor.toLowerCase()}">${log.actor}</span></td>
                                        <td>${log.action}</td>
                                        <td><code>${JSON.stringify(log.details).substring(0, 50)}...</code></td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    `}
                </div>
            </div>
        `;
        document.body.appendChild(logModal);
    }

    /**
     * Start monitoring for privacy events
     */
    startMonitoring() {
        document.addEventListener('vitai:privacyConsentChanged', (e) => {
            this.updatePrivacyScore();
        });

        this.monitorNetworkActivity();
    }

    /**
     * Monitor network activity for transparency
     */
    monitorNetworkActivity() {
        const originalFetch = window.fetch;
        window.fetch = async (...args) => {
            const url = args[0]?.toString() || args[0];
            
            if (url && !url.startsWith('/') && !url.startsWith(window.location.origin)) {
                try {
                    const domain = new URL(url).hostname;
                    const knownApis = ['europepmc.org', 'eutils.ncbi.nlm.nih.gov', 'api.openalex.org'];
                    const isKnownApi = knownApis.some(api => domain.includes(api));
                    
                    if (isKnownApi) {
                        logger.debug(`PrivacyDashboard: Known API request to ${domain}`);
                    } else {
                        logger.info(`PrivacyDashboard: External request to ${domain}`);
                    }
                } catch (e) {
                    // URL parsing failed, ignore
                }
            }
            
            return originalFetch.apply(window, args);
        };
    }

    /**
     * Notify about connection changes
     */
    notifyConnectionChange(connection) {
        if (this.dashboardElement?.classList.contains('visible')) {
            this.refreshDashboard();
        }
    }
}

// ============================================================================
// SINGLETON INSTANCES
// ============================================================================

const trustPolicy = new TrustPolicy();
const privacyDashboard = new PrivacyDashboard();

// Window registrations
window.trustPolicy = trustPolicy;
window.privacyDashboard = privacyDashboard;

// Exports
export { trustPolicy, privacyDashboard };
export default trustPolicy;
