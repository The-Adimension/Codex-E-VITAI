/**
 * @file PromptProcessor.js
 * @description Handles prompt engineering and template management for AI models.
 * Formats user input into model-specific prompt structures.
 * @module You/Machine/PromptProcessor
 */

import logger from '../../Technology/Logger.js';

class PromptProcessor {
    constructor() {
        // System prompt for medical/scientific summarization - emphasizes factuality
        this.systemPrompt = 'You are VITAI, an academic research assistant for medical literature. Provide ONLY factual information from the given text. Never invent or assume information not explicitly stated. If unsure, say so. Be concise and objective.';
        
        this.templates = {
            // Default fallback format
            'default': (input, history = [], systemPrompt = '') => {
                let prompt = systemPrompt ? `System: ${systemPrompt}\n` : '';
                if (history.length > 0) {
                    history.forEach(msg => {
                        prompt += `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}\n`;
                    });
                }
                prompt += `User: ${input}\nAssistant:`;
                return prompt;
            },
            
            // Chat format with history support
            'chat': (input, history = [], systemPrompt = '') => {
                let prompt = systemPrompt ? `System: ${systemPrompt}\n` : '';
                history.forEach(msg => {
                    prompt += `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}\n`;
                });
                prompt += `User: ${input}\nAssistant:`;
                return prompt;
            },
            
            // SmolLM2 - ChatML format (HuggingFace recommended)
            'smollm2': (input, history = [], systemPrompt = '') => {
                let prompt = '';
                if (systemPrompt) {
                    prompt += `<|im_start|>system\n${systemPrompt}<|im_end|>\n`;
                }
                if (history.length > 0) {
                    history.forEach(msg => {
                        const role = msg.role === 'user' ? 'user' : 'assistant';
                        prompt += `<|im_start|>${role}\n${msg.content}<|im_end|>\n`;
                    });
                }
                prompt += `<|im_start|>user\n${input}<|im_end|>\n<|im_start|>assistant\n`;
                return prompt;
            },
            
            // Qwen2.5 - ChatML format (same as SmolLM2)
            'qwen': (input, history = [], systemPrompt = '') => {
                let prompt = '';
                if (systemPrompt) {
                    prompt += `<|im_start|>system\n${systemPrompt}<|im_end|>\n`;
                }
                if (history.length > 0) {
                    history.forEach(msg => {
                        const role = msg.role === 'user' ? 'user' : 'assistant';
                        prompt += `<|im_start|>${role}\n${msg.content}<|im_end|>\n`;
                    });
                }
                prompt += `<|im_start|>user\n${input}<|im_end|>\n<|im_start|>assistant\n`;
                return prompt;
            },
            
            // Gemma - Google's format
            'gemma': (input, history = [], systemPrompt = '') => {
                let prompt = '';
                // Gemma doesn't have a system role, prepend to first user message if needed
                const effectiveInput = systemPrompt ? `${systemPrompt}\n\n${input}` : input;
                if (history.length > 0) {
                    history.forEach(msg => {
                        const role = msg.role === 'user' ? 'user' : 'model';
                        prompt += `<start_of_turn>${role}\n${msg.content}<end_of_turn>\n`;
                    });
                }
                prompt += `<start_of_turn>user\n${effectiveInput}<end_of_turn>\n<start_of_turn>model\n`;
                return prompt;
            },
            
            // Llama 3.x - Meta's format
            'llama': (input, history = [], systemPrompt = '') => {
                let prompt = '<|begin_of_text|>';
                if (systemPrompt) {
                    prompt += `<|start_header_id|>system<|end_header_id|>\n\n${systemPrompt}<|eot_id|>`;
                }
                if (history.length > 0) {
                    history.forEach(msg => {
                        const role = msg.role === 'user' ? 'user' : 'assistant';
                        prompt += `<|start_header_id|>${role}<|end_header_id|>\n\n${msg.content}<|eot_id|>`;
                    });
                }
                prompt += `<|start_header_id|>user<|end_header_id|>\n\n${input}<|eot_id|><|start_header_id|>assistant<|end_header_id|>\n\n`;
                return prompt;
            },
            
            // Phi - Microsoft's format
            'phi': (input, history = [], systemPrompt = '') => {
                let prompt = '';
                if (systemPrompt) {
                    prompt += `<|system|>\n${systemPrompt}<|end|>\n`;
                }
                if (history.length > 0) {
                    history.forEach(msg => {
                        const role = msg.role === 'user' ? 'user' : 'assistant';
                        prompt += `<|${role}|>\n${msg.content}<|end|>\n`;
                    });
                }
                prompt += `<|user|>\n${input}<|end|>\n<|assistant|>\n`;
                return prompt;
            },
            
            // DeepSeek - Simple format for distilled models
            'deepseek': (input, history = [], systemPrompt = '') => {
                let prompt = '';
                if (systemPrompt) {
                    prompt += `System: ${systemPrompt}\n\n`;
                }
                if (history.length > 0) {
                    history.forEach(msg => {
                        prompt += `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}\n`;
                    });
                }
                prompt += `User: ${input}\nAssistant:`;
                return prompt;
            }
        };
        
        // Model ID to family mapping
        this.modelFamilyMap = {
            'smollm2': 'smollm2',
            'qwen': 'qwen',
            'gemma': 'gemma',
            'llama': 'llama',
            'phi': 'phi',
            'deepseek': 'deepseek'
        };
    }

