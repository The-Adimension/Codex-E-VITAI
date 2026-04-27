import lifecycleManager from '../Machine/LifecycleManager.js';
import modelRegistry from '../Machine/ModelRegistry.js';
import logger from '../../Technology/Logger.js';

/**
 * AIController.js
 * Handles AI model selection, initialization, and system reset interactions.
 * Reads UI options: model selection, quantization, streaming, greedy sampling.
 * 
 * MEDICAL DOMAIN SAFETY:
 * - BART models are the default (safe, extractive summarization)
 * - LLM models (SmolLM2, Qwen, Gemma) are hidden behind "Experimental Mode"
 * - Experimental mode requires explicit user opt-in with warnings about hallucination risks
 */
export class AIController {
    constructor() {
        if (AIController.instance) {
            return AIController.instance;
        }
        AIController.instance = this;
        this.isInitializing = false;
        this.experimentalModeEnabled = false;
    }

    initialize() {
        this._populateModelSelector();
        this._attachModelListeners();
        this._attachInitListeners();
        this._attachResetListeners();
        this._attachExperimentalModeListeners();
        this._subscribeToLifecycle();
        this._initializeExperimentalModeState();
        
        // Wait a small moment for HardwareMonitor to populate its capabilities
        setTimeout(() => {
            this._applyHardwareConstraints();
        }, 1000);
        
        logger.info('AIController initialized');
    }

    /**
     * Dynamically populate the select options based on ModelRegistry
     */
    _populateModelSelector() {
        const recommendedGroup = document.getElementById('recommended-models-group');
        const experimentalGroup = document.getElementById('experimental-models-group');
        
        if (!recommendedGroup || !experimentalGroup || !modelRegistry?.models) return;
        
        recommendedGroup.innerHTML = '';
        experimentalGroup.innerHTML = '';
        
        Object.values(modelRegistry.models).forEach(model => {
            const option = document.createElement('option');
            option.value = model.id;
            
            // Build descriptive display text
            let tierDisplay = model.recommendedFor ? (model.recommendedFor.includes('mobile') ? 'low' : (model.recommendedFor.includes('laptop-mid') ? 'mid' : 'high')) : 'high';
            let label = `${model.name} (${model.size})`;
            if (model.id.includes('bart') || model.id.includes('distil')) {
                label += model.id.includes('large') ? ' - High Quality' : ' - Fast';
                tierDisplay = 'low';
            } else if (model.id.includes('smollm2-135m')) {
                label += ' - Ultra Fast';
                tierDisplay = 'low';
            } else if (model.id.includes('smollm2-360m')) {
                label += ' - Balanced';
                tierDisplay = 'low';
            } else if (model.id.includes('1.7b') || model.id.includes('1.5b') || model.id.includes('1B')) {
                label += ' - High Quality';
                tierDisplay = 'mid';
            } else if (model.id.includes('3B') || model.id.includes('4b') || model.id.includes('3.5-mini')) {
                label += ' - Heavy';
                tierDisplay = 'high';
            } else if (model.id.includes('7B') || model.id.includes('DeepSeek')) {
                label += ' - Expert';
                tierDisplay = 'high';
            }
            
            option.innerHTML = label;
            option.setAttribute('data-tier', tierDisplay);
            
            // Route to the correct optgroup
            if (model.pipelineType === 'summarization') {
                recommendedGroup.appendChild(option);
            } else {
                experimentalGroup.appendChild(option);
            }
        });
        
        logger.info('AIController: Populated AI Models directly from ModelRegistry');
    }

