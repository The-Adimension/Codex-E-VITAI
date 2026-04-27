/**
 * @file SearchCache.js
 * @description Intelligent caching layer for API search results.
 * Implements cache-first strategy with TTL, pagination support, and 
 * incremental loading for large result sets.
 * @module Data/Storage/SearchCache
 */

import logger from '../Technology/Logger.js';

class SearchCache {
    constructor() {
        if (SearchCache.instance) {
            return SearchCache.instance;
        }
        SearchCache.instance = this;

        // In-memory cache for session
        this.cache = new Map();
        
        // IndexedDB for persistent cache
        this.dbName = 'VITAI_SearchCache';
        this.dbVersion = 1;
        this.db = null;
        
        // Cache configuration
        this.config = {
            ttl: 30 * 60 * 1000,         // 30 minutes cache TTL
            maxEntries: 50,               // Maximum cached queries
            maxResultsPerQuery: 1000,     // Max results to cache per query
            chunkSize: 25,                // Results per API request chunk
            retryDelay: 1000,             // Delay between retries (ms)
            maxRetries: 3                 // Max retry attempts
        };
        
        // Rate limiting
        this.rateLimiter = {
            lastRequest: 0,
            minInterval: 350,             // Minimum ms between requests (NCBI recommends 3/sec)
            requestCount: 0,
            windowStart: Date.now(),
            maxRequestsPerWindow: 10,     // Max requests per window
            windowDuration: 1000          // Window duration in ms
        };
    }

    /**
     * Initialize IndexedDB for persistent caching
     */
    async initialize() {
        try {
            this.db = await this._openDatabase();
            logger.info('SearchCache: IndexedDB initialized');
            
            // Clean up expired entries on startup
            await this._cleanupExpired();
        } catch (error) {
            logger.warn('SearchCache: IndexedDB unavailable, using memory-only cache', error);
        }
    }

