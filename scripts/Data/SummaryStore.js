/**
 * @file SummaryStore.js
 * @description Persistent storage for AI-generated summaries with timestamps.
 * Stores summaries separately from articles to preserve them across sessions.
 * Uses IndexedDB for persistence.
 * @module Data/Storage/SummaryStore
 * 
 * DEITY Framework: Data > Storage
 */

import logger from '../Technology/Logger.js';

const DB_NAME = 'vitai_summaries';
const DB_VERSION = 1;
const STORE_NAME = 'summaries';

class SummaryStore {
    constructor() {
        if (SummaryStore.instance) {
            return SummaryStore.instance;
        }
        SummaryStore.instance = this;
        
        this.db = null;
        this.memoryCache = new Map();
        this.isReady = false;
        this._initPromise = this._initDB();
    }

    /**
     * Initialize IndexedDB
     * @private
     */
    async _initDB() {
        return new Promise((resolve, reject) => {
            try {
                const request = indexedDB.open(DB_NAME, DB_VERSION);

                request.onerror = () => {
                    logger.warn('SummaryStore: IndexedDB not available, using memory only');
                    this.isReady = true;
                    resolve();
                };

                request.onsuccess = (event) => {
                    this.db = event.target.result;
                    this.isReady = true;
                    logger.info('SummaryStore: IndexedDB initialized');
                    this._loadAllToCache();
                    resolve();
                };

                request.onupgradeneeded = (event) => {
                    const db = event.target.result;
                    
                    if (!db.objectStoreNames.contains(STORE_NAME)) {
                        const store = db.createObjectStore(STORE_NAME, { keyPath: 'articleId' });
                        store.createIndex('timestamp', 'timestamp', { unique: false });
                        store.createIndex('method', 'method', { unique: false });
                        logger.info('SummaryStore: Created object store');
                    }
                };
            } catch (error) {
                logger.warn('SummaryStore: IndexedDB initialization failed', error);
                this.isReady = true;
                resolve();
            }
        });
    }

    /**
     * Wait for store to be ready
     */
    async ready() {
        await this._initPromise;
    }

    /**
     * Load all summaries from IndexedDB to memory cache
     * @private
     */
    async _loadAllToCache() {
        if (!this.db) return;

        try {
            const tx = this.db.transaction(STORE_NAME, 'readonly');
            const store = tx.objectStore(STORE_NAME);
            const request = store.getAll();

            request.onsuccess = () => {
                const summaries = request.result || [];
                summaries.forEach(summary => {
                    this.memoryCache.set(summary.articleId, summary);
                });
                logger.info(`SummaryStore: Loaded ${summaries.length} summaries to cache`);
            };
        } catch (error) {
            logger.error('SummaryStore: Failed to load summaries', error);
        }
    }

    /**
     * Store a summary for an article
     * @param {string} articleId - Article ID (PMID, DOI, etc.)
     * @param {Object} summaryData - Summary data
     */
    async store(articleId, summaryData) {
        await this.ready();
        
        if (!articleId || !summaryData) {
            logger.warn('SummaryStore: Invalid store request');
            return;
        }

        const entry = {
            articleId: String(articleId),
            text: summaryData.text || summaryData.summary || '',
            method: summaryData.method || summaryData.methodId || 'unknown',
            methodLabel: summaryData.methodLabel || summaryData.methodName || null,
            timestamp: summaryData.timestamp || new Date().toISOString(),
            modelName: summaryData.modelName || null,
            processingTime: summaryData.processingTime || null,
            tokenCount: summaryData.tokenCount || null,
            // Provenance: which part of the article was summarised. Persisted
            // explicitly so downstream consumers (export, audit, replay) can
            // never confuse an abstract summary with a full-text summary.
            // Defaults to 'abstract' for backward compatibility with entries
            // written before this field was introduced.
            source: summaryData.source || 'abstract',
            createdAt: new Date().toISOString()
        };

        // Store in memory cache
        this.memoryCache.set(entry.articleId, entry);

        // Persist to IndexedDB
        if (this.db) {
            try {
                const tx = this.db.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                store.put(entry);
                logger.debug(`SummaryStore: Stored summary for ${articleId}`);
            } catch (error) {
                logger.error('SummaryStore: Failed to persist summary', error);
            }
        }

        // Also update ExportRegistry
        if (window.exportRegistry) {
            window.exportRegistry.storeSummary(articleId, entry);
        }
    }

