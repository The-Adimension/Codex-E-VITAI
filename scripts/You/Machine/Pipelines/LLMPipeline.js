/**
 * @file LLMPipeline.js
 * @description Pipeline for LLM-based text generation models (SmolLM2, Qwen, Gemma, Llama, etc.).
 * Uses Transformers.js 'text-generation' task with model-specific prompt templates.
 * @module You/Machine/Pipelines/LLMPipeline
 */

import BasePipeline from './BasePipeline.js';
import promptProcessor from '../PromptProcessor.js';
import logger from '../../../Technology/Logger.js';
import { NO_ABSTRACT_SENTINEL } from '../../../Data/Schema.js';

/**
 * LLM Pipeline for generative language models.
 * Handles prompt engineering, generation config, and output cleaning for:
 * - SmolLM2 (HuggingFace)
 * - Qwen2.5 (Alibaba)
 * - Gemma (Google)
 * - Llama (Meta)
 * - Phi (Microsoft)
 * - DeepSeek
 * 
 * Key characteristics:
 * - Uses 'text-generation' task
 * - Requires model-specific prompt templates (ChatML, Llama format, etc.)
 * - Outputs generated_text which needs cleaning
 * - Supports temperature, top_p, repetition_penalty
 */
class LLMPipeline extends BasePipeline {
    constructor(modelFamily = 'default') {
        super();
        
        this.pipelineType = 'llm';
        this.taskType = 'text-generation';
        this.modelFamily = modelFamily.toLowerCase();
        
        this.defaultConfig = {
            max_new_tokens: 300,
            temperature: 0.2, // Low for factuality
            top_p: 0.9,
            do_sample: true,
            repetition_penalty: 1.2,
            return_full_text: false
        };
        
        // Stop tokens by model family
        this.stopTokens = {
            'smollm2': ['<|im_end|>', '<|endoftext|>'],
            'qwen': ['<|im_end|>', '<|endoftext|>'],
            'gemma': ['<end_of_turn>', '<eos>'],
            'llama': ['<|eot_id|>', '<|end_of_text|>'],
            'phi': ['<|end|>', '<|endoftext|>'],
            'deepseek': ['<|endoftext|>'],
            'default': ['<|endoftext|>']
        };
        
        // Common output artifacts to clean
        this.artifactPatterns = [
            /^(Assistant|AI|Model|VITAI):\s*/i,
            /<\|im_start\|>.*?<\|im_end\|>/gs,
            /<\|im_start\|>.*$/gs,
            /<start_of_turn>.*?<end_of_turn>/gs,
            /<start_of_turn>.*$/gs,
            /<\|begin_of_text\|>/g,
            /<\|start_header_id\|>.*?<\|end_header_id\|>/gs,
            /<\|eot_id\|>/g,
            /<\|end_of_text\|>/g,
            /<\|system\|>.*?<\|end\|>/gs,
            /<\|user\|>.*?<\|end\|>/gs,
            /<\|assistant\|>/g,
            /<\|end\|>/g,
            /\[INST\].*?\[\/INST\]/gs,
            /<<SYS>>.*?<<\/SYS>>/gs,
            /\n{3,}/g
        ];
        
        // Maximum input length
        this.maxInputChars = 4000;
    }
    
    /**
     * Set the model family for this pipeline.
     * @param {string} family - Model family identifier
     */
    setModelFamily(family) {
        this.modelFamily = (family || 'default').toLowerCase();
        logger.debug('LLMPipeline: Model family set to', this.modelFamily);
    }
    
    /**
     * Get stop tokens for the current model family.
     * @returns {string[]} Stop token sequences
     */
    getStopTokens() {
        return this.stopTokens[this.modelFamily] || this.stopTokens['default'];
    }
    
    /**
     * Preprocess input for LLM generation.
     * Applies model-specific prompt template via PromptProcessor.
     * 
     * @param {string} input - User input/question
     * @param {Object} context - Context including article data, history, etc.
     * @returns {string} Formatted prompt for the model
     */
    preprocess(input, context = {}) {
        const validation = this.validateInput(input);
        if (!validation.valid) {
            logger.warn('LLMPipeline: Invalid input -', validation.error);
            return '';
        }
        
        // Build grounded input with article context
        let groundedInput = input;
        
        if (context.articleContent) {
            groundedInput = this._buildGroundedPrompt(input, context);
        }
        
        // Truncate if needed
        groundedInput = this.truncate(groundedInput, this.maxInputChars);
        
        // Apply model-specific prompt template
        const history = context.history || [];
        const formattedPrompt = promptProcessor.format(
            groundedInput,
            this.modelFamily,
            history,
            true // Include system prompt
        );
        
        logger.debug('LLMPipeline: Preprocessed input', {
            inputLength: input.length,
            groundedLength: groundedInput.length,
            promptLength: formattedPrompt.length,
            modelFamily: this.modelFamily,
            historyLength: history.length
        });
        
        return formattedPrompt;
    }
    
