/**
 * TemplateEngine.js
 * Production template engine for VITAI with HTML template loading, caching, and rendering.
 * Also includes AbstractExtractor for zero-hallucination structured extraction from medical abstracts.
 * 
 * DEITY Framework: Informatics > Templates
 * 
 * Features:
 * - Async template loading from HTML files
 * - In-memory caching for performance
 * - Mustache-like syntax: {{var}}, {{{raw}}}, {{#if}}, {{#each}}, {{>partial}}
 * - XSS protection by default (escaped output)
 * - Partial template support for reusable fragments
 * - AbstractExtractor for IMRAD format medical abstracts
 */

import logger from '../Technology/Logger.js';

// ============================================================================
// TEMPLATE ENGINE - HTML Template Loading, Caching, and Rendering
// ============================================================================

export class TemplateEngine {
    constructor() {
        if (TemplateEngine.instance) {
            return TemplateEngine.instance;
        }
        TemplateEngine.instance = this;

        /** @type {Map<string, string>} Template cache */
        this.cache = new Map();
        
        /** @type {Map<string, string>} Partial templates */
        this.partials = new Map();
        
        /** @type {string} Base path for template files */
        this.basePath = './scripts/Informatics/Templates/';
        
        /** @type {boolean} Initialization state */
        this.isInitialized = false;
        
        /** @type {Map<string, string>} Section cache for multi-section templates */
        this.sectionCache = new Map();
    }

    /**
     * Initialize the template engine
     * Preloads critical templates for faster first render
     */
    async initialize() {
        if (this.isInitialized) return;
        
        logger.info('TemplateEngine: Initializing...');
        
        try {
            // Preload critical templates
            await this.preload([
                'TemplateArticleCard',
                'TemplateArticleList',
                'TemplateAIBox',
                'TemplateFilters'
            ]);
            
            this.isInitialized = true;
            logger.info('TemplateEngine: Initialized successfully');
        } catch (error) {
            logger.warn('TemplateEngine: Partial initialization - some templates may load on demand', error);
            this.isInitialized = true;
        }
    }

