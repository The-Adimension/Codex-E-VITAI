/**
 * @file ModelRegistry.js
 * @description Central registry for available AI models and their configurations.
 * Defines capabilities, resource requirements, and file paths for each model.
 * @module You/Machine/ModelRegistry
 */

import logger from '../../Technology/Logger.js';

class ModelRegistry {
    constructor() {
        this.models = {
            // ============================================================
            // BART-based Summarization Models (seq2seq, 'summarization' task)
            // ============================================================
            'bart-large-cnn': {
                id: 'bart-large-cnn',
                name: 'BART Large CNN',
                family: 'bart',
                provider: 'Facebook/Xenova',
                repo: 'Xenova/bart-large-cnn',
                quantization: 'quantized',
                size: '400MB',
                vramRequired: 1500,
                description: 'State-of-the-art summarization model. Best for factual medical summaries.',
                tags: ['summarization', 'medical', 'factual'],
                recommendedFor: ['laptop-mid', 'laptop-high', 'desktop'],
                pipelineType: 'summarization',
                taskType: 'summarization',
                stopTokens: []
            },
            'distilbart-cnn-6-6': {
                id: 'distilbart-cnn-6-6',
                name: 'DistilBART CNN',
                family: 'bart',
                provider: 'Facebook/Xenova',
                repo: 'Xenova/distilbart-cnn-6-6',
                quantization: 'quantized',
                size: '200MB',
                vramRequired: 800,
                description: 'Lightweight summarization model. Faster but slightly lower quality.',
                tags: ['summarization', 'fast', 'lightweight'],
                recommendedFor: ['mobile', 'laptop-low', 'laptop-mid'],
                pipelineType: 'summarization',
                taskType: 'summarization',
                stopTokens: []
            },
            
            // ============================================================
            // LLM Text-Generation Models ('text-generation' task)
            // ============================================================
            
            // SmolLM2 Models - Recommended for VITAI (small, fast)
            // SmolLM2-Instruct uses ChatML format: <|im_start|>, <|im_end|>
            // Token IDs: 0=<|endoftext|>, 1=<|im_start|>, 2=<|im_end|>
            'smollm2-135m': {
                id: 'smollm2-135m',
                name: 'SmolLM2 135M',
                family: 'smollm2',
                provider: 'HuggingFace',
                repo: 'HuggingFaceTB/SmolLM2-135M-Instruct',
                quantization: 'q8',
                size: '150MB',
                vramRequired: 500,
                description: 'Ultra-lightweight model, very fast. Great for quick summaries.',
                tags: ['fast', 'lightweight', 'summarization'],
                recommendedFor: ['mobile', 'laptop-low', 'laptop-mid'],
                pipelineType: 'text-generation',
                taskType: 'text-generation',
                eosTokenId: 2, // <|im_end|> - CRITICAL for stopping generation
                stopTokens: ['<|im_end|>', '<|endoftext|>']
            },
            'smollm2-360m': {
                id: 'smollm2-360m',
                name: 'SmolLM2 360M',
                family: 'smollm2',
                provider: 'HuggingFace',
                repo: 'HuggingFaceTB/SmolLM2-360M-Instruct',
                quantization: 'q8',
                size: '400MB',
                vramRequired: 800,
                description: 'Lightweight model with improved quality. Recommended for VITAI.',
                tags: ['fast', 'balanced', 'summarization'],
                recommendedFor: ['mobile', 'laptop-low', 'laptop-mid', 'laptop-high'],
                pipelineType: 'text-generation',
                taskType: 'text-generation',
                eosTokenId: 2, // <|im_end|>
                stopTokens: ['<|im_end|>', '<|endoftext|>']
            },
            'smollm2-1.7b': {
                id: 'smollm2-1.7b',
                name: 'SmolLM2 1.7B',
                family: 'smollm2',
                provider: 'HuggingFace',
                repo: 'HuggingFaceTB/SmolLM2-1.7B-Instruct',
                quantization: 'q4f16',
                size: '1.2GB',
                vramRequired: 1500,
                description: 'Best SmolLM2 quality. Great for detailed analysis.',
                tags: ['balanced', 'quality', 'summarization'],
                recommendedFor: ['laptop-mid', 'laptop-high', 'desktop'],
                pipelineType: 'text-generation',
                taskType: 'text-generation',
                eosTokenId: 2, // <|im_end|>
                stopTokens: ['<|im_end|>', '<|endoftext|>']
            },
            // Qwen2.5 Models - Also use ChatML format
            // Qwen tokenizer: <|im_end|> = 151645, <|endoftext|> = 151643
            'qwen2.5-0.5b': {
                id: 'qwen2.5-0.5b',
                name: 'Qwen2.5 0.5B',
                family: 'qwen',
                provider: 'Alibaba',
                repo: 'onnx-community/Qwen2.5-0.5B-Instruct',
                quantization: 'q8',
                size: '600MB',
                vramRequired: 800,
                description: 'Fast, multilingual support. Good for medical text.',
                tags: ['fast', 'multilingual', 'medical'],
                recommendedFor: ['mobile', 'laptop-low', 'laptop-mid'],
                pipelineType: 'text-generation',
                taskType: 'text-generation',
                eosTokenId: 151645, // <|im_end|>
                stopTokens: ['<|im_end|>', '<|endoftext|>']
            },
            'qwen2.5-1.5b': {
                id: 'qwen2.5-1.5b',
                name: 'Qwen2.5 1.5B',
                family: 'qwen',
                provider: 'Alibaba',
                repo: 'onnx-community/Qwen2.5-1.5B-Instruct',
                quantization: 'q4f16',
                size: '1.1GB',
                vramRequired: 1500,
                description: 'Balanced Qwen model with good reasoning.',
                tags: ['balanced', 'multilingual', 'reasoning'],
                recommendedFor: ['laptop-mid', 'laptop-high', 'desktop'],
                pipelineType: 'text-generation',
                taskType: 'text-generation',
                eosTokenId: 151645, // <|im_end|>
                stopTokens: ['<|im_end|>', '<|endoftext|>']
            },
            // Gemma Models - Google format
            // Gemma tokenizer: <end_of_turn> = 107, <eos> = 1
            'gemma-3-1b-it-ONNX': {
                id: 'gemma-3-1b-it-ONNX',
                name: 'Gemma 3 1B',
                family: 'gemma',
                provider: 'Google',
                repo: 'onnx-community/gemma-3-1b-it-ONNX',
                quantization: 'q8',
                size: '1.5GB',
                vramRequired: 2000,
                description: 'Google model, good for general tasks.',
                tags: ['general', 'fast', 'low-resource'],
                recommendedFor: ['laptop-mid', 'laptop-high'],
                pipelineType: 'text-generation',
                taskType: 'text-generation',
                eosTokenId: 107, // <end_of_turn>
                stopTokens: ['<end_of_turn>', '<eos>']
            },
            'gemma-3-4b-it-ONNX': {
                id: 'gemma-3-4b-it-ONNX',
                name: 'Gemma 3 4B',
                family: 'gemma',
                provider: 'Google',
                repo: 'onnx-community/gemma-3-4b-it-ONNX',
                quantization: 'q4f16',
                size: '3.2GB',
                vramRequired: 4000,
                description: 'Balanced model with better reasoning capabilities.',
                tags: ['reasoning', 'balanced'],
                recommendedFor: ['laptop-high', 'desktop'],
                pipelineType: 'text-generation',
                taskType: 'text-generation',
                eosTokenId: 107, // <end_of_turn>
                stopTokens: ['<end_of_turn>', '<eos>']
            },
            // Llama Models - Meta format
            // Llama 3 tokenizer: <|eot_id|> = 128009, <|end_of_text|> = 128001
            'Llama-3.2-1B-Instruct-q4f16': {
                id: 'Llama-3.2-1B-Instruct-q4f16',
                name: 'Llama 3.2 1B',
                family: 'llama',
                provider: 'Meta',
                repo: 'onnx-community/Llama-3.2-1B-Instruct-q4f16',
                quantization: 'q4f16',
                size: '1.1GB',
                vramRequired: 1500,
                description: 'Very fast, lightweight instruction-tuned model.',
                tags: ['chat', 'fast'],
                recommendedFor: ['mobile'],
                pipelineType: 'text-generation',
                taskType: 'text-generation',
                eosTokenId: 128009, // <|eot_id|>
                stopTokens: ['<|eot_id|>', '<|end_of_text|>']
            },
            'Llama-3.2-3B-Instruct-q4f16': {
                id: 'Llama-3.2-3B-Instruct-q4f16',
                name: 'Llama 3.2 3B',
                family: 'llama',
                provider: 'Meta',
                repo: 'onnx-community/Llama-3.2-3B-Instruct-q4f16',
                quantization: 'q4f16',
                size: '2.8GB',
                vramRequired: 3500,
                description: 'Strong reasoning and instruction following in a compact size.',
                tags: ['chat', 'reasoning', 'coding'],
                recommendedFor: ['laptop-mid', 'desktop'],
                pipelineType: 'text-generation',
                taskType: 'text-generation',
                eosTokenId: 128009, // <|eot_id|>
                stopTokens: ['<|eot_id|>', '<|end_of_text|>']
            },
            // Phi Models - Microsoft format
            // Phi tokenizer: <|end|> = 32007, <|endoftext|> = 32000
            'Phi-3.5-mini-instruct-onnx-web': {
                id: 'Phi-3.5-mini-instruct-onnx-web',
                name: 'Phi 3.5 Mini',
                family: 'phi',
                provider: 'Microsoft',
                repo: 'onnx-community/Phi-3.5-mini-instruct-onnx-web',
                quantization: 'q4',
                size: '2.2GB',
                vramRequired: 3000,
                description: 'High performance small language model.',
                tags: ['reasoning', 'math', 'coding'],
                recommendedFor: ['laptop-mid'],
                pipelineType: 'text-generation',
                taskType: 'text-generation',
                eosTokenId: 32007, // <|end|>
                stopTokens: ['<|end|>', '<|endoftext|>']
            },
            // DeepSeek Models - Qwen-based distillation
            // Uses Qwen tokenizer: <|endoftext|> = 151643
            'DeepSeek-R1-Distill-Qwen-7B-ONNX': {
                id: 'DeepSeek-R1-Distill-Qwen-7B-ONNX',
                name: 'DeepSeek R1 (Qwen 7B)',
                family: 'deepseek',
                provider: 'DeepSeek',
                repo: 'onnx-community/DeepSeek-R1-Distill-Qwen-7B-ONNX',
                quantization: 'q4f16',
                size: '5.1GB',
                vramRequired: 6000,
                description: 'Powerful distilled model for complex reasoning tasks.',
                tags: ['reasoning', 'advanced'],
                recommendedFor: ['desktop-high'],
                pipelineType: 'text-generation',
                taskType: 'text-generation',
                eosTokenId: 151643, // <|endoftext|>
                stopTokens: ['<|endoftext|>']
            }
        };
    }

