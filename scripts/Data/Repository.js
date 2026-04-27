/**
 * @file Repository.js
 * @description The central in-memory store for application data.
 * Manages the state of loaded articles with full timestamp tracking.
 * @module Data/Storage/Repository
 * 
 * DEITY Framework: Data > Storage
 */

import logger from '../Technology/Logger.js';
import queryEngine from './QueryEngine.js';
import schema from './Schema.js';

class Repository {
    constructor() {
        this.articles = [];
        this.subscribers = new Set();
        this._sessionStartTime = new Date().toISOString();
    }

    /**
     * Add articles to the repository.
     * Dedupes based on ID or DOI. Tracks timestamps for all operations.
     * @param {Array} newArticles - Array of article objects.
     * @param {Object} options - Options { source, query }
     */
    add(newArticles, options = {}) {
        let addedCount = 0;
        const loadTimestamp = new Date().toISOString();
        const { source = 'unknown', query = null } = options;
        
        newArticles.forEach(raw => {
            // 1. Normalize
            const article = schema.normalize(raw);
            
            // 2. Validate
            if (!schema.validate(article)) return;

            // 3. Dedupe
            const existingIndex = this.articles.findIndex(a => 
                (a.id === article.id) || 
                (a.doi && article.doi && a.doi === article.doi) ||
                (a.title === article.title)
            );

            // 4. Add timestamps and metadata
            article.loadedAt = loadTimestamp;
            article._metadata = {
                loadedAt: loadTimestamp,
                loadSource: source,
                loadQuery: query,
                sessionId: this._sessionStartTime
            };

            if (existingIndex === -1) {
                // New article
                this.articles.push(article);
                addedCount++;
            } else {
                // Merge existing with new data, preserve original load time
                const existing = this.articles[existingIndex];
                const updatedArticle = {
                    ...existing,
                    ...article,
                    loadedAt: existing.loadedAt, // Preserve original load time
                    updatedAt: loadTimestamp,
                    _metadata: {
                        ...existing._metadata,
                        updatedAt: loadTimestamp,
                        updateCount: (existing._metadata?.updateCount || 0) + 1
                    }
                };
                this.articles[existingIndex] = updatedArticle;
            }
        });

        if (addedCount > 0) {
            logger.info(`Repository: Added ${addedCount} new articles. Total: ${this.articles.length}`);
            this._notify();
        }
    }

    /**
     * Get all articles.
     * @returns {Array}
     */
    getAll() {
        return [...this.articles];
    }

    /**
     * Get all articles with injected AI summaries
     * @returns {Array}
     */
    async getAllWithSummaries() {
        const articles = [...this.articles];
        
        // Inject summaries from SummaryStore if available
        if (window.summaryStore) {
            return await window.summaryStore.injectIntoArticles(articles);
        }
        
        // Also check ExportRegistry
        if (window.exportRegistry) {
            return window.exportRegistry.injectSummaries(articles);
        }
        
        return articles;
    }

    /**
     * Find articles matching criteria.
     * @param {Object} criteria 
     * @returns {Array}
     */
    find(criteria) {
        return queryEngine.filter(this.articles, criteria);
    }

    /**
     * Search for articles.
     * @param {string} query 
     * @returns {Array}
     */
    search(query) {
        return queryEngine.search(this.articles, query);
    }

    /**
     * Clear all data.
     */
    clear() {
        const count = this.articles.length;
        this.articles = [];
        this._notify();
        logger.info(`Repository: Cleared ${count} articles.`);
    }

    /**
     * Subscribe to data changes.
     * @param {Function} callback 
     */
    subscribe(callback) {
        this.subscribers.add(callback);
    }

    unsubscribe(callback) {
        this.subscribers.delete(callback);
    }

    _notify() {
        this.subscribers.forEach(cb => cb(this.articles));
    }

    /**
     * Get a single article by ID, PMID, or DOI.
     * @param {string} identifier - The ID, PMID, or DOI of the article.
     * @returns {Object|null} The article or null if not found.
     */
    getById(identifier) {
        if (!identifier) return null;
        const id = String(identifier);
        return this.articles.find(a => 
            a.id === id || 
            a.doi === id || 
            (a.metrics && a.metrics.pmid === id) ||
            (a.metrics && a.metrics.pmcid === id)
        ) || null;
    }

    /**
     * Update an article's AI summary
     * @param {string} identifier - Article ID
     * @param {Object} summaryData - Summary data
     */
    updateSummary(identifier, summaryData) {
        const article = this.getById(identifier);
        if (!article) return false;

        const index = this.articles.indexOf(article);
        if (index === -1) return false;

        const timestamp = new Date().toISOString();
        
        this.articles[index] = {
            ...article,
            aiSummary: {
                text: summaryData.text || summaryData.summary,
                method: summaryData.method || summaryData.methodId,
                methodLabel: summaryData.methodLabel,
                timestamp: summaryData.timestamp || timestamp,
                modelName: summaryData.modelName
            },
            summarizedAt: timestamp,
            updatedAt: timestamp
        };

        // Also store in SummaryStore for persistence
        if (window.summaryStore) {
            window.summaryStore.store(identifier, summaryData);
        }

        logger.debug(`Repository: Updated summary for ${identifier}`);
        this._notify();
        return true;
    }

    /**
     * Get repository statistics
     * @returns {Object} Stats
     */
    getStats() {
        const articles = this.articles;
        
        return {
            totalArticles: articles.length,
            withAbstract: articles.filter(a => a.abstract).length,
            withAISummary: articles.filter(a => a.aiSummary?.text).length,
            withFullText: articles.filter(a => a.metrics?.pmcid).length,
            openAccess: articles.filter(a => a.isOpenAccess).length,
            totalCitations: articles.reduce((sum, a) => sum + (a.citations || 0), 0),
            sessionStart: this._sessionStartTime,
            uniqueSources: [...new Set(articles.map(a => a.source).filter(Boolean))],
            yearRange: this._getYearRange(articles)
        };
    }

    /**
     * Get year range of articles
     * @private
     */
    _getYearRange(articles) {
        const years = articles
            .map(a => parseInt(a.pubYear || a.year))
            .filter(y => !isNaN(y));
        
        if (years.length === 0) return null;
        
        return {
            min: Math.min(...years),
            max: Math.max(...years)
        };
    }

    /**
     * Export repository data for backup/restore
     * @returns {Object} Export data
     */
    export() {
        return {
            version: '2.0',
            exportedAt: new Date().toISOString(),
            sessionStart: this._sessionStartTime,
            articleCount: this.articles.length,
            articles: this.articles
        };
    }

    /**
     * Import articles from backup
     * @param {Object} data - Import data
     */
    import(data) {
        if (!data || !Array.isArray(data.articles)) {
            throw new Error('Invalid import data format');
        }

        const importTimestamp = new Date().toISOString();
        
        data.articles.forEach(article => {
            article._metadata = {
                ...article._metadata,
                importedAt: importTimestamp,
                originalExportTime: data.exportedAt
            };
        });

        this.add(data.articles, { source: 'import' });
        logger.info(`Repository: Imported ${data.articles.length} articles`);
    }
}

// Export as Singleton
const repository = new Repository();
window.repository = repository;
export default repository;
