/**
 * @file main.js
 * @description Central entry point for the VITAI application.
 * Orchestrates the initialization of all subsystems using the DEITY framework.
 */

import logger from './Technology/Logger.js';
import appLifecycle from './Technology/AppLifecycle.js?v=2';
import { IntegrityGuard } from './Technology/IntegrityGuard.js';
import hardwareMonitor from './Technology/HardwareMonitor.js';
import networkMonitor from './Technology/NetworkMonitor.js';
import lifecycleManager from './You/Machine/LifecycleManager.js';
import promptProcessor from './You/Machine/PromptProcessor.js';
import summaryMethodRegistry from './You/Machine/SummaryMethodRegistry.js';
import { policyEngine } from './Ethics/Governance.js';
import { trustPolicy, privacyDashboard } from './Ethics/Transparency.js';
import repository from './Data/Repository.js';
import searchCache from './Data/SearchCache.js';
import summaryStore from './Data/SummaryStore.js?v=c1prov2';
import sourceRegistry from './Data/SourceRegistry.js';
import exportRegistry from './Data/ExportRegistry.js?v=c1prov3';
import fullTextService from './Data/FullTextService.js';
import citationsService from './Data/CitationsService.js';
import contentAnalyzer from './Informatics/ContentAnalyzer.js';
import templateEngine, { abstractExtractor, templateExtractor } from './Informatics/TemplateEngine.js';
import citationEngine from './Informatics/CitationEngine.js';
import shareManager from './Informatics/ShareManager.js';
import { badgeRegistry } from './Informatics/BadgeRegistry.js';
import { chartRegistry } from './Informatics/TimelineChart.js';

// New modern modules
import privacyConsentManager from './Ethics/Privacy.js';
import regulationEngine from './Ethics/RegulationEngine.js';
import offlineManager from './Technology/OfflineManager.js';
import progressiveEnhancement from './Technology/ProgressiveEnhancement.js';
import errorBoundary from './Technology/ErrorBoundary.js';
import navigationManager from './You/Human/NavigationManager.js';

// Technology Pillar - Window Management
import windowManager from './Technology/WindowManager.js';

// YOU Pillar Imports
import { responsiveManager } from './You/Human/ResponsiveManager.js';
import { themeController } from './You/Human/ThemeController.js';
import { searchController } from './You/Human/SearchController.js';
import { aiController } from './You/Human/AIController.js';
import { toastNotification } from './You/Human/ToastNotification.js';
import { filterBar } from './You/Human/FilterBar.js';
import { summaryMethodBadge } from './You/Human/SummaryMethodBadge.js';
import { summaryMethodSelector } from './You/Human/SummaryMethodSelector.js';
import { freshnessIndicator } from './You/Human/FreshnessIndicator.js';
import { agentPersona, contextWindow } from './You/Machine/AgentContext.js';
import { getAISessionManager } from './You/Machine/AISessionManager.js';
import { articleCard } from './You/Synergy/ArticleCard.js';
import { staticContent } from './You/Synergy/StaticContent.js';
import { staticContentController } from './You/Human/StaticContentController.js';
import { chatController } from './You/Synergy/ChatController.js';

// --- Global Exposure (for debugging) ---
const aiSessionManager = getAISessionManager();
window.VITAI = {
    logger,
    appLifecycle,
    hardwareMonitor,
    networkMonitor,
    lifecycleManager,
    promptProcessor,
    summaryMethodRegistry,
    policyEngine,
    trustPolicy,
    repository,
    searchCache,
    sourceRegistry,
    fullTextService,
    citationsService,
    exportRegistry,
    summaryStore,
    contentAnalyzer,
    templateEngine,
    abstractExtractor,
    templateExtractor,
    citationEngine,
    shareManager,
    badgeRegistry,
    chartRegistry,
    // New modern modules
    privacyConsentManager,
    privacyDashboard,
    regulationEngine,
    offlineManager,
    progressiveEnhancement,
    errorBoundary,
    navigationManager,
    windowManager,
    responsiveManager,
    themeController,
    searchController,
    aiController,
    toastNotification,
    filterBar,
    summaryMethodBadge,
    summaryMethodSelector,
    freshnessIndicator,
    agentPersona,
    contextWindow,
    aiSessionManager,
    articleCard,
    staticContent,
    staticContentController,
    chatController,
    IntegrityGuard
};

// Security Boot (NEW - C16)
appLifecycle.registerPhase('SECURITY_BOOT', async () => {
    logger.info('Phase SECURITY_BOOT: Verifying external provider integrity...');
    await IntegrityGuard.verifyBootState();
    logger.info('Phase SECURITY_BOOT: External assets verified securely.');
});

