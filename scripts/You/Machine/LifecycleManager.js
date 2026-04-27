/**
 * @file LifecycleManager.js
 * @description Manages the high-level lifecycle of the AI subsystem.
 * Coordinates model loading, initialization, and execution states.
 * @module You/Machine/LifecycleManager
 */

import logger from '../../Technology/Logger.js';
import workerBridge from './WorkerBridge.js';
import modelRegistry from './ModelRegistry.js';
import hardwareMonitor from '../../Technology/HardwareMonitor.js';
import promptProcessor from './PromptProcessor.js';
import pipelineFactory from './Pipelines/PipelineFactory.js';

class LifecycleManager {
    constructor() {
        this.state = 'IDLE'; // IDLE, INITIALIZING, INITIALIZED, LOADING_MODEL, READY, BUSY, ERROR
        this.currentModelId = null;
        this.currentModelFamily = null;
        this.currentModelConfig = null;
        this.currentPipeline = null; // Pipeline instance (BARTPipeline or LLMPipeline)
        this.currentTaskType = null; // 'summarization' or 'text-generation'
        this.subscribers = new Set();
        this.loadProgress = 0;
        this.loadMessage = '';
    }

    /**
     * Check if a model is loaded and ready for inference.
     */
    get isModelReady() {
        return this.state === 'READY' && this.currentModelId !== null;
    }
    
    /**
     * Check if the current model is a summarization model (BART).
     * @returns {boolean} True if model uses summarization pipeline.
     */
    get isSummarizationModel() {
        return this.currentTaskType === 'summarization';
    }
    
    /**
     * Get the current pipeline instance.
     * @returns {BasePipeline|null} The current pipeline or null.
     */
    getPipeline() {
        return this.currentPipeline;
    }
    
    /**
     * Get the current model's family for prompt formatting.
     * @returns {string} The model family (e.g., 'smollm2', 'qwen', 'gemma', 'bart').
     */
    getModelFamily() {
        return this.currentModelFamily || 'default';
    }
    
    /**
     * Get the current model's configuration.
     * @returns {Object|null} The model configuration object.
     */
    getModelConfig() {
        return this.currentModelConfig;
    }

    /**
     * Initialize the AI subsystem.
     * Connects to the worker and prepares the environment.
     */
    async initialize() {
        if (this.state !== 'IDLE') {
            logger.info('LifecycleManager: Already initialized or initializing');
            return;
        }
        
        try {
            this._setState('INITIALIZING');
            this._setProgress(5, 'Starting AI worker...');
            logger.info('LifecycleManager: Initializing...');

            // Initialize Worker Bridge
            await workerBridge.initialize();
            this._setProgress(10, 'Worker ready, loading Transformers.js...');

            // Send INIT command to worker
            // We pass hardware info to help the worker configure itself (e.g., threads)
            const hardwareInfo = {
                threads: hardwareMonitor.capabilities.cpu.cores,
                gpu: hardwareMonitor.capabilities.gpu.tier
            };
            
            // Listen for progress events BEFORE sending request
            // Worker sends: { phase, message, progress?, percent?, file?, loaded?, total? }
            workerBridge.on('PROGRESS', (payload) => {
                let progress = this.loadProgress;
                let message = payload.message || 'Loading...';
                
                // Map worker progress to our 25-95% range (leaving 0-25 for init, 95-100 for completion)
                if (payload.percent !== undefined) {
                    progress = 25 + (payload.percent * 0.70); // Map 0-100 to 25-95
                } else if (payload.progress !== undefined) {
                    progress = 25 + (payload.progress * 0.70);
                }
                
                // Use file info for better messages
                if (payload.file && payload.percent !== undefined) {
                    message = `${payload.file}: ${payload.percent}%`;
                }
                
                this._setProgress(Math.round(progress), message);
                logger.debug(`AI Progress: ${message} (${Math.round(progress)}%)`);
            });

            await workerBridge.sendRequest('INIT', hardwareInfo);
            
            this._setProgress(20, 'Transformers.js ready');
            this._setState('INITIALIZED'); // NOT 'READY' - model not loaded yet!
            logger.info('LifecycleManager: Transformers.js initialized. Ready to load model.');
        } catch (error) {
            this._setState('ERROR');
            this._setProgress(0, `Initialization failed: ${error.message}`);
            logger.error('LifecycleManager: Initialization failed', error);
            throw error;
        }
    }