    /**
     * Apply hardware constraints to the model dropdown
     */
    _applyHardwareConstraints() {
        const selector = document.getElementById('ai-model-selector');
        const warningText = document.getElementById('device-warning-text');
        
        if (!selector || !window.VITAI?.hardwareMonitor?.capabilities) return;
        
        const caps = window.VITAI.hardwareMonitor.capabilities;
        const mappedTier = caps.tierName || 'low'; // low, mid, high
        
        logger.info(`AIController: Applying constraints for tier: ${mappedTier}`);
        
        let hasDisabledModels = false;
        
        // Loop through all options and disable ones that require higher tiers
        Array.from(selector.options).forEach(option => {
            const modelTier = option.getAttribute('data-tier') || 'low';
            
            // Tier hierarchy logic
            const tierValues = { 'low': 1, 'mid': 2, 'high': 3 };
            const myTierValue = tierValues[mappedTier] || 1;
            const modelTierValue = tierValues[modelTier] || 1;
            
            if (modelTierValue > myTierValue) {
                option.disabled = true;
                option.innerHTML = `⚠️ ${option.innerHTML} (Unsupported Device)`;
                hasDisabledModels = true;
            }
        });
        
        // Show the small warning text at the bottom if anything was hidden/disabled
        if (hasDisabledModels && warningText) {
            warningText.style.display = 'block';
        }
    }

    /**
     * Initialize the experimental mode state from localStorage (remember user preference)
     */
    _initializeExperimentalModeState() {
        const savedState = localStorage.getItem('vitai-experimental-mode');
        const experimentalToggle = document.getElementById('enable-experimental-models');
        
        if (savedState === 'true' && experimentalToggle) {
            experimentalToggle.checked = true;
            this._setExperimentalMode(true, false); // Don't show warning on load
        }
    }

    /**
     * Attach listeners for the experimental mode toggle
     */
    _attachExperimentalModeListeners() {
        const experimentalToggle = document.getElementById('enable-experimental-models');
        if (experimentalToggle) {
            experimentalToggle.addEventListener('change', (e) => {
                this._setExperimentalMode(e.target.checked, true);
            });
        }
    }

    /**
     * Enable or disable experimental mode (shows/hides LLM models)
     * @param {boolean} enabled - Whether experimental mode is enabled
     * @param {boolean} showWarning - Whether to show the warning toast
     */
    _setExperimentalMode(enabled, showWarning = true) {
        this.experimentalModeEnabled = enabled;
        localStorage.setItem('vitai-experimental-mode', enabled.toString());
        
        const experimentalModelsGroup = document.getElementById('experimental-models-group');
        const warningBanner = document.getElementById('experimental-warning-banner');
        const modelSelector = document.getElementById('ai-model-selector');
        const recommendedBadge = document.getElementById('model-recommended-badge');
        
        if (experimentalModelsGroup) {
            // Enable/disable the optgroup
            experimentalModelsGroup.disabled = !enabled;
            experimentalModelsGroup.classList.toggle('experimental-hidden', !enabled);
        }
        
        if (warningBanner) {
            warningBanner.classList.toggle('d-none', !enabled);
        }

        if (recommendedBadge) {
            // Update badge based on mode
            if (enabled) {
                recommendedBadge.className = 'badge bg-warning ms-1';
                recommendedBadge.style.fontSize = '0.65rem';
                recommendedBadge.innerHTML = '<i class="fas fa-flask"></i> Experimental';
            } else {
                recommendedBadge.className = 'badge bg-success ms-1';
                recommendedBadge.style.fontSize = '0.65rem';
                recommendedBadge.innerHTML = '<i class="fas fa-shield-alt"></i> Safe for Medical';
            }
        }
        
        if (enabled) {
            logger.warn('Experimental mode enabled - LLM models now available');
            
            if (showWarning && window.VITAI?.toastNotification) {
                window.VITAI.toastNotification.show(
                    '⚠️ Experimental Mode: LLM models may hallucinate medical information. Always verify against source literature.',
                    'warning',
                    8000 // Show for 8 seconds
                );
            }
        } else {
            logger.info('Experimental mode disabled - Using safe BART summarization models');
            
            // If currently selected model is an LLM, switch back to BART
            if (modelSelector) {
                const currentModelId = modelSelector.value;
                const modelConfig = modelRegistry.getModel(currentModelId);
                
                if (modelConfig && !modelConfig.isSummarizationModel) {
                    // Switch to default BART model
                    modelSelector.value = 'bart-large-cnn';
                    this.handleModelChange('bart-large-cnn');
                    
                    if (showWarning && window.VITAI?.toastNotification) {
                        window.VITAI.toastNotification.show(
                            'Switched to BART Large CNN (recommended for medical literature)',
                            'info'
                        );
                    }
                }
            }
        }
    }

