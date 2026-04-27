/**
 * SummaryMethodRegistry.js
 * Central registry of all summarization methods available in VITAI.
 * 
 * DEITY Framework: Technology > AI
 * 
 * Each method has:
 * - id: Unique identifier
 * - name: Display name
 * - type: 'abstractive' | 'generative' | 'extractive' | 'template' | 'cached'
 * - trustLevel: 'highest' | 'high' | 'medium' | 'low'
 * - icon: FontAwesome icon class
 * - color: Bootstrap color class
 * - description: User-facing description
 * - requiresAI: Whether method needs AI model loaded
 * - modelFamily: Required model family (if requiresAI)
 */

export class SummaryMethodRegistry {
    constructor() {
        if (SummaryMethodRegistry.instance) {
            return SummaryMethodRegistry.instance;
        }
        SummaryMethodRegistry.instance = this;
        
        /** @type {Map<string, SummaryMethod>} */
        this.methods = new Map();
        
        this._registerDefaultMethods();
    }

    /**
     * Register all default summarization methods
     * @private
     */
    _registerDefaultMethods() {
        // BART Abstractive - Safe, recommended for medical content
        this.register({
            id: 'bart-abstractive',
            name: 'BART Summary',
            type: 'abstractive',
            trustLevel: 'high',
            icon: 'fas fa-shield-alt',
            color: 'success',
            emoji: '🛡️',
            description: 'Safe abstractive summarization using BART models. Minimal hallucination risk.',
            longDescription: 'BART (Bidirectional and Auto-Regressive Transformers) is trained specifically for summarization tasks. It produces abstractive summaries that closely follow the source content.',
            requiresAI: true,
            modelFamily: 'bart',
            medicalSafety: 'Suitable for research support. Low hallucination risk.'
        });

        // LLM Generative - Experimental, higher risk
        this.register({
            id: 'llm-generative',
            name: 'AI Generated',
            type: 'generative',
            trustLevel: 'low',
            icon: 'fas fa-flask',
            color: 'warning',
            emoji: '⚠️',
            description: 'Experimental text generation using LLMs. May produce inaccurate information.',
            longDescription: 'Large Language Models (LLMs) like SmolLM2, Qwen, and Gemma generate creative text. While powerful, they may hallucinate facts not present in the source.',
            requiresAI: true,
            modelFamily: 'llm',
            medicalSafety: 'CAUTION: Always verify against original source. Not for clinical decisions.'
        });

        // Extractive Fallback - Safest, zero hallucination
        this.register({
            id: 'extractive-fallback',
            name: 'Extracted Summary',
            type: 'extractive',
            trustLevel: 'highest',
            icon: 'fas fa-clipboard-list',
            color: 'info',
            emoji: '📋',
            description: 'Direct extraction from abstract. Zero hallucination risk.',
            longDescription: 'Extracts the first few sentences from the abstract verbatim. No AI processing means no possibility of hallucination.',
            requiresAI: false,
            modelFamily: null,
            medicalSafety: 'Safe for clinical reference. Content is verbatim from source.'
        });

        this.register({
            id: 'template-structured',
            name: 'Structured Extract',
            type: 'template',
            trustLevel: 'highest',
            icon: 'fas fa-th-list',
            color: 'primary',
            emoji: '📊',
            description: 'Template-based section extraction. Zero hallucination risk.',
            longDescription: 'Parses the abstract into structured sections (Objective, Methods, Results, Conclusions) using pattern matching. No AI means no hallucination.',
            requiresAI: false,
            modelFamily: null,
            medicalSafety: 'Safe for clinical reference. Content is extracted from source structure.'
        });

        // Cached - Previously generated
        this.register({
            id: 'cached',
            name: 'Cached Summary',
            type: 'cached',
            trustLevel: 'medium',
            icon: 'fas fa-history',
            color: 'secondary',
            emoji: '💾',
            description: 'Previously generated summary retrieved from cache.',
            longDescription: 'This summary was generated earlier and stored locally. The original generation method determines its actual trust level.',
            requiresAI: false,
            modelFamily: null,
            medicalSafety: 'Review freshness. Consider regenerating for current information.'
        });
    }

    /**
     * Register a new summarization method
     * @param {SummaryMethod} method 
     */
    register(method) {
        if (!method.id) {
            throw new Error('SummaryMethod must have an id');
        }
        this.methods.set(method.id, method);
    }

    /**
     * Get a method by ID
     * @param {string} methodId 
     * @returns {SummaryMethod|null}
     */
    get(methodId) {
        return this.methods.get(methodId) || null;
    }

    /**
     * Get all registered methods
     * @returns {SummaryMethod[]}
     */
    getAll() {
        return Array.from(this.methods.values());
    }

    /**
     * Get methods filtered by trust level
     * @param {string} level - 'highest' | 'high' | 'medium' | 'low'
     * @returns {SummaryMethod[]}
     */
    getByTrustLevel(level) {
        return this.getAll().filter(m => m.trustLevel === level);
    }

    /**
     * Get methods available based on AI readiness
     * @param {boolean} aiReady - Whether AI model is loaded
     * @returns {SummaryMethod[]}
     */
    getAvailable(aiReady) {
        return this.getAll().filter(m => {
            if (m.type === 'cached') return false; // Cached is not selectable
            return !m.requiresAI || aiReady;
        });
    }

    /**
     * Get safe methods (no AI required)
     * @returns {SummaryMethod[]}
     */
    getSafeMethods() {
        return this.getAll().filter(m => !m.requiresAI && m.type !== 'cached');
    }

    /**
     * Get AI methods
     * @returns {SummaryMethod[]}
     */
    getAIMethods() {
        return this.getAll().filter(m => m.requiresAI);
    }

    /**
     * Check if a method requires AI
     * @param {string} methodId 
     * @returns {boolean}
     */
    requiresAI(methodId) {
        const method = this.get(methodId);
        return method ? method.requiresAI : false;
    }

    /**
     * Determine the best method based on context
     * @param {Object} context - { aiReady, isSummarizationModel, preferSafe }
     * @returns {string} Method ID
     */
    resolveBestMethod(context = {}) {
        const { aiReady = false, isSummarizationModel = false, preferSafe = false } = context;

        // If user prefers safe methods, use template extraction
        if (preferSafe) {
            return 'template-structured';
        }

        // If AI is ready
        if (aiReady) {
            // Prefer BART for medical safety
            if (isSummarizationModel) {
                return 'bart-abstractive';
            }
            // LLM available but warn user
            return 'llm-generative';
        }

        // No AI - use template extraction as default
        return 'template-structured';
    }
}

// Singleton instance
export const summaryMethodRegistry = new SummaryMethodRegistry();
export default summaryMethodRegistry;

/**
 * @typedef {Object} SummaryMethod
 * @property {string} id - Unique identifier
 * @property {string} name - Display name
 * @property {string} type - Method type
 * @property {string} trustLevel - Trust level
 * @property {string} icon - FontAwesome icon class
 * @property {string} color - Bootstrap color
 * @property {string} emoji - Emoji for UI
 * @property {string} description - Short description
 * @property {string} longDescription - Detailed description
 * @property {boolean} requiresAI - Whether AI is needed
 * @property {string|null} modelFamily - Required model family
 * @property {string} medicalSafety - Medical safety guidance
 */
