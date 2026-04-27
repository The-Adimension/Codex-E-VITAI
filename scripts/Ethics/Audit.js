/**
 * @file Audit.js
 * @description Maintains a persistent log of sensitive system actions.
 * Ensures transparency and accountability for AI and user interactions.
 * Uses IndexedDB for persistence.
 * @module Ethics/Audit
 */

import logger from '../Technology/Logger.js';

const DB_NAME = 'vitai_audit_log';
const DB_VERSION = 1;
const STORE_NAME = 'audit_entries';

class AuditLogger {
    constructor() {
        if (AuditLogger.instance) {
            return AuditLogger.instance;
        }
        AuditLogger.instance = this;
        
        this.db = null;
        this.memoryCache = [];
        this.maxLogs = 1000;
        this.isReady = false;
        this._initPromise = this._initDB();
    }

    /**
     * Initialize IndexedDB
     * @private
     */
    async _initDB() {
        return new Promise((resolve) => {
            try {
                const request = indexedDB.open(DB_NAME, DB_VERSION);

                request.onerror = () => {
                    logger.warn('AuditLogger: IndexedDB not available, using memory only');
                    this.isReady = true;
                    resolve();
                };

                request.onsuccess = (event) => {
                    this.db = event.target.result;
                    this.isReady = true;
                    logger.info('AuditLogger: IndexedDB initialized');
                    this._loadAllToCache();
                    resolve();
                };

                request.onupgradeneeded = (event) => {
                    const db = event.target.result;
                    
                    if (!db.objectStoreNames.contains(STORE_NAME)) {
                        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
                        store.createIndex('timestamp', 'timestamp', { unique: false });
                        store.createIndex('action', 'action', { unique: false });
                        store.createIndex('actor', 'actor', { unique: false });
                        logger.info('AuditLogger: Created object store');
                    }
                };
            } catch (error) {
                logger.warn('AuditLogger: IndexedDB initialization failed', error);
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
     * Load all entries from IndexedDB to memory cache
     * @private
     */
    async _loadAllToCache() {
        if (!this.db) return;

        try {
            const tx = this.db.transaction(STORE_NAME, 'readonly');
            const store = tx.objectStore(STORE_NAME);
            const index = store.index('timestamp');
            const request = index.getAll();

            request.onsuccess = () => {
                const entries = request.result || [];
                this.memoryCache = entries.sort((a, b) => 
                    new Date(b.timestamp) - new Date(a.timestamp)
                ).slice(0, this.maxLogs);
                logger.info(`AuditLogger: Loaded ${this.memoryCache.length} entries from IndexedDB`);
            };
        } catch (error) {
            logger.error('AuditLogger: Failed to load entries', error);
        }
    }

    /**
     * Log a sensitive action.
     * @param {string} action - The action name (e.g., 'CONSENT_GRANTED', 'MODEL_EXECUTION').
     * @param {Object} details - Contextual details.
     * @param {string} [actor='SYSTEM'] - Who performed the action ('USER', 'SYSTEM', 'AI').
     */
    log(action, details = {}, actor = 'SYSTEM') {
        const entry = {
            id: crypto.randomUUID(),
            timestamp: new Date().toISOString(),
            actor,
            action,
            details,
            hash: this._generateHash(action + JSON.stringify(details) + new Date().toISOString())
        };

        this.memoryCache.unshift(entry);

        const pruned = [];
        while (this.memoryCache.length > this.maxLogs) {
            const removed = this.memoryCache.pop();
            pruned.push(removed.id);
        }

        if (this.db) {
            try {
                const tx = this.db.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                store.put(entry);
                for (const id of pruned) {
                    store.delete(id);
                }
            } catch (error) {
                logger.error('AuditLogger: Failed to persist entry', error);
            }
        }

        logger.info(`[AUDIT] ${actor} performed ${action}`, details);
    }

    /**
     * Export logs for review.
     * @returns {Array} The log history (from memory cache).
     */
    getHistory() {
        return [...this.memoryCache];
    }

    /**
     * Get entries by action type
     * @param {string} action - The action to filter by
     * @returns {Array} Filtered entries
     */
    getByAction(action) {
        return this.memoryCache.filter(entry => entry.action === action);
    }

    /**
     * Get entries by actor
     * @param {string} actor - The actor to filter by
     * @returns {Array} Filtered entries
     */
    getByActor(actor) {
        return this.memoryCache.filter(entry => entry.actor === actor);
    }

    /**
     * Get entries within a time range
     * @param {Date} startDate - Start of range
     * @param {Date} endDate - End of range
     * @returns {Array} Filtered entries
     */
    getByDateRange(startDate, endDate) {
        return this.memoryCache.filter(entry => {
            const entryDate = new Date(entry.timestamp);
            return entryDate >= startDate && entryDate <= endDate;
        });
    }

    /**
     * Clear all logs (requires explicit user action).
     */
    async clear() {
        const clearEntry = {
            id: crypto.randomUUID(),
            timestamp: new Date().toISOString(),
            actor: 'USER',
            action: 'AUDIT_LOG_CLEARED',
            details: { reason: 'User request', entriesCleared: this.memoryCache.length },
            hash: this._generateHash('AUDIT_LOG_CLEARED' + new Date().toISOString())
        };

        this.memoryCache = [clearEntry];

        if (this.db) {
            try {
                const tx = this.db.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                store.clear();
                store.put(clearEntry);
            } catch (error) {
                logger.error('AuditLogger: Failed to clear IndexedDB', error);
            }
        }
    }

    /**
     * Simple hash generation for integrity check.
     * @private
     */
    _generateHash(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash;
        }
        return hash.toString(16);
    }

    /**
     * Export all logs as JSON for GDPR data portability
     * @returns {string} JSON string of all logs
     */
    exportAsJSON() {
        return JSON.stringify({
            exportedAt: new Date().toISOString(),
            totalEntries: this.memoryCache.length,
            entries: this.memoryCache
        }, null, 2);
    }
}

// Singleton export
const auditLogger = new AuditLogger();
window.auditLogger = auditLogger;
export default auditLogger;