    /**
     * Open IndexedDB database
     */
    _openDatabase() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, this.dbVersion);
            
            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve(request.result);
            
            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                
                // Store for cached search results
                if (!db.objectStoreNames.contains('searches')) {
                    const store = db.createObjectStore('searches', { keyPath: 'cacheKey' });
                    store.createIndex('timestamp', 'timestamp');
                    store.createIndex('query', 'query');
                }
                
                // Store for pagination state
                if (!db.objectStoreNames.contains('pagination')) {
                    db.createObjectStore('pagination', { keyPath: 'cacheKey' });
                }
            };
        });
    }

    /**
     * Generate a unique cache key for a query
     * @param {string} query - The search query
     * @param {Object} options - Search options
     * @returns {string} Cache key
     */
    _generateCacheKey(query, options = {}) {
        const normalized = {
            query: query.toLowerCase().trim(),
            limit: options.limit || 25,
            source: options.source || 'EuropePMC'
        };
        return btoa(JSON.stringify(normalized)).replace(/[/+=]/g, '_');
    }

    /**
     * Check if cached data is still valid
     * @param {Object} cacheEntry - Cached data entry
     * @returns {boolean} True if valid
     */
    _isValid(cacheEntry) {
        if (!cacheEntry || !cacheEntry.timestamp) return false;
        return (Date.now() - cacheEntry.timestamp) < this.config.ttl;
    }

    /**
     * Enforce rate limiting
     */
    async _enforceRateLimit() {
        const now = Date.now();
        
        // Reset window if expired
        if (now - this.rateLimiter.windowStart > this.rateLimiter.windowDuration) {
            this.rateLimiter.windowStart = now;
            this.rateLimiter.requestCount = 0;
        }
        
        // Check if we've exceeded rate limit
        if (this.rateLimiter.requestCount >= this.rateLimiter.maxRequestsPerWindow) {
            const waitTime = this.rateLimiter.windowDuration - (now - this.rateLimiter.windowStart);
            logger.debug(`SearchCache: Rate limit reached, waiting ${waitTime}ms`);
            await this._sleep(waitTime);
            this.rateLimiter.windowStart = Date.now();
            this.rateLimiter.requestCount = 0;
        }
        
        // Ensure minimum interval between requests
        const timeSinceLastRequest = now - this.rateLimiter.lastRequest;
        if (timeSinceLastRequest < this.rateLimiter.minInterval) {
            await this._sleep(this.rateLimiter.minInterval - timeSinceLastRequest);
        }
        
        this.rateLimiter.lastRequest = Date.now();
        this.rateLimiter.requestCount++;
    }

    _sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Get cached results for a query
     * @param {string} query - Search query
     * @param {Object} options - Search options
     * @returns {Promise<Object|null>} Cached results or null
     */
    async get(query, options = {}) {
        const cacheKey = this._generateCacheKey(query, options);
        
        // Try memory cache first
        if (this.cache.has(cacheKey)) {
            const entry = this.cache.get(cacheKey);
            if (this._isValid(entry)) {
                logger.debug(`SearchCache: Memory cache hit for "${query}"`);
                return entry;
            }
            this.cache.delete(cacheKey);
        }
        
        // Try IndexedDB
        if (this.db) {
            try {
                const entry = await this._getFromDB(cacheKey);
                if (entry && this._isValid(entry)) {
                    // Restore to memory cache
                    this.cache.set(cacheKey, entry);
                    logger.debug(`SearchCache: IndexedDB cache hit for "${query}"`);
                    return entry;
                }
            } catch (error) {
                logger.warn('SearchCache: Failed to read from IndexedDB', error);
            }
        }
        
        return null;
    }

    /**
     * Store results in cache
     * @param {string} query - Search query
     * @param {Object} options - Search options
     * @param {Object} data - Data to cache (results, totalHits, etc.)
     */
    async set(query, options, data) {
        const cacheKey = this._generateCacheKey(query, options);
        
        const entry = {
            cacheKey,
            query,
            options,
            results: data.results || [],
            totalHits: data.totalHits || 0,
            loadedCount: data.results?.length || 0,
            isComplete: data.isComplete || false,
            timestamp: Date.now(),
            lastAccessed: Date.now()
        };
        
        // Store in memory
        this.cache.set(cacheKey, entry);
        
        // Limit memory cache size
        if (this.cache.size > this.config.maxEntries) {
            const oldest = [...this.cache.entries()]
                .sort((a, b) => a[1].lastAccessed - b[1].lastAccessed)[0];
            if (oldest) this.cache.delete(oldest[0]);
        }
        
        // Persist to IndexedDB
        if (this.db) {
            try {
                await this._saveToDB(entry);
            } catch (error) {
                logger.warn('SearchCache: Failed to persist to IndexedDB', error);
            }
        }
        
        logger.debug(`SearchCache: Cached ${entry.loadedCount} results for "${query}"`);
    }

    /**
     * Update cached results with additional data (for pagination)
     * @param {string} query - Search query
     * @param {Object} options - Search options
     * @param {Array} newResults - New results to append
     */
    async append(query, options, newResults) {
        const cacheKey = this._generateCacheKey(query, options);
        const entry = await this.get(query, options);
        
        if (entry) {
            // Dedupe and append
            const existingIds = new Set(entry.results.map(r => r.id || r.doi));
            const uniqueNew = newResults.filter(r => !existingIds.has(r.id || r.doi));
            
            entry.results = [...entry.results, ...uniqueNew];
            entry.loadedCount = entry.results.length;
            entry.isComplete = entry.loadedCount >= entry.totalHits;
            entry.timestamp = Date.now();
            
            await this.set(query, options, entry);
            
            logger.debug(`SearchCache: Appended ${uniqueNew.length} results, total: ${entry.loadedCount}`);
        }
    }

    /**
     * Get pagination state for incremental loading
     * @param {string} query - Search query
     * @param {Object} options - Search options
     * @returns {Object} Pagination state
     */
    async getPaginationState(query, options) {
        const cached = await this.get(query, options);
        
        return {
            loadedCount: cached?.loadedCount || 0,
            totalHits: cached?.totalHits || 0,
            isComplete: cached?.isComplete || false,
            hasMore: cached ? (cached.loadedCount < cached.totalHits) : true,
            nextOffset: cached?.loadedCount || 0
        };
    }

    /**
     * Fetch with caching and automatic pagination
     * @param {Function} fetchFn - The actual fetch function to call
     * @param {string} query - Search query
     * @param {Object} options - Search options
     * @param {Function} onProgress - Progress callback
     * @returns {Promise<Object>} Results with cache status
     */
    async fetchWithCache(fetchFn, query, options = {}, onProgress = null) {
        const requestedLimit = options.limit || 25;
        
        // Check cache first
        const cached = await this.get(query, options);
        
        if (cached) {
            // If we have enough cached results, return them
            if (cached.loadedCount >= requestedLimit || cached.isComplete) {
                logger.info(`SearchCache: Serving ${Math.min(cached.loadedCount, requestedLimit)} results from cache`);
                return {
                    results: cached.results.slice(0, requestedLimit),
                    totalHits: cached.totalHits,
                    fromCache: true,
                    cacheStatus: 'hit'
                };
            }
            
            // Need to load more - continue from where we left off
            logger.info(`SearchCache: Partial cache hit, loading more (have ${cached.loadedCount}, need ${requestedLimit})`);
        }
        
        // Fetch with rate limiting and chunking
        try {
            const startOffset = cached?.loadedCount || 0;
            const remaining = requestedLimit - startOffset;
            
            // Enforce rate limit before request
            await this._enforceRateLimit();
            
            if (onProgress) {
                onProgress({
                    phase: 'fetching',
                    loaded: startOffset,
                    total: requestedLimit,
                    message: `Loading articles ${startOffset + 1} - ${requestedLimit}...`
                });
            }
            
            // Fetch the remaining results
            const response = await this._fetchWithRetry(fetchFn, query, {
                ...options,
                limit: remaining,
                offset: startOffset
            });
            
            if (!response || !response.results) {
                throw new Error('Invalid API response');
            }
            
            // Combine with cached results
            const allResults = cached 
                ? [...cached.results, ...response.results]
                : response.results;
            
            const totalHits = response.totalHits || allResults.length;
            
            // Cache the combined results
            await this.set(query, options, {
                results: allResults,
                totalHits,
                isComplete: allResults.length >= totalHits
            });
            
            if (onProgress) {
                onProgress({
                    phase: 'complete',
                    loaded: allResults.length,
                    total: totalHits,
                    message: `Loaded ${allResults.length} of ${totalHits} articles`
                });
            }
            
            return {
                results: allResults.slice(0, requestedLimit),
                totalHits,
                fromCache: false,
                cacheStatus: cached ? 'partial' : 'miss'
            };
            
        } catch (error) {
            logger.error('SearchCache: Fetch failed', error);
            
            // Return cached results if available, even if stale
            if (cached) {
                logger.warn('SearchCache: Returning stale cache due to fetch failure');
                return {
                    results: cached.results.slice(0, requestedLimit),
                    totalHits: cached.totalHits,
                    fromCache: true,
                    cacheStatus: 'stale',
                    error: error.message
                };
            }
            
            throw error;
        }
    }

    /**
     * Fetch with retry logic
     */
    async _fetchWithRetry(fetchFn, query, options, attempt = 1) {
        try {
            return await fetchFn(query, options);
        } catch (error) {
            if (attempt < this.config.maxRetries) {
                const delay = this.config.retryDelay * Math.pow(2, attempt - 1);
                logger.warn(`SearchCache: Retry ${attempt}/${this.config.maxRetries} after ${delay}ms`);
                await this._sleep(delay);
                return this._fetchWithRetry(fetchFn, query, options, attempt + 1);
            }
            throw error;
        }
    }

    /**
     * Load more results incrementally
     * @param {Function} fetchFn - Fetch function
     * @param {string} query - Search query
     * @param {Object} options - Search options
     * @param {number} additionalCount - How many more to load
     */
    async loadMore(fetchFn, query, options, additionalCount = 25) {
        const state = await this.getPaginationState(query, options);
        
        if (state.isComplete) {
            logger.info('SearchCache: All results already loaded');
            return { results: [], hasMore: false };
        }
        
        await this._enforceRateLimit();
        
        const response = await this._fetchWithRetry(fetchFn, query, {
            ...options,
            limit: additionalCount,
            offset: state.nextOffset
        });
        
        if (response?.results?.length > 0) {
            await this.append(query, options, response.results);
        }
        
        return {
            results: response?.results || [],
            hasMore: state.loadedCount + (response?.results?.length || 0) < state.totalHits
        };
    }

    /**
     * Clear cache for a specific query
     */
    async clearQuery(query, options = {}) {
        const cacheKey = this._generateCacheKey(query, options);
        this.cache.delete(cacheKey);
        
        if (this.db) {
            await this._deleteFromDB(cacheKey);
        }
    }

    /**
     * Clear all cached data
     */
    async clearAll() {
        this.cache.clear();
        
        if (this.db) {
            const transaction = this.db.transaction(['searches', 'pagination'], 'readwrite');
            transaction.objectStore('searches').clear();
            transaction.objectStore('pagination').clear();
        }
        
        logger.info('SearchCache: All cache cleared');
    }

    /**
     * Get cache statistics
     */
    getStats() {
        const entries = [...this.cache.values()];
        return {
            entryCount: entries.length,
            totalResults: entries.reduce((sum, e) => sum + e.loadedCount, 0),
            oldestEntry: entries.length > 0 
                ? new Date(Math.min(...entries.map(e => e.timestamp)))
                : null,
            memoryEstimate: JSON.stringify([...this.cache.entries()]).length
        };
    }

    // IndexedDB helpers
    async _getFromDB(cacheKey) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['searches'], 'readonly');
            const request = transaction.objectStore('searches').get(cacheKey);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async _saveToDB(entry) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['searches'], 'readwrite');
            const request = transaction.objectStore('searches').put(entry);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async _deleteFromDB(cacheKey) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['searches'], 'readwrite');
            const request = transaction.objectStore('searches').delete(cacheKey);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async _cleanupExpired() {
        if (!this.db) return;
        
        const cutoff = Date.now() - this.config.ttl;
        
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['searches'], 'readwrite');
            const store = transaction.objectStore('searches');
            const index = store.index('timestamp');
            const range = IDBKeyRange.upperBound(cutoff);
            
            const request = index.openCursor(range);
            let deletedCount = 0;
            
            request.onsuccess = (event) => {
                const cursor = event.target.result;
                if (cursor) {
                    cursor.delete();
                    deletedCount++;
                    cursor.continue();
                } else {
                    if (deletedCount > 0) {
                        logger.info(`SearchCache: Cleaned up ${deletedCount} expired entries`);
                    }
                    resolve(deletedCount);
                }
            };
            request.onerror = () => reject(request.error);
        });
    }
}

// Export singleton
const searchCache = new SearchCache();
export default searchCache;
