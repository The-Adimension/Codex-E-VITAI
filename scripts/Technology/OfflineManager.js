/**
 * @file OfflineManager.js
 * @description Manages offline functionality and service worker for the modern VITAI implementation.
 * Handles caching strategies, offline detection, and background sync.
 * @module Technology/OfflineManager
 */

class OfflineManager {
    constructor() {
        if (OfflineManager.instance) {
            return OfflineManager.instance;
        }
        OfflineManager.instance = this;

        this.isOnline = navigator.onLine;
        this.serviceWorker = null;
        this.cacheName = 'vitai-v1.0.0';
        this.syncQueue = [];
    }

    /**
     * Initialize offline management
     * @returns {Promise<void>}
     */
    async initialize() {
        // Register service worker if supported
        if ('serviceWorker' in navigator) {
            try {
                this.serviceWorker = await navigator.serviceWorker.register('./sw.js');
                console.log('Service Worker registered:', this.serviceWorker);

                // Listen for updates
                this.serviceWorker.addEventListener('updatefound', () => {
                    const newWorker = this.serviceWorker.installing;
                    if (newWorker) {
                        newWorker.addEventListener('statechange', () => {
                            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                                this.showUpdateNotification();
                            }
                        });
                    }
                });
            } catch (error) {
                console.warn('Service Worker registration failed:', error);
            }
        }

        // Monitor online/offline status
        this.setupNetworkMonitoring();

        // Initialize cache
        await this.initializeCache();