    /**
     * Load a specific AI model.
     * @param {string} modelId - The ID of the model to load.
     * @param {Object} [options={}] - Load options.
     * @param {string} [options.quantization] - Override quantization (e.g., 'q8', 'q4').
     */
    async loadModel(modelId, options = {}) {
        const modelConfig = modelRegistry.getModel(modelId);
        if (!modelConfig) {
            throw new Error(`Model ${modelId} not found in registry.`);
        }

        if (this.state === 'BUSY' || this.state === 'LOADING_MODEL') {
            throw new Error('System is busy.');
        }

        // If not initialized yet, initialize first
        if (this.state === 'IDLE') {
            await this.initialize();
        }

        // Use override quantization or fall back to model default
        const quantization = options.quantization || modelConfig.quantization;
        
        // Get task type from model config (summarization for BART, text-generation for LLMs)
        const taskType = modelConfig.taskType || modelConfig.pipelineType || 'text-generation';

        try {
            this._setState('LOADING_MODEL');
            const modelTypeName = taskType === 'summarization' ? 'Summarization' : 'Text Generation';
            this._setProgress(25, `Starting download of ${modelConfig.name} (${modelTypeName}, ${quantization})...`);
            logger.info(`LifecycleManager: Loading ${modelTypeName} model ${modelConfig.name} with quantization ${quantization}...`);

            const loadResult = await workerBridge.sendRequest('LOAD_MODEL', {
                modelId: modelConfig.id,
                repo: modelConfig.repo,
                quantization: quantization,
                taskType: taskType // Pass task type to worker
            });

            // Guard against cancellation during load
            if (loadResult && loadResult.message === 'Model loading cancelled') {
                logger.warn('LifecycleManager: Model load cancelled');
                this._setState('READY'); // Must return to ready for retry
                throw new Error('Model loading was cancelled');
            }

            // Store model info including family and pipeline
            this.currentModelId = modelId;
            this.currentModelConfig = modelConfig;
            this.currentModelFamily = this._detectModelFamily(modelConfig);
            this.currentTaskType = taskType;
            
            // Create appropriate pipeline instance
            this.currentPipeline = pipelineFactory.createPipeline(modelConfig);
            
            this._setProgress(100, `${modelConfig.name} ready!`);
            this._setState('READY'); // NOW it's really ready for generation
            logger.info(`LifecycleManager: Model ${modelConfig.name} (family: ${this.currentModelFamily}, taskType: ${taskType}) loaded and ready.`);
        } catch (error) {
            this._setState('ERROR');
            this._setProgress(0, `Failed to load ${modelConfig.name}: ${error.message}`);
            logger.error(`LifecycleManager: Failed to load model ${modelId}`, error);
            throw error;
        }
    }
    
    /**
     * Detect model family from model configuration.
     * @param {Object} modelConfig - The model configuration.
     * @returns {string} The detected model family.
     */
    _detectModelFamily(modelConfig) {
        // First check if family is explicitly defined in config
        if (modelConfig.family) {
            return modelConfig.family.toLowerCase();
        }
        
        // Fallback to PromptProcessor detection
        return promptProcessor.detectFamily(modelConfig.id);
    }

