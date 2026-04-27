/**
 * @file BARTPipeline.js
 * @description Pipeline for BART-based summarization models.
 * Uses Transformers.js 'summarization' task which is designed for seq2seq models.
 * @module You/Machine/Pipelines/BARTPipeline
 */

import BasePipeline from './BasePipeline.js';
import logger from '../../../Technology/Logger.js';

/**
 * BART Pipeline for medical literature summarization.
 * Based on the proven certus.html implementation using Xenova/bart-large-cnn.
 * 
 * Key characteristics:
 * - Uses 'summarization' task (not 'text-generation')
 * - No prompt engineering needed - model is trained for summarization
 * - Clean output format (summary_text)
 * - Deterministic (do_sample: false by default)
 */
class BARTPipeline extends BasePipeline {
    constructor() {
        super();
        
        this.pipelineType = 'bart';
        this.taskType = 'summarization';
        
        this.defaultConfig = {
            max_length: 500,
            min_length: 30,
            do_sample: false,
            // No temperature, top_p for seq2seq summarization
        };
        
        // BART-specific section templates for educational content
        this.sectionTemplates = {
            abstract: 'ABSTRACT:\n{content}',
            introduction: 'INTRODUCTION:\n{content}',
            methods: 'METHODS:\n{content}',
            results: 'RESULTS:\n{content}',
            discussion: 'DISCUSSION:\n{content}',
            conclusions: 'CONCLUSIONS:\n{content}'
        };
        
        // Maximum input length for BART models (characters)
        this.maxInputChars = 4000;
    }
    
    /**
     * Preprocess input for BART summarization.
     * BART doesn't need prompt formatting - just clean, structured text.
     * 
     * @param {string} input - Raw input text
     * @param {Object} context - Article context with metadata
     * @returns {string} Preprocessed input
     */
    preprocess(input, context = {}) {
        const validation = this.validateInput(input);
        if (!validation.valid) {
            logger.warn('BARTPipeline: Invalid input -', validation.error);
            return '';
        }
        
        let processedInput = input;
        
        // If context contains article metadata, prepend for grounding
        if (context.title || context.authors || context.journal) {
            const header = this._buildArticleHeader(context);
            if (header) {
                processedInput = header + '\n\n' + processedInput;
            }
        }
        
        // Clean up whitespace
        processedInput = processedInput
            .replace(/\s+/g, ' ')
            .replace(/\n{3,}/g, '\n\n')
            .trim();
        
        // Truncate to BART's optimal input size
        processedInput = this.truncate(processedInput, this.maxInputChars);
        
        logger.debug('BARTPipeline: Preprocessed input', {
            originalLength: input.length,
            processedLength: processedInput.length,
            estimatedTokens: this.estimateTokens(processedInput)
        });
        
        return processedInput;
    }
    
    /**
     * Build article header for context grounding.
     * @private
     */
    _buildArticleHeader(context) {
        const parts = [];
        
        if (context.title && context.title !== 'No Title') {
            parts.push(`TITLE: ${context.title}`);
        }
        if (context.authors) {
            parts.push(`AUTHORS: ${context.authors}`);
        }
        if (context.journal && context.journal !== 'N/A') {
            let journalInfo = `JOURNAL: ${context.journal}`;
            if (context.year) journalInfo += ` (${context.year})`;
            parts.push(journalInfo);
        }
        
        return parts.length > 0 ? parts.join('\n') : '';
    }
    
    /**
     * Get BART-specific generation configuration.
     * 
     * @param {Object} options - User options
     * @returns {Object} BART generation config
     */
    getGenerationConfig(options = {}) {
        const config = {
            max_length: options.maxLength || this.defaultConfig.max_length,
            min_length: options.minLength || this.defaultConfig.min_length,
            do_sample: false, // BART summarization works best deterministically
        };
        
        // Optional: allow sampling for variety (not recommended for factual summaries)
        if (options.doSample === true) {
            config.do_sample = true;
            config.temperature = Math.min(options.temperature || 0.3, 0.5); // Cap for factuality
            config.top_p = options.topP || 0.9;
        }
        
        logger.debug('BARTPipeline: Generation config', config);
        return config;
    }
    
    /**
     * Post-process BART output.
     * BART typically produces clean output, but we validate and format.
     * 
     * @param {string} output - Model output (from summary_text)
     * @param {Object} context - Additional context
     * @returns {string} Cleaned output
     */
    postprocess(output, context = {}) {
        if (!output || typeof output !== 'string') {
            logger.warn('BARTPipeline: Empty or invalid output');
            return 'Unable to generate summary. Please try again.';
        }
        
        let processed = output.trim();
        
        // BART sometimes adds extra whitespace
        processed = processed
            .replace(/\s+/g, ' ')
            .replace(/\. /g, '. ') // Ensure single space after periods
            .trim();
        
        // Validate output quality
        const validation = this.validateOutput(processed);
        if (!validation.valid) {
            logger.warn('BARTPipeline: Output validation failed -', validation.error);
            return 'Generated summary was too short or invalid. Please try with more content.';
        }
        
        // Ensure it ends with a period
        if (!/[.!?]$/.test(processed)) {
            processed += '.';
        }
        
        logger.debug('BARTPipeline: Postprocessed output', {
            originalLength: output.length,
            processedLength: processed.length
        });
        
        return processed;
    }
    
    /**
     * Extract educational content from full-text XML.
     * Organizes sections for optimal BART summarization.
     * 
     * @param {Document} xmlDoc - Parsed XML document
     * @returns {string} Extracted and formatted content
     */
    extractEducationalContent(xmlDoc) {
        const sections = [];
        const sectionOrder = ['abstract', 'introduction', 'methods', 'results', 'discussion', 'conclusions'];
        
        for (const sectionName of sectionOrder) {
            const content = this._extractSection(xmlDoc, sectionName);
            if (content && content.length > 50) {
                const template = this.sectionTemplates[sectionName] || '{content}';
                sections.push(template.replace('{content}', content));
            }
        }
        
        return sections.join('\n\n');
    }
    
    /**
     * Extract a specific section from XML.
     * @private
     */
    _extractSection(xmlDoc, sectionName) {
        const secs = xmlDoc.getElementsByTagName('sec');
        
        for (let i = 0; i < secs.length; i++) {
            const sec = secs[i];
            const title = sec.getElementsByTagName('title')[0];
            if (title && title.textContent.toLowerCase().includes(sectionName)) {
                return sec.textContent.trim();
            }
        }
        
        // Fallback: search in body
        const body = xmlDoc.getElementsByTagName('body')[0];
        if (body) {
            const paragraphs = body.getElementsByTagName('p');
            let content = '';
            for (const p of paragraphs) {
                if (p.textContent.toLowerCase().includes(sectionName)) {
                    content += p.textContent + ' ';
                }
            }
            return content.trim();
        }
        
        return '';
    }
}

export default BARTPipeline;