    /**
     * Build a grounded prompt with article context.
     * @private
     */
    _buildGroundedPrompt(input, context) {
        const parts = [];
        
        // Article grounding header
        if (context.title || context.authors || context.journal) {
            parts.push('=== ARTICLE INFORMATION ===');
            if (context.title && context.title !== 'No Title') {
                parts.push(`Title: ${context.title}`);
            }
            if (context.authors) {
                parts.push(`Authors: ${context.authors}`);
            }
            if (context.journal && context.journal !== 'N/A') {
                let journalInfo = `Journal: ${context.journal}`;
                if (context.year) journalInfo += ` (${context.year})`;
                parts.push(journalInfo);
            }
            parts.push('');
        }
        
        // Article content
        if (context.articleContent) {
            parts.push('=== ARTICLE CONTENT ===');
            parts.push(context.articleContent);
            parts.push('');
        }
        
        // User question/instruction
        parts.push('=== QUESTION ===');
        parts.push(input);
        parts.push('');
        parts.push('Provide a factual response based ONLY on the article content above. Do not add information not present in the text.');
        
        return parts.join('\n');
    }
    
    /**
     * Get LLM-specific generation configuration.
     * 
     * @param {Object} options - User options
     * @returns {Object} Generation config
     */
    getGenerationConfig(options = {}) {
        const config = {
            max_new_tokens: options.maxTokens || this.defaultConfig.max_new_tokens,
            do_sample: options.doSample !== undefined ? options.doSample : this.defaultConfig.do_sample,
            return_full_text: false
        };
        
        // Only add sampling parameters if sampling is enabled
        if (config.do_sample) {
            // Cap temperature for factuality
            config.temperature = Math.min(options.temperature || this.defaultConfig.temperature, 0.3);
            config.top_p = options.topP || this.defaultConfig.top_p;
        }
        
        // Add repetition penalty
        config.repetition_penalty = options.repetitionPenalty || this.defaultConfig.repetition_penalty;
        
        logger.debug('LLMPipeline: Generation config', config);
        return config;
    }
    
    /**
     * Post-process LLM output.
     * Removes model artifacts, prompt echoes, and formatting issues.
     * 
     * @param {string} output - Raw model output
     * @param {Object} context - Additional context
     * @returns {string} Cleaned output
     */
    postprocess(output, context = {}) {
        if (!output || typeof output !== 'string') {
            logger.warn('LLMPipeline: Empty or invalid output');
            return 'Unable to generate response. Please try again.';
        }
        
        let processed = output;
        
        // Remove stop tokens
        const stopTokens = this.getStopTokens();
        for (const token of stopTokens) {
            const idx = processed.indexOf(token);
            if (idx !== -1) {
                processed = processed.substring(0, idx);
            }
        }
        
        // Remove common artifacts
        for (const pattern of this.artifactPatterns) {
            processed = processed.replace(pattern, '');
        }
        
        // Clean up whitespace
        processed = processed
            .replace(/^\s+|\s+$/g, '')
            .replace(/\n{3,}/g, '\n\n')
            .trim();
        
        // Remove any remaining prompt echoes
        if (context.originalInput) {
            const inputLower = context.originalInput.toLowerCase();
            const outputLower = processed.toLowerCase();
            if (outputLower.startsWith(inputLower)) {
                processed = processed.slice(context.originalInput.length).trim();
            }
        }
        
        // Validate output
        const validation = this.validateOutput(processed);
        if (!validation.valid) {
            logger.warn('LLMPipeline: Output validation failed -', validation.error);
            return 'Generated response was too short or invalid. Please try rephrasing your question.';
        }
        
        logger.debug('LLMPipeline: Postprocessed output', {
            originalLength: output.length,
            processedLength: processed.length
        });
        
        return processed;
    }
    
    /**
     * Extract content from article for context.
     * @param {Object} articleData - Article data object
     * @param {string[]} sections - Sections to include
     * @returns {string} Extracted content
     */
    extractArticleContent(articleData, sections = ['abstract']) {
        const parts = [];
        
        for (const section of sections) {
            const content = articleData[section];
            if (content && content !== NO_ABSTRACT_SENTINEL && content !== 'N/A') {
                parts.push(`${section.toUpperCase()}:\n${content}`);
            }
        }
        
        return parts.join('\n\n');
    }
}

export default LLMPipeline;