    /**
     * Format a prompt for a specific model family.
     * @param {string} input - The user input.
     * @param {string} [modelFamily='default'] - The model family (e.g., 'gemma', 'llama', 'smollm2').
     * @param {Array} [history=[]] - Chat history.
     * @param {boolean} [includeSystemPrompt=true] - Whether to include system prompt.
     * @returns {string} The formatted prompt.
     */
    format(input, modelFamily = 'default', history = [], includeSystemPrompt = true) {
        if (!input || typeof input !== 'string') {
            logger.warn('PromptProcessor: Invalid input provided');
            input = '';
        }
        
        const normalizedFamily = (modelFamily || 'default').toLowerCase();
        const template = this.templates[normalizedFamily] || this.templates['default'];
        const systemPrompt = includeSystemPrompt ? this.systemPrompt : '';
        
        try {
            return template(input, history, systemPrompt);
        } catch (error) {
            logger.error('PromptProcessor: Error formatting prompt', error);
            // Fallback to simple format
            return `User: ${input}\nAssistant:`;
        }
    }
    
    /**
     * Detect model family from model ID.
     * @param {string} modelId - The model ID from ModelRegistry.
     * @returns {string} The detected model family.
     */
    detectFamily(modelId) {
        if (!modelId || typeof modelId !== 'string') {
            return 'default';
        }
        
        const lowerModelId = modelId.toLowerCase();
        
        for (const [key, family] of Object.entries(this.modelFamilyMap)) {
            if (lowerModelId.includes(key)) {
                return family;
            }
        }
        
        return 'default';
    }
    
    /**
     * Get the list of supported model families.
     * @returns {Array<string>} Array of supported family names.
     */
    getSupportedFamilies() {
        return Object.keys(this.templates);
    }
    
    /**
     * Check if a model family is supported.
     * @param {string} family - The family name to check.
     * @returns {boolean} True if supported.
     */
    isSupported(family) {
        return this.templates.hasOwnProperty((family || '').toLowerCase());
    }
    
    /**
     * Set the system prompt.
     * @param {string} prompt - The new system prompt.
     */
    setSystemPrompt(prompt) {
        if (typeof prompt === 'string') {
            this.systemPrompt = prompt;
        }
    }
    
    /**
     * Get the current system prompt.
     * @returns {string} The current system prompt.
     */
    getSystemPrompt() {
        return this.systemPrompt;
    }

    /**
     * Register a new prompt template.
     * @param {string} name - Template name.
     * @param {Function} fn - Template function (input, history, systemPrompt) => string.
     */
    registerTemplate(name, fn) {
        if (typeof fn !== 'function') {
            logger.error('PromptProcessor: Template must be a function');
            return;
        }
        this.templates[name.toLowerCase()] = fn;
        logger.info(`PromptProcessor: Registered template '${name}'`);
    }
}

// Export as Singleton
const promptProcessor = new PromptProcessor();
window.promptProcessor = promptProcessor;
export default promptProcessor;