    /**
     * Get a model configuration by ID.
     * @param {string} id - The model ID.
     * @returns {Object|null} The model configuration or null if not found.
     */
    getModel(id) {
        if (!id || typeof id !== 'string') {
            logger.warn('ModelRegistry: Invalid model ID provided');
            return null;
        }
        return this.models[id] || null;
    }
    
    /**
     * Get the family of a model by ID.
     * @param {string} id - The model ID.
     * @returns {string} The model family (lowercase) or 'default'.
     */
    getModelFamily(id) {
        const model = this.getModel(id);
        return model?.family?.toLowerCase() || 'default';
    }
    
    /**
     * Get the pipeline type for a model.
     * @param {string} id - The model ID.
     * @returns {string} The pipeline type ('summarization' or 'text-generation').
     */
    getPipelineType(id) {
        const model = this.getModel(id);
        return model?.pipelineType || model?.taskType || 'text-generation';
    }
    
    /**
     * Get the task type for Transformers.js pipeline.
     * @param {string} id - The model ID.
     * @returns {string} The task type for pipeline() call.
     */
    getTaskType(id) {
        const model = this.getModel(id);
        return model?.taskType || 'text-generation';
    }
    
    /**
     * Check if a model uses summarization pipeline.
     * @param {string} id - The model ID.
     * @returns {boolean} True if model uses summarization task.
     */
    isSummarizationModel(id) {
        const taskType = this.getTaskType(id);
        return taskType === 'summarization';
    }
    