    /**
     * Check if experimental mode is enabled
     * @returns {boolean}
     */
    isExperimentalModeEnabled() {
        return this.experimentalModeEnabled;
    }

    /**
     * Get the current inference options from UI toggles.
     * @returns {Object} Inference options {streaming, doSample, temperature}
     */
    getInferenceOptions() {
        const streamingToggle = document.getElementById('ai-streaming-toggle');
        const greedyToggle = document.getElementById('ai-greedy-toggle');
        
        const streaming = streamingToggle ? streamingToggle.checked : true;
        const greedy = greedyToggle ? greedyToggle.checked : false;
        
        return {
            streaming: streaming,
            doSample: !greedy,  // Greedy = no sampling
            temperature: greedy ? 0 : 0.3  // Greedy = temperature 0
        };
    }

    /**
     * Get the selected quantization from UI.
     * @returns {string} Quantization type ('q8', 'q4', 'q4f16')
     */
    getSelectedQuantization() {
        const quantSelector = document.getElementById('ai-quantization-selector');
        return quantSelector?.value || 'q8';
    }

    _attachModelListeners() {
        const selector = document.getElementById('ai-model-selector');
        if (selector) {
            selector.addEventListener('change', (e) => this.handleModelChange(e.target.value));
        }
    }

    _attachInitListeners() {
        const initBtn = document.getElementById('ai-init-btn');
        if (initBtn) {
            initBtn.addEventListener('click', () => this.initializeAI());
        }
    }