// Privacy Consent (NEW)
appLifecycle.registerPhase('PRIVACY_CONSENT', async () => {
    logger.info('Phase PRIVACY_CONSENT: Checking user consent...');
    const consentGranted = await privacyConsentManager.initialize();
    if (!consentGranted) {
        logger.warn('User denied essential permissions, limited functionality available');
    }
    logger.info('Privacy consent phase complete.');
});

// .5: Regulation Engine
appLifecycle.registerPhase('REGULATION', async () => {
    logger.info('Phase REGULATION: Initializing regulatory framework...');
    await regulationEngine.initialize();
    logger.info(`Regulation Engine ready. Active: ${regulationEngine.getActiveRegulation()}`);
});

// Core Systems
appLifecycle.registerPhase('CORE', async () => {
    logger.info('Phase CORE: Starting...');

    // Initialize Ethics/Governance first (needed for policy checks)
    await policyEngine.initialize();

    logger.info('Core systems registered.');
});

// Data Systems
appLifecycle.registerPhase('DATA', async () => {
    logger.info('Phase DATA: Initializing Repositories...');
    
    // Initialize search cache for API response caching
    await searchCache.initialize();
    logger.info('Search cache initialized');
    
    logger.info(`Data Sources Registered: ${Array.from(sourceRegistry.sources.keys()).join(', ')}`);
});

// .5: Informatics
appLifecycle.registerPhase('INFORMATICS', async () => {
    logger.info('Phase INFORMATICS: Initializing Analysis & Visualization...');
    logger.info('Informatics systems ready.');
});

// .6: Templates
appLifecycle.registerPhase('TEMPLATES', async () => {
    logger.info('Phase TEMPLATES: Initializing template engine...');
    await templateEngine.initialize();
    logger.info(`Template Engine ready. Stats: ${JSON.stringify(templateEngine.getStats())}`);
});

// Device Detection
appLifecycle.registerPhase('DEVICE', async () => {
    logger.info('Phase DEVICE: Detecting hardware...');
    await hardwareMonitor.initialize();
    networkMonitor.initialize();
    logger.info(`Device detected: ${hardwareMonitor.capabilities.platform.deviceType} (${hardwareMonitor.capabilities.tierName})`);
});

// .5: Offline Setup (NEW)
appLifecycle.registerPhase('OFFLINE_SETUP', async () => {
    logger.info('Phase OFFLINE_SETUP: Setting up offline capabilities...');
    await offlineManager.initialize();
    logger.info('Offline setup complete.');
});

// AI Subsystem
appLifecycle.registerPhase('AI_WORKER', async () => {
    logger.info('Phase AI_WORKER: Initializing AI subsystem...');
    
    // Check policy before initializing AI
    if (policyEngine.checkPolicy('RUN_LOCAL_MODEL')) {
        await lifecycleManager.initialize();
    }
    
    // Subscribe to LifecycleManager for reactive AI status updates
    lifecycleManager.subscribe((state, progress, message) => {
        const isReady = state === 'READY';
        const isLoading = state === 'LOADING_MODEL' || state === 'INITIALIZING';
        
        // Update method selector availability
        summaryMethodSelector.setAIAvailable(isReady);
        
        // Dispatch global event for any listening components (ArticleCard, etc.)
        document.dispatchEvent(new CustomEvent('vitai:aiStatusChanged', {
            detail: { 
                state, 
                progress, 
                message, 
                isReady,
                isLoading,
                modelName: lifecycleManager.currentModelConfig?.name || null
            }
        }));
        
        logger.debug(`AI status broadcast: ${state} (ready: ${isReady}, loading: ${isLoading})`);
    });
});

// .5: Progressive Enhancement (NEW)
appLifecycle.registerPhase('PROGRESSIVE_ENHANCEMENT', async () => {
    logger.info('Phase PROGRESSIVE_ENHANCEMENT: Applying feature enhancements...');
    await progressiveEnhancement.initialize();
    await errorBoundary.initialize();
    logger.info('Progressive enhancement complete.');
});

// UI Polish
appLifecycle.registerPhase('UI_POLISH', async () => {
    logger.info('Phase UI_POLISH: Finalizing UI...');

    // Initialize UI Controllers - NavigationManager consolidates all navigation
    await navigationManager.initialize();
    responsiveManager.initialize();
    themeController.initialize();
    toastNotification.initialize();
    searchController.initialize();
    aiController.initialize();
    staticContentController.initialize();
    staticContent.initialize();  // Initialize static content button handlers
    filterBar.initialize();      // Initialize filter bar

    // Initialize AI Session Manager - clean up old sessions (24 hours)
    aiSessionManager.cleanupOldSessions(24 * 60 * 60 * 1000);
    logger.info('AI Session Manager initialized.');

    // Initialize Privacy Dashboard - user transparency & empowerment
    privacyDashboard.initialize();
    logger.info('Privacy Dashboard initialized - user privacy transparency active.');

    const loadingScreen = document.getElementById('loading-screen');
    if (loadingScreen) {
        loadingScreen.style.display = 'none';
    }

    logger.info('VITAI Initialization Complete.');
});