        // Setup background sync if supported
        this.setupBackgroundSync();
    }

    /**
     * Setup network monitoring
     */
    setupNetworkMonitoring() {
        window.addEventListener('online', () => {
            this.isOnline = true;
            this.handleOnline();
        });

        window.addEventListener('offline', () => {
            this.isOnline = false;
            this.handleOffline();
        });

        // Also monitor connection quality
        if ('connection' in navigator) {
            navigator.connection.addEventListener('change', () => {
                this.handleConnectionChange();
            });
        }
    }

    /**
     * Handle coming online
     */
    handleOnline() {
        console.log('Connection restored');
        document.dispatchEvent(new CustomEvent('vitai:networkStatusChanged', {
            detail: { online: true, type: 'online' }
        }));

        // Process any queued operations
        this.processSyncQueue();

        // Show online notification
        if (window.toastNotification) {
            window.toastNotification.show('Connection restored', 'success');
        }
    }

    /**
     * Handle going offline
     */
    handleOffline() {
        console.log('Connection lost');
        document.dispatchEvent(new CustomEvent('vitai:networkStatusChanged', {
            detail: { online: false, type: 'offline' }
        }));

        // Show offline notification
        if (window.toastNotification) {
            window.toastNotification.show('You are offline. Some features may be limited.', 'warning');
        }
    }

    /**
     * Handle connection quality changes
     */
    handleConnectionChange() {
        const connection = navigator.connection;
        const effectiveType = connection.effectiveType;
        const downlink = connection.downlink;

        document.dispatchEvent(new CustomEvent('vitai:connectionChanged', {
            detail: { effectiveType, downlink }
        }));

        console.log(`Connection: ${effectiveType}, ${downlink} Mbps`);
    }

    /**
     * Initialize cache for offline resources
     * @returns {Promise<void>}
     */
    async initializeCache() {
        if (!('caches' in window)) return;

        try {
            const cache = await caches.open(this.cacheName);

            // Cache essential resources
            const resourcesToCache = [
                './',
                './index.html',
                './styles/main.css',
                './scripts/main.js',
                './scripts/Technology/Logger.js',
                './scripts/Technology/AppLifecycle.js'
            ];

            // Only cache if not already cached
            const cachedRequests = await cache.keys();
            const cachedUrls = cachedRequests.map(req => req.url);

            const uncachedResources = resourcesToCache.filter(url =>
                !cachedUrls.some(cachedUrl => cachedUrl.includes(url))
            );

            if (uncachedResources.length > 0) {
                await cache.addAll(uncachedResources);
                console.log('Cached resources:', uncachedResources);
            }
        } catch (error) {
            console.warn('Cache initialization failed:', error);
        }
    }

    /**
     * Cache an article for offline reading
     * @param {Object} article - Article object to cache
     * @returns {Promise<void>}
     */
    async cacheArticle(article) {
        if (!('caches' in window) || !this.isOnline) return;

        try {
            const cache = await caches.open(this.cacheName);
            const articleData = {
                ...article,
                cachedAt: Date.now(),
                version: '1.0.0'
            };

            const response = new Response(JSON.stringify(articleData), {
                headers: { 'Content-Type': 'application/json' }
            });

            await cache.put(`./api/articles/${article.id}`, response);
            console.log('Article cached:', article.id);
        } catch (error) {
            console.warn('Article caching failed:', error);
        }
    }

    /**
     * Get cached article
     * @param {string} articleId - Article ID
     * @returns {Promise<Object|null>} Cached article or null
     */
    async getCachedArticle(articleId) {
        if (!('caches' in window)) return null;

        try {
            const cache = await caches.open(this.cacheName);
            const response = await cache.match(`./api/articles/${articleId}`);

            if (response) {
                const article = await response.json();
                return article;
            }
        } catch (error) {
            console.warn('Cache retrieval failed:', error);
        }

        return null;
    }

    /**
     * Setup background sync
     */
    setupBackgroundSync() {
        if ('serviceWorker' in navigator && 'sync' in window.ServiceWorkerRegistration.prototype) {
            // Register background sync for failed operations
            navigator.serviceWorker.ready.then(registration => {
                registration.sync.register('background-sync');
            });
        }
    }

    /**
     * Queue an operation for background sync
     * @param {Object} operation - Operation to queue
     */
    queueForSync(operation) {
        this.syncQueue.push({
            ...operation,
            timestamp: Date.now(),
            id: Date.now() + Math.random()
        });

        // Store in IndexedDB for persistence
        this.persistSyncQueue();
    }

    /**
     * Process sync queue
     */
    async processSyncQueue() {
        if (!this.isOnline || this.syncQueue.length === 0) return;

        const operations = [...this.syncQueue];

        for (const operation of operations) {
            try {
                await this.executeOperation(operation);
                this.syncQueue = this.syncQueue.filter(op => op.id !== operation.id);
            } catch (error) {
                console.warn('Sync operation failed:', operation, error);
                // Keep in queue for retry
            }
        }

        this.persistSyncQueue();
    }

    /**
     * Execute a queued operation
     * @param {Object} operation - Operation to execute
     */
    async executeOperation(operation) {
        // This would be implemented based on operation type
        // For example: search queries, article saves, etc.
        console.log('Executing sync operation:', operation);
    }

    /**
     * Persist sync queue to IndexedDB
     */
    async persistSyncQueue() {
        if (!('indexedDB' in window)) return;

        try {
            const db = await this.openIndexedDB();
            const transaction = db.transaction(['syncQueue'], 'readwrite');
            const store = transaction.objectStore('syncQueue');

            // Clear existing
            await store.clear();

            // Add current queue
            for (const operation of this.syncQueue) {
                await store.add(operation);
            }
        } catch (error) {
            console.warn('Sync queue persistence failed:', error);
        }
    }

    /**
     * Open IndexedDB for offline storage
     * @returns {Promise<IDBDatabase>}
     */
    openIndexedDB() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open('vitai-offline', 1);

            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve(request.result);

            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                if (!db.objectStoreNames.contains('syncQueue')) {
                    db.createObjectStore('syncQueue', { keyPath: 'id' });
                }
                if (!db.objectStoreNames.contains('articles')) {
                    db.createObjectStore('articles', { keyPath: 'id' });
                }
            };
        });
    }

    /**
     * Show update notification
     */
    showUpdateNotification() {
        if (window.toastNotification) {
            window.toastNotification.show(
                'Update available! Refresh to get the latest version.',
                'info',
                10000,
                {
                    action: {
                        text: 'Refresh',
                        callback: () => window.location.reload()
                    }
                }
            );
        }
    }

    /**
     * Check if app is running offline
     * @returns {boolean}
     */
    isOffline() {
        return !this.isOnline;
    }

    /**
     * Get connection info
     * @returns {Object}
     */
    getConnectionInfo() {
        const info = {
            online: this.isOnline,
            effectiveType: 'unknown',
            downlink: 0
        };

        if ('connection' in navigator) {
            info.effectiveType = navigator.connection.effectiveType;
            info.downlink = navigator.connection.downlink;
        }

        return info;
    }
}

// Singleton export
const offlineManager = new OfflineManager();
export default offlineManager;