    _attachResetListeners() {
        const resetBtn = document.getElementById('ai-reset-btn');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => this.resetSystem());
        }
    }

    _subscribeToLifecycle() {
        lifecycleManager.subscribe((state, progress, message) => {
            this._updateUIForState(state, progress, message);
        });
    }

    _updateUIForState(state, progress = 0, message = '') {
        // Update ATRIOM OS kernel status (top status bar)
        const kernelStatus = document.getElementById('kernel-status');
        if (kernelStatus) {
            kernelStatus.classList.remove('idle', 'loading', 'busy', 'ready');
            const statusText = kernelStatus.querySelector('span') || kernelStatus;
            
            switch (state) {
                case 'READY':
                    kernelStatus.classList.add('ready');
                    if (statusText.tagName === 'SPAN') statusText.textContent = 'Local AI: Ready';
                    break;
                case 'LOADING_MODEL':
                case 'INITIALIZING':
                    kernelStatus.classList.add('loading');
                    if (statusText.tagName === 'SPAN') statusText.textContent = message || 'Local AI: Loading...';
                    break;
                case 'BUSY':
                    kernelStatus.classList.add('busy');
                    if (statusText.tagName === 'SPAN') statusText.textContent = 'Local AI: Processing...';
                    break;
                default:
                    kernelStatus.classList.add('idle');
                    if (statusText.tagName === 'SPAN') statusText.textContent = 'Local AI: Inactive';
            }
        }
        
        // Update ATRIOM OS AI panel elements (in Codex AI window)
        const aiPanelStatusIcon = document.getElementById('ai-panel-status-icon');
        const aiPanelStatusText = document.getElementById('ai-panel-status-text');
        const aiPanelProgressBar = document.getElementById('ai-panel-progress-bar');
        const aiPanelProgressText = document.getElementById('ai-panel-progress-text');
        
        const statusIcon = this._getStatusIcon(state);
        const statusMessage = message || this._getStatusMessage(state);
        
        if (aiPanelStatusIcon) {
            aiPanelStatusIcon.className = statusIcon;
        }
        if (aiPanelStatusText) {
            aiPanelStatusText.textContent = statusMessage;
        }
        if (aiPanelProgressBar) {
            aiPanelProgressBar.style.width = `${progress}%`;
        }
        if (aiPanelProgressText) {
            aiPanelProgressText.textContent = `${Math.round(progress)}%`;
        }
        
        // Update status bar AI status text
        const aiStatusbarText = document.getElementById('ai-statusbar-text');
        if (aiStatusbarText) {
            // Shorter text for status bar
            switch (state) {
                case 'READY': aiStatusbarText.textContent = 'AI Ready'; break;
                case 'LOADING_MODEL': 
                case 'INITIALIZING': aiStatusbarText.textContent = 'Loading...'; break;
                case 'BUSY': aiStatusbarText.textContent = 'Processing'; break;
                case 'ERROR': aiStatusbarText.textContent = 'AI Error'; break;
                case 'INITIALIZED': aiStatusbarText.textContent = 'Not Loaded'; break;
                default: aiStatusbarText.textContent = 'AI Offline'; break;
            }
        }
        
        // Update main AI status display in Codex panel
        const statusContainer = document.querySelector('.ai-model-status');
        if (statusContainer) {
            const icon = this._getStatusIcon(state);
            const statusMessage = message || this._getStatusMessage(state);
            statusContainer.innerHTML = `<i class="${icon} me-1"></i> ${statusMessage}`;
        }

        // Update sidebar AI status badge (always visible even when collapsed)
        const sidebarBadge = document.getElementById('ai-sidebar-status');
        if (sidebarBadge) {
            const badgeConfig = this._getSidebarBadgeConfig(state);
            // Check if it's a status-dot element
            if (sidebarBadge.classList.contains('status-dot')) {
                // Remove all status classes
                sidebarBadge.classList.remove('offline', 'active');
                // Add appropriate status class
                if (badgeConfig.dataStatus === 'ready') {
                    sidebarBadge.classList.add('active');
                } else {
                    sidebarBadge.classList.add('offline');
                }
                sidebarBadge.title = badgeConfig.text;
            } else {
                // Compatibility support: behavior for other status elements
                sidebarBadge.textContent = badgeConfig.text;
                sidebarBadge.setAttribute('data-status', badgeConfig.dataStatus);
                // Support all class name variants (ai-status, ai-status-pill, ai-status-badge)
                const currentClasses = sidebarBadge.className;
                if (currentClasses.includes('ai-status-pill')) {
                    sidebarBadge.className = `ai-status-pill ${badgeConfig.class}`;
                } else if (currentClasses.includes('ai-status-badge')) {
                    sidebarBadge.className = `ai-status-badge ${badgeConfig.class}`;
                } else {
                    sidebarBadge.className = `ai-status ${badgeConfig.class}`;
                }
            }
        }

        // Update panel progress bar visibility during loading states
        const progressBar = document.getElementById('ai-panel-progress-bar');
        const progressText = document.getElementById('ai-panel-progress-text');
        
        if (progressBar && progressText) {
            if (state === 'INITIALIZING' || state === 'LOADING_MODEL') {
                progressBar.style.width = `${progress}%`;
                progressText.textContent = message || 'Loading...';
            } else if (state === 'READY') {
                progressBar.style.width = '100%';
                progressText.textContent = '100%';
            } else {
                progressBar.style.width = '0%';
                progressText.textContent = '0%';
            }
        }

        // Update main initialize button
        const initBtn = document.getElementById('ai-init-btn');
        if (initBtn) {
            if (state === 'READY') {
                initBtn.innerHTML = '<i class="fas fa-check me-1"></i> AI Model Ready';
                initBtn.classList.remove('btn-outline-primary');
                initBtn.classList.add('btn-success');
                initBtn.disabled = true;
            } else if (state === 'LOADING_MODEL' || state === 'INITIALIZING') {
                initBtn.innerHTML = '<i class="fas fa-spinner fa-spin me-1"></i> Loading...';
                initBtn.disabled = true;
            } else if (state === 'ERROR') {
                initBtn.innerHTML = '<i class="fas fa-exclamation-triangle me-1"></i> Retry Initialize';
                initBtn.classList.remove('btn-success');
                initBtn.classList.add('btn-outline-danger');
                initBtn.disabled = false;
            } else if (state === 'INITIALIZED') {
                initBtn.innerHTML = '<i class="fas fa-download me-1"></i> Load AI Model';
                initBtn.classList.remove('btn-success', 'btn-outline-danger');
                initBtn.classList.add('btn-outline-primary');
                initBtn.disabled = false;
            } else {
                initBtn.innerHTML = '<i class="fas fa-power-off me-1"></i> Initialize Local AI';
                initBtn.classList.remove('btn-success', 'btn-outline-danger');
                initBtn.classList.add('btn-outline-primary');
                initBtn.disabled = false;
            }
        }

        // Update all article detail AI load buttons (for ArticleCard)
        const loadBtns = document.querySelectorAll('[id^="ai-load-btn-"]');
        loadBtns.forEach(btn => {
            if (state === 'READY') {
                btn.innerHTML = '<i class="fas fa-check me-1"></i>Ready';
                btn.classList.remove('btn-primary');
                btn.classList.add('btn-success');
                btn.disabled = true;
            } else if (state === 'LOADING_MODEL' || state === 'INITIALIZING') {
                btn.innerHTML = '<i class="fas fa-spinner fa-spin me-1"></i>Loading...';
                btn.disabled = true;
            } else {
                btn.innerHTML = '<i class="fas fa-download me-1"></i>Load Model';
                btn.classList.remove('btn-success');
                btn.classList.add('btn-primary');
                btn.disabled = false;
            }
        });

        // Update all AI status text elements in article cards
        const statusTexts = document.querySelectorAll('.ai-model-status .status-text');
        statusTexts.forEach(el => {
            el.textContent = message || this._getStatusMessage(state);
        });
    }

    _getStatusIcon(state) {
        switch (state) {
            case 'READY': return 'fas fa-check-circle text-success';
            case 'LOADING_MODEL': 
            case 'INITIALIZING': return 'fas fa-spinner fa-spin text-primary';
            case 'INITIALIZED': return 'fas fa-cloud-download-alt text-info';
            case 'BUSY': return 'fas fa-cog fa-spin text-warning';
            case 'ERROR': return 'fas fa-exclamation-triangle text-danger';
            default: return 'fas fa-robot text-muted';
        }
    }

    _getStatusMessage(state) {
        switch (state) {
            case 'READY': return 'AI Model Ready';
            case 'LOADING_MODEL': return 'Loading AI Model...';
            case 'INITIALIZING': return 'Initializing AI...';
            case 'INITIALIZED': return 'Click to load AI model';
            case 'BUSY': return 'Processing...';
            case 'ERROR': return 'AI Error - Click to retry';
            default: return 'AI Not Initialized';
        }
    }

    _getSidebarBadgeConfig(state) {
        switch (state) {
            case 'READY': return { text: 'Ready', class: 'bg-success', dataStatus: 'ready' };
            case 'LOADING_MODEL': 
            case 'INITIALIZING': return { text: 'Loading...', class: 'bg-primary', dataStatus: 'loading' };
            case 'INITIALIZED': return { text: 'Load Model', class: 'bg-info', dataStatus: 'offline' };
            case 'BUSY': return { text: 'Busy', class: 'bg-warning text-dark', dataStatus: 'loading' };
            case 'ERROR': return { text: 'Error', class: 'bg-danger', dataStatus: 'error' };
            default: return { text: 'Offline', class: 'bg-secondary', dataStatus: 'offline' };
        }
    }

    /**
     * Handle model selection change from dropdown.
     * Updates the current model configuration and resets AI state if a different model is selected.
     * @param {string} modelId - The ID of the selected model
     */
    handleModelChange(modelId) {
        logger.info('Model selection changed:', modelId);
        
        // Get the model configuration from registry
        const modelConfig = modelRegistry.getModel(modelId);
        if (!modelConfig) {
            logger.warn(`Unknown model ID: ${modelId}`);
            return;
        }
        
        // Check if this is a different model than currently loaded
        const currentModelId = lifecycleManager.currentModelConfig?.id;
        if (currentModelId && currentModelId !== modelId) {
            // Reset the current model state - user will need to re-initialize
            logger.info(`Model changed from ${currentModelId} to ${modelId}, resetting AI state`);
            lifecycleManager.currentModelConfig = null;
            lifecycleManager.state = 'INITIALIZED';
            
            // Notify subscribers of state change
            lifecycleManager.subscribers.forEach(fn => fn('INITIALIZED', 0, `Model changed to ${modelConfig.name}. Click Initialize to load.`));
            
            // Update the init button to show the new model can be loaded
            const initBtn = document.getElementById('ai-init-btn');
            if (initBtn) {
                initBtn.innerHTML = '<i class="fas fa-power-off me-1"></i> Initialize Local AI';
                initBtn.classList.remove('btn-success', 'btn-outline-danger');
                initBtn.classList.add('btn-outline-primary');
                initBtn.disabled = false;
            }
            
            // Show toast notification
            if (window.VITAI?.toastNotification) {
                window.VITAI.toastNotification.show(`Selected ${modelConfig.name}. Click Initialize to load.`, 'info');
            }
        } else {
            logger.info(`Model ${modelId} selected (no change from current)`);
        }
    }

    async initializeAI() {
        if (this.isInitializing) {
            logger.warn('AIController: Already initializing, ignoring request');
            return;
        }
        this.isInitializing = true;

        try {
            logger.info('AIController: Starting AI initialization...');
            
            // Show initial toast
            if (window.VITAI?.toastNotification) {
                window.VITAI.toastNotification.show('Initializing AI system...', 'info');
            }
            
            // Initialize the lifecycle manager (loads Transformers.js)
            await lifecycleManager.initialize();
            logger.info('AIController: Lifecycle manager initialized');
            
            // Get the selected model - default to BART for medical safety
            const select = document.getElementById('ai-model-selector');
            const modelId = select?.value || 'bart-large-cnn';
            
            // Get user-selected quantization from UI
            const quantization = this.getSelectedQuantization();
            logger.info(`AIController: User selected quantization: ${quantization}`);
            
            // Show model loading toast
            const modelConfig = modelRegistry.getModel(modelId);
            const modelName = modelConfig?.name || modelId;
            if (window.VITAI?.toastNotification) {
                window.VITAI.toastNotification.show(`Loading ${modelName} (${quantization})...`, 'info');
            }
            
            // Load the model with user-selected quantization
            logger.info(`AIController: Loading model ${modelId} with quantization ${quantization}...`);
            await lifecycleManager.loadModel(modelId, { quantization });
            logger.info('AIController: Model loaded successfully');

            // Show success notification
            if (window.VITAI?.toastNotification) {
                window.VITAI.toastNotification.show(`${modelName} loaded successfully!`, 'success');
            }
        } catch (e) {
            logger.error('AIController: AI Init Failed', e);
            if (window.VITAI?.toastNotification) {
                window.VITAI.toastNotification.show(`AI initialization failed: ${e.message}`, 'error');
            }
        } finally {
            this.isInitializing = false;
        }
    }

    resetSystem() {
        if (confirm('Are you sure you want to reset the AI system? This will reload the application.')) {
            // Clear cached models from IndexedDB
            if ('caches' in window) {
                caches.keys().then(names => {
                    names.forEach(name => {
                        if (name.includes('transformers')) {
                            caches.delete(name);
                        }
                    });
                });
            }
            location.reload();
        }
    }
}

export const aiController = new AIController();
window.aiController = aiController;