    /**
     * Get a summary for an article
     * @param {string} articleId - Article ID
     * @returns {Object|null} Summary data or null
     */
    async get(articleId) {
        await this.ready();
        
        if (!articleId) return null;
        
        const id = String(articleId);
        
        // Check memory cache first
        if (this.memoryCache.has(id)) {
            return this.memoryCache.get(id);
        }

        // Try IndexedDB
        if (this.db) {
            return new Promise((resolve) => {
                try {
                    const tx = this.db.transaction(STORE_NAME, 'readonly');
                    const store = tx.objectStore(STORE_NAME);
                    const request = store.get(id);

                    request.onsuccess = () => {
                        const result = request.result || null;
                        if (result) {
                            this.memoryCache.set(id, result);
                        }
                        resolve(result);
                    };

                    request.onerror = () => {
                        resolve(null);
                    };
                } catch (error) {
                    resolve(null);
                }
            });
        }

        return null;
    }

    /**
     * Check if a summary exists for an article
     * @param {string} articleId - Article ID
     * @returns {boolean}
     */
    has(articleId) {
        return this.memoryCache.has(String(articleId));
    }

    /**
     * Get all stored summaries
     * @returns {Array} All summary entries
     */
    async getAll() {
        await this.ready();
        return Array.from(this.memoryCache.values());
    }

    /**
     * Get summaries by method
     * @param {string} method - Summary method ID
     * @returns {Array} Summaries with that method
     */
    async getByMethod(method) {
        await this.ready();
        return Array.from(this.memoryCache.values())
            .filter(s => s.method === method);
    }

    /**
     * Delete a summary
     * @param {string} articleId - Article ID
     */
    async delete(articleId) {
        await this.ready();
        
        const id = String(articleId);
        this.memoryCache.delete(id);

        if (this.db) {
            try {
                const tx = this.db.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                store.delete(id);
                logger.debug(`SummaryStore: Deleted summary for ${articleId}`);
            } catch (error) {
                logger.error('SummaryStore: Failed to delete summary', error);
            }
        }
    }

    /**
     * Clear all summaries
     */
    async clear() {
        await this.ready();
        
        this.memoryCache.clear();

        if (this.db) {
            try {
                const tx = this.db.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                store.clear();
                logger.info('SummaryStore: Cleared all summaries');
            } catch (error) {
                logger.error('SummaryStore: Failed to clear summaries', error);
            }
        }
    }

    /**
     * Get storage statistics
     * @returns {Object} Stats
     */
    async getStats() {
        await this.ready();
        
        const summaries = Array.from(this.memoryCache.values());
        const methodCounts = {};
        
        summaries.forEach(s => {
            methodCounts[s.method] = (methodCounts[s.method] || 0) + 1;
        });

        return {
            totalSummaries: summaries.length,
            byMethod: methodCounts,
            oldestTimestamp: summaries.length > 0 
                ? summaries.reduce((min, s) => s.timestamp < min ? s.timestamp : min, summaries[0].timestamp)
                : null,
            newestTimestamp: summaries.length > 0
                ? summaries.reduce((max, s) => s.timestamp > max ? s.timestamp : max, summaries[0].timestamp)
                : null
        };
    }

    /**
     * Inject summaries into articles array
     * @param {Array} articles - Articles to enrich
     * @returns {Array} Articles with aiSummary field populated
     */
    async injectIntoArticles(articles) {
        await this.ready();
        
        return articles.map(article => {
            const id = article.id || article.metrics?.pmid || article.doi;
            const summary = this.memoryCache.get(String(id));
            
            if (summary && !article.aiSummary) {
                return {
                    ...article,
                    aiSummary: {
                        text: summary.text,
                        method: summary.method,
                        methodLabel: summary.methodLabel,
                        timestamp: summary.timestamp,
                        modelName: summary.modelName
                    }
                };
            }
            return article;
        });
    }

    /**
     * Export summaries for backup
     * @returns {Object} Export data
     */
    async export() {
        await this.ready();
        
        return {
            version: '1.0',
            exportedAt: new Date().toISOString(),
            summaries: Array.from(this.memoryCache.values())
        };
    }

    /**
     * Import summaries from backup
     * @param {Object} data - Import data
     */
    async import(data) {
        await this.ready();
        
        if (!data || !Array.isArray(data.summaries)) {
            throw new Error('Invalid import data format');
        }

        for (const summary of data.summaries) {
            if (summary.articleId) {
                await this.store(summary.articleId, summary);
            }
        }

        logger.info(`SummaryStore: Imported ${data.summaries.length} summaries`);
    }
}

// Export as Singleton
const summaryStore = new SummaryStore();
window.summaryStore = summaryStore;
export default summaryStore;