// =============================================================================
// GLOBAL FUNCTION COMPATIBILITY LAYER
// Bridges inline onclick handlers (from HTML) to modular controllers
// =============================================================================

/**
 * Load publications from EuropePMC - maps to SearchController.handleSearch()
 */
window.generateHTML = function() {
    searchController.handleSearch();
};

/**
 * Preview search - get total hits without loading articles
 * Maps to SearchController.previewSearch()
 */
window.previewSearch = function() {
    searchController.previewSearch();
};

/**
 * Update total hits count display
 * @param {number} count - Total number of hits found
 */
window.updateTotalHitsCount = function(count) {
    const hitsElement = document.getElementById('total-hits-count');
    if (hitsElement) {
        hitsElement.textContent = count > 0 ? count.toLocaleString() : '—';
    }
};

/**
 * Load info section (About, Contact, etc.) - maps to StaticContent
 */
window.loadInfoSection = function(section) {
    staticContent.handleLoadInfo(section);
};

/**
 * Toggle all display options - maps to SearchController.toggleAllDisplayOptions()
 */
window.toggleAllDisplayOptions = function() {
    searchController.toggleAllDisplayOptions();
};

/**
 * Toggle filter bar visibility
 */
window.toggleFilterBar = function() {
    filterBar.toggle();
};

/**
 * Export articles to JSON, CSV, or PDF format.
 * @param {string} format - 'json', 'csv', or 'pdf'
 * @param {Object} options - Export options
 */
window.exportArticles = function(format, options = {}) {
    const articles = repository.getAll();
    if (!articles || articles.length === 0) {
        toastNotification.show('No articles to export. Load some publications first.', 'warning');
        return;
    }
    
    try {
        exportRegistry.exportData(articles, format, `vitai_articles_${new Date().toISOString().split('T')[0]}`, options);
        
        if (format.toLowerCase() === 'pdf') {
            toastNotification.show(`Opening PDF export for ${articles.length} articles...`, 'info');
        } else {
            toastNotification.show(`Exported ${articles.length} articles as ${format.toUpperCase()}`, 'success');
        }
    } catch (error) {
        logger.error('Export failed:', error);
        toastNotification.show(`Export failed: ${error.message}`, 'error');
    }
};

/**
 * Full system export - exports ALL data with AI summaries
 * @param {string} format - 'json', 'csv', or 'pdf'
 */
window.exportAll = function(format = 'json') {
    try {
        exportRegistry.exportAll(format);
        toastNotification.show(`Full system export started (${format.toUpperCase()})`, 'success');
    } catch (error) {
        logger.error('Full export failed:', error);
        toastNotification.show(`Export failed: ${error.message}`, 'error');
    }
};

/**
 * Export search results with context
 * @param {string} format - Export format
 */
window.exportSearchResults = function(format = 'json') {
    const query = searchController.currentQuery || '';
    const articles = repository.getAll();
    
    if (!articles || articles.length === 0) {
        toastNotification.show('No search results to export.', 'warning');
        return;
    }
    
    try {
        exportRegistry.exportSearchResults(articles, query, {}, format);
        toastNotification.show(`Exported ${articles.length} search results`, 'success');
    } catch (error) {
        logger.error('Export failed:', error);
        toastNotification.show(`Export failed: ${error.message}`, 'error');
    }
};

/**
 * Get export statistics
 */
window.getExportStats = function() {
    return {
        repository: repository.getStats(),
        export: exportRegistry.getStats(),
        formats: exportRegistry.getAvailableFormats()
    };
};

/**
 * Initialize AI Model - maps to AIController.initializeAI()
 */
window.initializeAIModel = function() {
    aiController.initializeAI();
};

/**
 * Reset AI System - maps to AIController (needs implementation)
 */
window.resetAISystem = function() {
    if (confirm('This will clear cached AI models and reset the system. Continue?')) {
        // Clear IndexedDB cache for transformers.js
        if ('caches' in window) {
            caches.keys().then(names => {
                names.forEach(name => {
                    if (name.includes('transformers')) {
                        caches.delete(name);
                    }
                });
            });
        }
        // Reload to reinitialize
        location.reload();
    }
};

/**
 * Update AI Model Selection - maps to AIController.handleModelChange()
 * Note: AIController also attaches its own change listener in _attachModelListeners()
 */
window.updateAIModelSelection = function() {
    const selector = document.getElementById('ai-model-selector');
    if (selector) {
        // Forward to AIController for proper handling
        aiController.handleModelChange(selector.value);
    }
};

/**
 * Copy to clipboard utility
 */