    /**
     * Get models by pipeline type.
     * @param {string} pipelineType - 'summarization' or 'text-generation'.
     * @returns {Array<Object>} Array of matching models.
     */
    getModelsByPipelineType(pipelineType) {
        const normalizedType = (pipelineType || '').toLowerCase();
        return Object.values(this.models).filter(
            m => (m.pipelineType || m.taskType || '').toLowerCase() === normalizedType
        );
    }

    /**
     * Get all available models.
     * @returns {Array<Object>} Array of model configurations.
     */
    getAllModels() {
        return Object.values(this.models);
    }
    
    /**
     * Get models by family.
     * @param {string} family - The model family to filter by.
     * @returns {Array<Object>} Array of models in that family.
     */
    getModelsByFamily(family) {
        const normalizedFamily = (family || '').toLowerCase();
        return Object.values(this.models).filter(
            m => (m.family || '').toLowerCase() === normalizedFamily
        );
    }
    
    /**
     * Get all unique model families.
     * @returns {Array<string>} Array of family names.
     */
    getAllFamilies() {
        const families = new Set();
        Object.values(this.models).forEach(m => {
            if (m.family) families.add(m.family.toLowerCase());
        });
        return Array.from(families);
    }

    /**
     * Get models recommended for a specific hardware tier.
     * @param {string} tier - 'mobile', 'laptop-low', 'laptop-mid', 'laptop-high', 'desktop', 'desktop-high'.
     * @returns {Array<Object>} Array of recommended models.
     */
    getRecommendedModels(tier) {
        if (!tier || typeof tier !== 'string') {
            return [];
        }
        
        return Object.values(this.models).filter(m => {
            if (tier === 'desktop-high') return true; // Can run everything
            if (tier === 'desktop') return m.vramRequired <= 4000;
            if (tier.includes('laptop-high')) return m.vramRequired <= 3500;
            if (tier.includes('laptop-mid')) return m.vramRequired <= 2000;
            if (tier.includes('laptop')) return m.vramRequired <= 1500;
            if (tier === 'mobile') return m.vramRequired <= 1000;
            return false;
        });
    }
    
    /**
     * Get the best recommended model for a hardware tier.
     * @param {string} tier - The hardware tier.
     * @returns {Object|null} The best model or null.
     */
    getBestModelForTier(tier) {
        const recommended = this.getRecommendedModels(tier);
        if (recommended.length === 0) return null;
        
        // Return the largest model that fits the tier (best quality within constraints)
        return recommended.reduce((best, model) => {
            if (!best || model.vramRequired > best.vramRequired) {
                return model;
            }
            return best;
        }, null);
    }
}

// Export as Singleton
const modelRegistry = new ModelRegistry();
window.modelRegistry = modelRegistry; // Global exposure
export default modelRegistry;