    /**
     * Load a template file and cache it
     * @param {string} templateId - Template identifier (filename without .html)
     * @returns {Promise<string>} Template content
     */
    async load(templateId) {
        // Check cache first
        if (this.cache.has(templateId)) {
            return this.cache.get(templateId);
        }

        const url = `${this.basePath}${templateId}.html`;
        
        try {
            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }
            
            const template = await response.text();
            
            // Cache the template
            this.cache.set(templateId, template);
            
            // Parse and cache sections if present
            this._parseSections(templateId, template);
            
            logger.debug(`TemplateEngine: Loaded template '${templateId}'`);
            return template;
            
        } catch (error) {
            logger.error(`TemplateEngine: Failed to load template '${templateId}'`, error);
            throw new Error(`Template '${templateId}' not found: ${error.message}`);
        }
    }

    /**
     * Preload multiple templates in parallel
     * @param {string[]} templateIds - Array of template identifiers
     * @returns {Promise<void>}
     */
    async preload(templateIds) {
        const loadPromises = templateIds.map(id => 
            this.load(id).catch(err => {
                logger.warn(`TemplateEngine: Failed to preload '${id}'`, err);
                return null;
            })
        );
        
        await Promise.all(loadPromises);
        logger.info(`TemplateEngine: Preloaded ${templateIds.length} templates`);
    }

    /**
     * Parse sections from a template (marked with <!-- SECTION: name -->)
     * @private
     */
    _parseSections(templateId, template) {
        const sectionRegex = /<!--\s*SECTION:\s*(\w+[-\w]*)\s*-->([\s\S]*?)(?=<!--\s*SECTION:|<!--\s*END\s*-->|$)/gi;
        let match;
        
        while ((match = sectionRegex.exec(template)) !== null) {
            const sectionName = match[1].trim();
            const sectionContent = match[2].trim();
            const fullKey = `${templateId}:${sectionName}`;
            
            this.sectionCache.set(fullKey, sectionContent);
            logger.debug(`TemplateEngine: Cached section '${fullKey}'`);
        }
    }

    /**
     * Get a specific section from a template
     * @param {string} templateId - Template identifier
     * @param {string} sectionName - Section name within the template
     * @returns {Promise<string>} Section content
     */
    async getSection(templateId, sectionName) {
        const fullKey = `${templateId}:${sectionName}`;
        
        // Check section cache
        if (this.sectionCache.has(fullKey)) {
            return this.sectionCache.get(fullKey);
        }
        
        // Load template if not cached
        await this.load(templateId);
        
        // Check again after load
        if (this.sectionCache.has(fullKey)) {
            return this.sectionCache.get(fullKey);
        }
        
        throw new Error(`Section '${sectionName}' not found in template '${templateId}'`);
    }

    /**
     * Render a template with data
     * @param {string} templateId - Template identifier
     * @param {Object} data - Data object for variable substitution
     * @param {string} [sectionName] - Optional section name within template
     * @returns {Promise<string>} Rendered HTML
     */
    async render(templateId, data = {}, sectionName = null) {
        let template;
        
        if (sectionName) {
            template = await this.getSection(templateId, sectionName);
        } else {
            template = await this.load(templateId);
        }
        
        return this.renderString(template, data);
    }

    /**
     * Render a template string with data (synchronous)
     * Supports: {{var}}, {{{raw}}}, {{#if}}, {{/if}}, {{#each}}, {{/each}}, {{>partial}}
     * @param {string} template - Template string
     * @param {Object} data - Data object for variable substitution
     * @returns {string} Rendered HTML
     */
    renderString(template, data = {}) {
        if (!template) return '';
        
        let result = template;
        
        // Process partials first: {{>partialName}}
        result = this._processPartials(result, data);
        
        // Process conditionals: {{#if condition}}...{{/if}}
        result = this._processConditionals(result, data);
        
        // Process loops: {{#each items}}...{{/each}}
        result = this._processLoops(result, data);
        
        // Process unescaped variables: {{{var}}}
        result = this._processRawVariables(result, data);
        
        // Process escaped variables: {{var}}
        result = this._processEscapedVariables(result, data);
        
        return result;
    }

    /**
     * Process partial includes
     * @private
     */
    _processPartials(template, data) {
        return template.replace(/\{\{>\s*(\w+)\s*\}\}/g, (match, partialName) => {
            const partial = this.partials.get(partialName);
            if (partial) {
                return this.renderString(partial, data);
            }
            logger.warn(`TemplateEngine: Partial '${partialName}' not found`);
            return '';
        });
    }

    /**
     * Process conditional blocks
     * @private
     */
    _processConditionals(template, data) {
        // Handle {{#if condition}}...{{else}}...{{/if}}
        const ifElseRegex = /\{\{#if\s+(\w+(?:\.\w+)*)\s*\}\}([\s\S]*?)\{\{else\}\}([\s\S]*?)\{\{\/if\}\}/g;
        template = template.replace(ifElseRegex, (match, condition, ifBlock, elseBlock) => {
            const value = this._getValue(data, condition);
            return this._isTruthy(value) ? ifBlock : elseBlock;
        });
        
        // Handle {{#if condition}}...{{/if}} (no else)
        const ifRegex = /\{\{#if\s+(\w+(?:\.\w+)*)\s*\}\}([\s\S]*?)\{\{\/if\}\}/g;
        template = template.replace(ifRegex, (match, condition, block) => {
            const value = this._getValue(data, condition);
            return this._isTruthy(value) ? block : '';
        });
        
        // Handle {{#unless condition}}...{{/unless}} (inverse of if)
        const unlessRegex = /\{\{#unless\s+(\w+(?:\.\w+)*)\s*\}\}([\s\S]*?)\{\{\/unless\}\}/g;
        template = template.replace(unlessRegex, (match, condition, block) => {
            const value = this._getValue(data, condition);
            return this._isTruthy(value) ? '' : block;
        });
        
        return template;
    }

    /**
     * Process loop blocks
     * @private
     */
    _processLoops(template, data) {
        const eachRegex = /\{\{#each\s+(\w+(?:\.\w+)*)\s*\}\}([\s\S]*?)\{\{\/each\}\}/g;
        
        return template.replace(eachRegex, (match, arrayPath, itemTemplate) => {
            const array = this._getValue(data, arrayPath);
            
            if (!Array.isArray(array) || array.length === 0) {
                return '';
            }
            
            return array.map((item, index) => {
                // Create context with item data, @index, @first, @last
                const itemContext = typeof item === 'object' ? { ...item } : { this: item };
                itemContext['@index'] = index;
                itemContext['@first'] = index === 0;
                itemContext['@last'] = index === array.length - 1;
                
                // Also make parent data available
                const mergedContext = { ...data, ...itemContext };
                
                return this.renderString(itemTemplate, mergedContext);
            }).join('');
        });
    }

    /**
     * Process unescaped (raw) variables: {{{var}}}
     * @private
     */
    _processRawVariables(template, data) {
        return template.replace(/\{\{\{\s*(\w+(?:\.\w+)*)\s*\}\}\}/g, (match, path) => {
            const value = this._getValue(data, path);
            return value != null ? String(value) : '';
        });
    }

    /**
     * Process escaped variables: {{var}}
     * @private
     */
    _processEscapedVariables(template, data) {
        return template.replace(/\{\{\s*(\w+(?:\.\w+)*)\s*\}\}/g, (match, path) => {
            const value = this._getValue(data, path);
            return value != null ? this.escapeHtml(String(value)) : '';
        });
    }

    /**
     * Get nested value from object using dot notation
     * @private
     */
    _getValue(data, path) {
        if (!path || !data) return undefined;
        
        const parts = path.split('.');
        let value = data;
        
        for (const part of parts) {
            if (value == null) return undefined;
            value = value[part];
        }
        
        return value;
    }

    /**
     * Check if value is truthy for conditionals
     * @private
     */
    _isTruthy(value) {
        if (Array.isArray(value)) return value.length > 0;
        if (value === 'false' || value === '0') return false;
        return Boolean(value);
    }

    /**
     * Escape HTML special characters to prevent XSS
     * @param {string} text - Text to escape
     * @returns {string} Escaped text
     */
    escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    /**
     * Register a partial template for reuse
     * @param {string} name - Partial name
     * @param {string} template - Partial template string
     */
    registerPartial(name, template) {
        this.partials.set(name, template);
        logger.debug(`TemplateEngine: Registered partial '${name}'`);
    }

    /**
     * Register multiple partials at once
     * @param {Object} partialsObj - Object with partial name -> template pairs
     */
    registerPartials(partialsObj) {
        for (const [name, template] of Object.entries(partialsObj)) {
            this.registerPartial(name, template);
        }
    }

    /**
     * Check if a template is cached
     * @param {string} templateId - Template identifier
     * @returns {boolean}
     */
    isCached(templateId) {
        return this.cache.has(templateId);
    }

    /**
     * Clear all cached templates
     */
    clear() {
        this.cache.clear();
        this.sectionCache.clear();
        logger.info('TemplateEngine: Cache cleared');
    }

    /**
     * Clear a specific template from cache
     * @param {string} templateId - Template identifier
     */
    clearTemplate(templateId) {
        this.cache.delete(templateId);
        
        // Also clear associated sections
        for (const key of this.sectionCache.keys()) {
            if (key.startsWith(`${templateId}:`)) {
                this.sectionCache.delete(key);
            }
        }
    }

    /**
     * Get cache statistics
     * @returns {Object}
     */
    getStats() {
        return {
            templatesLoaded: this.cache.size,
            sectionsCached: this.sectionCache.size,
            partialsRegistered: this.partials.size,
            templateIds: Array.from(this.cache.keys()),
            sectionIds: Array.from(this.sectionCache.keys())
        };
    }
}

// ============================================================================
// ABSTRACT EXTRACTOR - Zero-hallucination structured extraction from medical abstracts
// (Preserved from original TemplateExtractor for medical abstract parsing)
// ============================================================================

export class AbstractExtractor {
    constructor() {
        if (AbstractExtractor.instance) {
            return AbstractExtractor.instance;
        }
        AbstractExtractor.instance = this;

        /**
         * Section patterns for detecting structured abstracts
         * Medical abstracts often follow IMRAD format (Introduction, Methods, Results, And Discussion)
         */
        this.sectionPatterns = {
            objective: {
                name: 'Objective',
                icon: 'fas fa-bullseye',
                color: 'primary',
                patterns: [
                    /\b(objectives?|aims?|purposes?|goals?|background|introduction|rationale)\s*[:.\-]?\s*/gi,
                    /^(to\s+(?:evaluate|assess|investigate|determine|examine|compare|analyze|study))/i
                ]
            },
            methods: {
                name: 'Methods',
                icon: 'fas fa-flask',
                color: 'info',
                patterns: [
                    /\b(methods?|materials?\s+and\s+methods?|study\s+design|patients?|participants?|subjects?|design|setting|measurements?)\s*[:.\-]?\s*/gi
                ]
            },
            results: {
                name: 'Results',
                icon: 'fas fa-chart-bar',
                color: 'success',
                patterns: [
                    /\b(results?|findings?|outcomes?|observations?)\s*[:.\-]?\s*/gi
                ]
            },
            conclusions: {
                name: 'Conclusions',
                icon: 'fas fa-lightbulb',
                color: 'warning',
                patterns: [
                    /\b(conclusions?|summary|implications?|interpretation|discussion|significance)\s*[:.\-]?\s*/gi
                ]
            }
        };

        /**
         * Medical significance patterns for highlighting
         */
        this.significancePatterns = [
            /\b(significant(?:ly)?|p\s*[<=>]\s*0?\.\d+|CI\s*[:=]?\s*\d)/gi,
            /\b(primary|secondary)\s+(?:endpoint|outcome)/gi,
            /\b(hazard\s+ratio|odds\s+ratio|relative\s+risk|absolute\s+risk)/gi
        ];
    }

    /**
     * Extract structured summary from abstract
     * @param {string} abstract - The abstract text
     * @returns {ExtractionResult}
     */
    extract(abstract) {
        if (!abstract || abstract.trim().length < 50) {
            return { 
                sections: [], 
                type: 'empty',
                confidence: 0,
                originalLength: abstract?.length || 0
            };
        }

        const cleanedAbstract = this._cleanText(abstract);

        // Try structured extraction first
        const structured = this._extractStructured(cleanedAbstract);
        if (structured.sections.length >= 2) {
            return { 
                ...structured, 
                type: 'structured',
                confidence: this._calculateConfidence(structured.sections),
                originalLength: abstract.length
            };
        }

        // Fall back to sentence-based extraction
        const simple = this._extractSimple(cleanedAbstract);
        return { 
            ...simple, 
            type: 'simple',
            confidence: 0.5,
            originalLength: abstract.length
        };
    }

    /**
     * Clean text for extraction
     * @private
     */
    _cleanText(text) {
        return text
            .replace(/<[^>]*>/g, '') // Remove HTML tags
            .replace(/\s+/g, ' ')    // Normalize whitespace
            .trim();
    }

    /**
     * Extract using structured section detection
     * @private
     */
    _extractStructured(text) {
        const sections = [];
        const usedRanges = [];

        // Find all section matches
        const sectionMatches = [];
        
        for (const [sectionKey, config] of Object.entries(this.sectionPatterns)) {
            for (const pattern of config.patterns) {
                const regex = new RegExp(pattern.source, pattern.flags);
                let match;
                
                while ((match = regex.exec(text)) !== null) {
                    sectionMatches.push({
                        key: sectionKey,
                        name: config.name,
                        icon: config.icon,
                        color: config.color,
                        index: match.index,
                        matchLength: match[0].length
                    });
                }
            }
        }

        // Sort by position in text
        sectionMatches.sort((a, b) => a.index - b.index);

        // Remove duplicates (same section detected multiple times)
        const uniqueSections = [];
        const seenKeys = new Set();
        
        for (const match of sectionMatches) {
            if (!seenKeys.has(match.key)) {
                seenKeys.add(match.key);
                uniqueSections.push(match);
            }
        }

        // Extract content for each section
        for (let i = 0; i < uniqueSections.length; i++) {
            const current = uniqueSections[i];
            const next = uniqueSections[i + 1];
            
            const startIndex = current.index + current.matchLength;
            const endIndex = next ? next.index : text.length;
            
            let content = text.substring(startIndex, endIndex).trim();
            
            // Clean up content
            content = this._cleanSectionContent(content);
            
            if (content.length > 20) {
                sections.push({
                    key: current.key,
                    name: current.name,
                    icon: current.icon,
                    color: current.color,
                    content: content,
                    wordCount: content.split(/\s+/).length
                });
            }
        }

        return { sections };
    }

    /**
     * Extract using simple sentence-based approach
     * @private
     */
    _extractSimple(text) {
        const sentences = text
            .split(/[.!?]+/)
            .map(s => s.trim())
            .filter(s => s.length > 20);

        if (sentences.length === 0) {
            return { sections: [] };
        }

        const sections = [];

        // First sentence(s) - likely objective/background
        if (sentences[0]) {
            const firstContent = sentences.length > 3 
                ? sentences.slice(0, 2).join('. ') + '.'
                : sentences[0] + '.';
            
            sections.push({
                key: 'keypoint',
                name: 'Key Point',
                icon: 'fas fa-star',
                color: 'primary',
                content: firstContent,
                wordCount: firstContent.split(/\s+/).length
            });
        }

        // Middle sentences - details/findings
        if (sentences.length > 2) {
            const middleStart = sentences.length > 3 ? 2 : 1;
            const middleEnd = sentences.length - 1;
            
            if (middleStart < middleEnd) {
                const middleContent = sentences.slice(middleStart, middleEnd).join('. ') + '.';
                
                sections.push({
                    key: 'details',
                    name: 'Details',
                    icon: 'fas fa-info-circle',
                    color: 'info',
                    content: middleContent,
                    wordCount: middleContent.split(/\s+/).length
                });
            }
        }

        // Last sentence - conclusion
        if (sentences.length > 1) {
            const lastContent = sentences[sentences.length - 1] + '.';
            
            sections.push({
                key: 'takeaway',
                name: 'Takeaway',
                icon: 'fas fa-check-circle',
                color: 'success',
                content: lastContent,
                wordCount: lastContent.split(/\s+/).length
            });
        }

        return { sections };
    }

    /**
     * Clean section content
     * @private
     */
    _cleanSectionContent(content) {
        return content
            .replace(/^\s*[:.\-]\s*/, '') // Remove leading punctuation
            .replace(/\s+/g, ' ')          // Normalize whitespace
            .trim();
    }

    /**
     * Calculate extraction confidence
     * @private
     */
    _calculateConfidence(sections) {
        // Higher confidence if we found standard IMRAD sections
        const standardKeys = ['objective', 'methods', 'results', 'conclusions'];
        const foundStandard = sections.filter(s => standardKeys.includes(s.key)).length;
        
        return Math.min(1, 0.5 + (foundStandard * 0.125));
    }

    /**
     * Render extraction result as HTML
     * @param {ExtractionResult} extraction 
     * @returns {string} HTML string
     */
    renderHTML(extraction) {
        if (!extraction.sections || extraction.sections.length === 0) {
            return `
                <div class="text-center text-muted py-3">
                    <i class="fas fa-exclamation-circle me-2"></i>
                    No structured content could be extracted.
                </div>
            `;
        }

        const typeLabel = extraction.type === 'structured' 
            ? '<span class="badge bg-primary-subtle text-primary small">Structured Format Detected</span>'
            : '<span class="badge bg-secondary-subtle text-secondary small">Sentence-Based Extraction</span>';

        return `
            <div class="template-extraction ${extraction.type}-extraction">
                <div class="d-flex align-items-center justify-content-between mb-3">
                    ${typeLabel}
                    <small class="text-muted">
                        <i class="fas fa-file-alt me-1"></i>${extraction.originalLength} chars
                    </small>
                </div>
                
                <div class="extraction-sections">
                    ${extraction.sections.map(section => `
                        <div class="extraction-section mb-3 ps-3 border-start border-3 border-${section.color}">
                            <div class="d-flex align-items-center mb-1">
                                <i class="${section.icon} text-${section.color} me-2"></i>
                                <strong class="text-${section.color}">${section.name}</strong>
                                <small class="text-muted ms-2">(${section.wordCount} words)</small>
                            </div>
                            <p class="mb-0 small">${this._highlightSignificance(section.content)}</p>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    /**
     * Highlight statistical significance in content
     * @private
     */
    _highlightSignificance(content) {
        let highlighted = content;
        
        // Highlight p-values
        highlighted = highlighted.replace(
            /(p\s*[<=>]\s*0?\.\d+)/gi,
            '<mark class="bg-warning-subtle">$1</mark>'
        );
        
        // Highlight confidence intervals
        highlighted = highlighted.replace(
            /(CI\s*[:=]?\s*[\d\.\-–]+\s*(?:to|[-–])\s*[\d\.]+)/gi,
            '<mark class="bg-info-subtle">$1</mark>'
        );
        
        return highlighted;
    }

    /**
     * Render a simplified, clean HTML output (less visual noise)
     * @param {ExtractionResult} extraction 
     * @returns {string} HTML string
     */
    renderSimpleHTML(extraction) {
        if (!extraction.sections || extraction.sections.length === 0) {
            return '<p class="text-muted">No content could be extracted.</p>';
        }

        // For simple extractions, just return paragraph text
        if (extraction.type !== 'structured') {
            return `<p>${extraction.sections.map(s => s.content).join(' ')}</p>`;
        }

        // For structured, show clean sections without excessive decoration
        return `
            <div class="structured-summary">
                ${extraction.sections.map(section => `
                    <p class="mb-2">
                        <strong>${section.name}:</strong> ${section.content}
                    </p>
                `).join('')}
            </div>
        `;
    }

    /**
     * Get a plain text summary (for non-HTML contexts)
     * @param {ExtractionResult} extraction 
     * @returns {string}
     */
    renderPlainText(extraction) {
        if (!extraction.sections || extraction.sections.length === 0) {
            return 'No structured content could be extracted.';
        }

        return extraction.sections
            .map(s => `${s.name.toUpperCase()}: ${s.content}`)
            .join('\n\n');
    }
}

// ============================================================================
// SINGLETON INSTANCES & EXPORTS
// ============================================================================

// Template Engine singleton
export const templateEngine = new TemplateEngine();

// Abstract Extractor singleton (renamed from templateExtractor for clarity)
export const abstractExtractor = new AbstractExtractor();

// Provides alternative name for API compatibility
export const templateExtractor = abstractExtractor;

// Default export is the template engine
export default templateEngine;

/**
 * @typedef {Object} ExtractionResult
 * @property {Section[]} sections - Extracted sections
 * @property {string} type - 'structured' | 'simple' | 'empty'
 * @property {number} confidence - Extraction confidence (0-1)
 * @property {number} originalLength - Original text length
 */

/**
 * @typedef {Object} Section
 * @property {string} key - Section key
 * @property {string} name - Display name
 * @property {string} icon - FontAwesome icon class
 * @property {string} color - Bootstrap color
 * @property {string} content - Section content
 * @property {number} wordCount - Word count
 */