    /**
     * Generate text/content using the loaded model.
     * Automatically uses the appropriate pipeline (BART for summarization, LLM for text-generation).
     * 
     * @param {string} prompt - The input prompt/text.
     * @param {Object} options - Generation options.
     * @param {Array} [options.history=[]] - Chat history for multi-turn conversations (LLM only).
     * @param {boolean} [options.rawPrompt=false] - If true, skip prompt formatting.
     * @param {Object} [options.context={}] - Article context for grounding.
     * @returns {Promise<Object>} The generation result.
     */
    async generate(prompt, options = {}) {
        if (this.state !== 'READY') {
            throw new Error('System is not ready for generation.');
        }
        
        if (!prompt || typeof prompt !== 'string') {
            throw new Error('Invalid prompt provided.');
        }

        try {
            this._setState('BUSY');
            
            const pipeline = this.currentPipeline;
            const isSummarization = this.isSummarizationModel;
            
            let processedPrompt = prompt;
            let generationConfig = {};
            
            if (pipeline && !options.rawPrompt) {
                // Use pipeline for preprocessing
                const context = options.context || {};
                processedPrompt = pipeline.preprocess(prompt, {
                    ...context,
                    history: options.history || []
                });
                
                // Get pipeline-specific generation config
                generationConfig = pipeline.getGenerationConfig({
                    maxTokens: options.maxTokens,
                    maxLength: options.maxLength,
                    minLength: options.minLength,
                    temperature: options.temperature,
                    topP: options.topP,
                    doSample: options.doSample,
                    repetitionPenalty: options.repetitionPenalty
                });
                
                logger.debug(`LifecycleManager: Using ${isSummarization ? 'BART' : 'LLM'} pipeline for generation`);
            } else if (!options.rawPrompt) {
                // Compatibility support: Fallback to prompt formatting for LLMs
                const family = this.getModelFamily();
                const history = options.history || [];
                processedPrompt = promptProcessor.format(prompt, family, history);
                logger.debug(`LifecycleManager: Formatted prompt for family '${family}'`);
            }
            
            // Remove internal options before sending to worker
            const { history, rawPrompt, context, ...workerOptions } = options;
            
            // Add model-specific stop tokens for proper generation termination
            const stopTokens = this.currentModelConfig?.stopTokens || [];
            // CRITICAL: Add EOS token ID for proper Transformers.js termination
            const eosTokenId = this.currentModelConfig?.eosTokenId;
            
            // Build worker request with pipeline config
            const workerRequest = {
                prompt: processedPrompt,
                stopTokens: stopTokens,
                eosTokenId: eosTokenId, // Pass to worker for eos_token_id
                modelFamily: this.currentModelFamily,
                ...generationConfig,
                ...workerOptions // User overrides take precedence
            };
            
            const result = await workerBridge.sendRequest('GENERATE', workerRequest);
            
            // Check if operation was cancelled
            if (result.partialOutput !== undefined || result.message === 'Model loading cancelled' || result.message === 'Summarization cancelled') {
                logger.info('LifecycleManager: Generation was manually cancelled.');
                // Map partialOutput to output safely
                result.output = result.partialOutput || '';
                result.cancelled = true;
            }
            
            // Post-process output using pipeline
            let finalOutput = result.output;
            if (pipeline && finalOutput) {
                finalOutput = pipeline.postprocess(finalOutput, {
                    originalInput: prompt,
                    ...context
                });
            }
            
            this._setState('READY');
            return {
                ...result,
                output: finalOutput,
                pipelineType: isSummarization ? 'summarization' : 'text-generation'
            };
        } catch (error) {
            logger.error('LifecycleManager: Generation failed', error);
            // Recover to READY state for non-catastrophic errors
            this._setState('READY'); 
            throw error;
        }
    }
    
    /**
     * Generate with explicit model family override.
     * @param {string} prompt - The input prompt.
     * @param {string} family - The model family to use for formatting.
     * @param {Object} options - Generation options.
     * @returns {Promise<Object>} The generation result.
     */
    async generateWithFamily(prompt, family, options = {}) {
        if (this.state !== 'READY') {
            throw new Error('System is not ready for generation.');
        }
        
        try {
            this._setState('BUSY');
            
            const history = options.history || [];
            const formattedPrompt = promptProcessor.format(prompt, family, history);
            
            const { history: _, ...workerOptions } = options;
            
            const result = await workerBridge.sendRequest('GENERATE', {
                prompt: formattedPrompt,
                ...workerOptions
            });
            
            this._setState('READY');
            return result;
        } catch (error) {
            logger.error('LifecycleManager: Generation failed', error);
            this._setState('READY');
            throw error;
        }
    }

    /**
     * Subscribe to state changes.
     * @param {Function} callback - Receives (state, progress, message)
     */
    subscribe(callback) {
        this.subscribers.add(callback);
        callback(this.state, this.loadProgress, this.loadMessage); // Immediate callback
    }

    /**
     * Cancel the current operation (generation or loading).
     */
    cancel() {
        if (this.state === 'IDLE' || this.state === 'READY') {
            logger.debug('LifecycleManager: Nothing to cancel.');
            return;
        }
        logger.info('LifecycleManager: Cancelling current operation...');
        // Send cancel request to worker without waiting
        workerBridge.worker?.postMessage({ id: -1, type: 'CANCEL' });
        this._setState('READY');
        this._setProgress(0, 'Operation cancelled.');
    }

    unsubscribe(callback) {
        this.subscribers.delete(callback);
    }

    _setState(newState) {
        this.state = newState;
        this._notifySubscribers();
    }

    _setProgress(progress, message) {
        this.loadProgress = progress;
        this.loadMessage = message;
        this._notifySubscribers();
    }

    _notifySubscribers() {
        this.subscribers.forEach(cb => cb(this.state, this.loadProgress, this.loadMessage));
    }
}

// Export as Singleton
const lifecycleManager = new LifecycleManager();
window.lifecycleManager = lifecycleManager; // Global exposure
export default lifecycleManager;
