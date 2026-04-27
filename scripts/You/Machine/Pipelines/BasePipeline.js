/**
 * @file BasePipeline.js
 * @description Abstract base class for AI model pipelines.
 * Defines the interface for preprocessing, generation, and post-processing.
 * @module You/Machine/Pipelines/BasePipeline
 */

import logger from '../../../Technology/Logger.js';

/**
 * Base class for all AI model pipelines.
 * Subclasses must implement preprocess(), getGenerationConfig(), and postprocess().
 */
class BasePipeline {
    constructor() {
        if (new.target === BasePipeline) {
            throw new Error('BasePipeline is abstract and cannot be instantiated directly');
        }
        
        /** @type {string} Pipeline type identifier */
        this.pipelineType = 'base';
        
        /** @type {string} Transformers.js task type */
        this.taskType = 'text-generation';
        
        /** @type {Object} Default generation configuration */
        this.defaultConfig = {};
    }
    
    /**
     * Get the Transformers.js task type for this pipeline.
     * @returns {string} Task type (e.g., 'text-generation', 'summarization')
     */
    getTaskType() {
        return this.taskType;
    }
    
    /**
     * Preprocess input before sending to the model.
     * @abstract
     * @param {string} input - Raw input text
     * @param {Object} context - Additional context (article data, history, etc.)
     * @returns {string} Preprocessed input for the model
     */
    preprocess(input, context = {}) {
        throw new Error('preprocess() must be implemented by subclass');
    }
    
    /**
     * Get the generation configuration for the model.
     * @abstract
     * @param {Object} options - User-specified options
     * @returns {Object} Generation configuration
     */
    getGenerationConfig(options = {}) {
        throw new Error('getGenerationConfig() must be implemented by subclass');
    }
    
    /**
     * Post-process model output.
     * @abstract
     * @param {string} output - Raw model output
     * @param {Object} context - Additional context
     * @returns {string} Cleaned and formatted output
     */
    postprocess(output, context = {}) {
        throw new Error('postprocess() must be implemented by subclass');
    }
    
    /**
     * Validate input before processing.
     * @param {string} input - Input to validate
     * @returns {{valid: boolean, error: string|null}} Validation result
     */
    validateInput(input) {
        if (!input || typeof input !== 'string') {
            return { valid: false, error: 'Input must be a non-empty string' };
        }
        if (input.trim().length === 0) {
            return { valid: false, error: 'Input cannot be empty' };
        }
        return { valid: true, error: null };
    }
    
    /**
     * Validate output before returning.
     * @param {string} output - Output to validate
     * @returns {{valid: boolean, error: string|null}} Validation result
     */
    validateOutput(output) {
        if (!output || typeof output !== 'string') {
            return { valid: false, error: 'Output is empty or invalid' };
        }
        if (output.trim().length < 10) {
            return { valid: false, error: 'Output is too short to be meaningful' };
        }
        return { valid: true, error: null };
    }
    
    /**
     * Estimate token count for text.
     * @param {string} text - Text to estimate
     * @returns {number} Estimated token count
     */
    estimateTokens(text) {
        if (!text) return 0;
        // Rough approximation: ~4 characters per token for English
        return Math.ceil(text.length / 4);
    }
    
    /**
     * Truncate text to a maximum character length.
     * @param {string} text - Text to truncate
     * @param {number} maxChars - Maximum characters
     * @param {string} suffix - Suffix to add if truncated
     * @returns {string} Truncated text
     */
    truncate(text, maxChars = 4000, suffix = '\n\n[Content truncated]') {
        if (!text || text.length <= maxChars) return text;
        return text.slice(0, maxChars - suffix.length) + suffix;
    }
}

export default BasePipeline;