window.copyToClipboard = async function(text) {
    try {
        await navigator.clipboard.writeText(text);
        toastNotification.show('Copied to clipboard!', 'success');
    } catch (err) {
        // Fallback for older browsers
        const textarea = document.createElement('textarea');
        textarea.value = text;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        toastNotification.show('Copied to clipboard!', 'success');
    }
};

/**
 * Toggle theme between light and dark - maps to ThemeController.toggleTheme()
 */
window.toggleTheme = function() {
    themeController.toggleTheme();
};

/**
 * Toggle all checkboxes of a given class
 * @param {string} className - The class name of checkboxes to toggle
 * @param {boolean} checked - Whether to check or uncheck
 */
window.toggleAllCheckboxes = function(className, checked) {
    document.querySelectorAll(`.${className}`).forEach(cb => {
        cb.checked = checked;
        // Compatibility support: Update parent chip active state (compatibility)
        const chip = cb.closest('.filter-chip');
        if (chip) {
            chip.classList.toggle('active', checked);
        }
        // Update segmented control active state
        const segmentItem = cb.closest('.segment-item');
        if (segmentItem) {
            const span = segmentItem.querySelector('span');
            if (span) {
                span.classList.toggle('active', checked);
            }
        }
    });
    // Update selection counts
    updateSelectionCounts();
    // Trigger preview search after toggle
    if (window.VITAI?.searchController?.previewSearch) {
        window.VITAI.searchController.previewSearch();
    }
};

/**
 * Update selection count badges and summary
 */
window.updateSelectionCounts = function() {
    // Update journal count
    const journalCount = document.querySelectorAll('.journal-checkbox:checked').length;
    const journalBadge = document.getElementById('journal-count-badge');
    if (journalBadge) {
        const totalJournals = document.querySelectorAll('.journal-checkbox').length;
        if (journalCount === totalJournals) {
            journalBadge.textContent = 'All Selected';
            journalBadge.classList.remove('bg-secondary');
            journalBadge.classList.add('bg-primary');
        } else if (journalCount === 0) {
            journalBadge.textContent = 'None Selected';
            journalBadge.classList.remove('bg-primary');
            journalBadge.classList.add('bg-secondary');
        } else {
            journalBadge.textContent = `${journalCount} Selected`;
            journalBadge.classList.remove('bg-secondary');
            journalBadge.classList.add('bg-primary');
        }
    }
    
    // Update availability count badge
    const availabilityCount = document.querySelectorAll('.availability-checkbox:checked').length;
    const availabilityBadge = document.getElementById('availability-count-badge');
    if (availabilityBadge) {
        const totalAvailability = document.querySelectorAll('.availability-checkbox').length;
        if (availabilityCount === totalAvailability || availabilityCount === 0) {
            availabilityBadge.textContent = 'All';
            availabilityBadge.classList.remove('bg-primary');
            availabilityBadge.classList.add('bg-secondary');
        } else {
            availabilityBadge.textContent = `${availabilityCount} Selected`;
            availabilityBadge.classList.remove('bg-secondary');
            availabilityBadge.classList.add('bg-primary');
        }
    }

    // segmented control active states
    document.querySelectorAll('.segment-item').forEach(item => {
        const input = item.querySelector('input');
        const span = item.querySelector('span');
        if (input && span) {
            if (input.checked) {
                span.classList.add('active');
            } else {
                span.classList.remove('active');
            }
        }
    });
    
    // Trigger preview search
    searchController.previewSearch();
};

/**
 * Adjust article count by delta
 * @param {number} delta - Amount to add/subtract
 */
window.adjustArticleCount = function(delta) {
    const input = document.getElementById('article-count');
    if (input) {
        const currentValue = parseInt(input.value) || 10;
        const newValue = Math.max(1, Math.min(999, currentValue + delta));
        input.value = newValue;
        updateSelectionCounts();
    }
};

// --- Start Application ---
function startApp() {
    logger.info('DOM Ready or Application Started. Starting AppLifecycle...');
    appLifecycle.initialize().then(() => {
        logger.info('AppLifecycle complete. Initializing UI...');
        // Initialize selection counts after everything is loaded
        updateSelectionCounts();
        
        // Initialize theme icon
        const savedTheme = localStorage.getItem('vitai-theme') || 'light';
        updateThemeIcon(savedTheme);
        
        // NavigationManager is already initialized in UI_POLISH phase
        // Navigate to search panel by default
        navigationManager.navigateToSection('panel-search');
    }).catch(err => {
        logger.error('Fatal Error during initialization:', err);
        alert('VITAI failed to start. Please check console for details.');
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startApp);
} else {
    startApp();
}

/**
 * Update theme icon based on current theme
 * @param {string} theme - The current theme ('light' or 'dark')
 */
function updateThemeIcon(theme) {
    const icon = document.getElementById('theme-icon');
    if (icon) {
        icon.className = theme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
    }
}


