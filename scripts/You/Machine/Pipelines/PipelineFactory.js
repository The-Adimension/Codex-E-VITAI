/**
 * @file PipelineFactory.js
 * @description Factory for creating the appropriate AI pipeline based on model type.
 * @module You/Machine/Pipelines/PipelineFactory
 */

import BARTPipeline from './BARTPipeline.js';
import LLMPipeline from './LLMPipeline.js';
import logger from '../../../Technology/Logger.js';

/**
 * Factory class for creating AI pipelines.
 * Returns the appropriate pipeline based on model configuration.
 */
class PipelineFactory {
    constructor() {
        // Cache pipelines to avoid recreation
        this.pipelineCache = new Map();
        
        // Map model IDs to pipeline types
        this.modelPipelineMap = {
            // BART-based summarization models
            'bart-large-cnn': 'bart',
            'distilbart-cnn-6-6': 'bart',
            'biobart': 'bart',
            
            // LLM text-generation models (default)
            'smollm2': 'llm',
            'qwen': 'llm',
            'gemma': 'llm',
            'llama': 'llm',
            'phi': 'llm',
            'deepseek': 'llm'
        };
    }
    
    /**
     * Create or retrieve a pipeline for the given model.
     * 
     * @param {Object} modelConfig - Model configuration from ModelRegistry
     * @returns {BasePipeline} The appropriate pipeline instance
     */
    createPipeline(modelConfig) {
        if (!modelConfig) {
            logger.warn('PipelineFactory: No model config provided, using default LLM pipeline');
            return this._getOrCreateLLMPipeline('default');
        }
        
        const modelId = modelConfig.id || '';
        const modelFamily = modelConfig.family || 'default';
        const pipelineType = modelConfig.pipelineType || this._detectPipelineType(modelId, modelFamily);
        
        logger.debug('PipelineFactory: Creating pipeline', {
            modelId,
            modelFamily,
            pipelineType
        });
        
        switch (pipelineType) {
            case 'bart':
            case 'summarization':
                return this._getOrCreateBARTPipeline();
            
            case 'llm':
            case 'text-generation':
            default:
                return this._getOrCreateLLMPipeline(modelFamily);
        }
    }
    
    /**
     * Detect pipeline type from model ID/family.
     * @private
     */
    _detectPipelineType(modelId, modelFamily) {
        const lowerModelId = modelId.toLowerCase();
        const lowerFamily = modelFamily.toLowerCase();
        
        // Check explicit mappings
        for (const [key, type] of Object.entries(this.modelPipelineMap)) {
            if (lowerModelId.includes(key) || lowerFamily === key) {
                return type;
            }
        }
        
        // Default to LLM for unknown models
        return 'llm';
    }
    
    /**
     * Get or create BART pipeline.
     * @private
     */
    _getOrCreateBARTPipeline() {
        const cacheKey = 'bart';
        
        if (!this.pipelineCache.has(cacheKey)) {
            this.pipelineCache.set(cacheKey, new BARTPipeline());
            logger.info('PipelineFactory: Created new BARTPipeline');
        }
        
        return this.pipelineCache.get(cacheKey);
    }
    
    /**
     * Get or create LLM pipeline for specific model family.
     * @private
     */
    _getOrCreateLLMPipeline(modelFamily) {
        const cacheKey = `llm-${modelFamily}`;
        
        if (!this.pipelineCache.has(cacheKey)) {
            const pipeline = new LLMPipeline(modelFamily);
            this.pipelineCache.set(cacheKey, pipeline);
            logger.info('PipelineFactory: Created new LLMPipeline for', modelFamily);
        }
        
        return this.pipelineCache.get(cacheKey);
    }
    
    /**
     * Get pipeline for a specific model ID.
     * Convenience method that looks up model config and creates pipeline.
     * 
     * @param {string} modelId - Model ID from ModelRegistry
     * @param {Object} modelRegistry - ModelRegistry instance
     * @returns {BasePipeline} The appropriate pipeline
     */
    getPipelineForModel(modelId, modelRegistry) {
        const modelConfig = modelRegistry?.getModel(modelId);
        return this.createPipeline(modelConfig || { id: modelId, family: this._detectFamilyFromId(modelId) });
    }
    
    /**
     * Detect model family from ID string.
     * @private
     */
    _detectFamilyFromId(modelId) {
        if (!modelId) return 'default';
        
        const lowerModelId = modelId.toLowerCase();
        
        if (lowerModelId.includes('smollm')) return 'smollm2';
        if (lowerModelId.includes('qwen')) return 'qwen';
        if (lowerModelId.includes('gemma')) return 'gemma';
        if (lowerModelId.includes('llama')) return 'llama';
        if (lowerModelId.includes('phi')) return 'phi';
        if (lowerModelId.includes('deepseek')) return 'deepseek';
        if (lowerModelId.includes('bart')) return 'bart';
        
        return 'default';
    }
    
    /**
     * Clear the pipeline cache.
     */
    clearCache() {
        this.pipelineCache.clear();
        logger.info('PipelineFactory: Pipeline cache cleared');
    }
    
    /**
     * Register a custom pipeline type.
     * 
     * @param {string} typeName - Pipeline type name
     * @param {Function} PipelineClass - Pipeline class constructor
     */
    registerPipelineType(typeName, PipelineClass) {
        this.modelPipelineMap[typeName.toLowerCase()] = typeName;
        // Store class for lazy instantiation
        this[`_create${typeName}Pipeline`] = () => new PipelineClass();
        logger.info('PipelineFactory: Registered custom pipeline type', typeName);
    }
}

// Export as singleton
const pipelineFactory = new PipelineFactory();
export default pipelineFactory;
