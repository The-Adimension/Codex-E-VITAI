/**
 * @file Schema.js
 * @description Defines the standard data models and validation logic for the application.
 * Ensures all data entering the system is normalized and consistent.
 * @module Data/Schema
 */

import logger from '../Technology/Logger.js';

/**
 * Sentinel string used across the codebase when an article record has no
 * abstract supplied by the source. Centralised here so the literal is not
 * duplicated and so identity comparisons remain reliable. Treat any value
 * equal to this sentinel as "abstract is missing" — never as content.
 * @constant {string}
 */
export const NO_ABSTRACT_SENTINEL = 'No abstract available.';

class Schema {
    constructor() {
        // The standard Article model definition (for reference/docs)
        this.articleModel = {
            id: 'string (unique)',
            source: 'string (e.g., EuropePMC)',
            title: 'string',
            authors: 'array of strings',
            year: 'number',
            date: 'string (ISO)',
            doi: 'string (optional)',
            abstract: 'string',
            url: 'string',
            citations: 'number (default 0)',
            metrics: 'object (optional)'
        };
    }

    /**
     * Normalize a raw data object into a standard Article.
     * Preserves all original fields while ensuring required fields exist.
     * @param {Object} raw - The raw data from a source.
     * @returns {Object} The normalized article object.
     */
    normalize(raw) {
        // Start with the raw data to preserve all source-specific fields
        return {
            ...raw, // Preserve all original fields (authorList, journalInfo, keywords, etc.)
            // Ensure required fields have defaults
            id: raw.id || crypto.randomUUID(),
            source: raw.source || 'Unknown',
            title: (raw.title || 'Untitled').trim(),
            authors: Array.isArray(raw.authors) ? raw.authors : (raw.authors ? [raw.authors] : ['Unknown']),
            year: parseInt(raw.year) || new Date().getFullYear(),
            date: raw.date || new Date().toISOString(),
            doi: raw.doi || null,
            abstract: (raw.abstract || NO_ABSTRACT_SENTINEL).trim(),
            url: raw.url || '#',
            citations: parseInt(raw.citations) || 0,
            metrics: raw.metrics || {}
        };
    }

    /**
     * Validate an article object against the schema.
     * @param {Object} article - The article to validate.
     * @returns {boolean} True if valid.
     */
    validate(article) {
        if (!article || typeof article !== 'object') {
            logger.warn('Schema: Invalid article object (not an object).');
            return false;
        }

        if (!article.title) {
            logger.warn('Schema: Article missing title.', article);
            return false;
        }

        if (!article.source) {
            logger.warn('Schema: Article missing source.', article);
            return false;
        }

        return true;
    }
}

// Export as Singleton
const schema = new Schema();
window.schema = schema;
export default schema;
