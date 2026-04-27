/**
 * @file NetworkMonitor.js
 * @description Monitors network connectivity and conditions.
 * Provides real-time updates on online status and connection quality.
 * @module Technology/NetworkMonitor
 */

import logger from './Logger.js';

class NetworkMonitor {
    constructor() {
        this.status = {
            online: navigator.onLine,
            effectiveType: 'unknown',
            downlink: 0,
            rtt: 0,
            saveData: false
        };
        this.listeners = new Set();
        this._bindEvents();
    }

    /**
     * Initialize network monitoring.
     */
    initialize() {
        this._updateStatus();
        logger.info(`NetworkMonitor: Initialized. Online: ${this.status.online}`);
    }

    /**
     * Subscribe to network status changes.
     * @param {Function} callback 
     */
    subscribe(callback) {
        this.listeners.add(callback);
        callback(this.status);
    }

    unsubscribe(callback) {
        this.listeners.delete(callback);
    }

    _bindEvents() {
        window.addEventListener('online', () => {
            this.status.online = true;
            this._notify();
            logger.info('NetworkMonitor: Network is ONLINE');
        });

        window.addEventListener('offline', () => {
            this.status.online = false;
            this._notify();
            logger.warn('NetworkMonitor: Network is OFFLINE');
        });

        if (navigator.connection) {
            navigator.connection.addEventListener('change', () => {
                this._updateStatus();
                this._notify();
            });
        }
    }

    _updateStatus() {
        const conn = navigator.connection || {};
        this.status.effectiveType = conn.effectiveType || 'unknown';
        this.status.downlink = conn.downlink || 0;
        this.status.rtt = conn.rtt || 0;
        this.status.saveData = conn.saveData || false;
        this.status.online = navigator.onLine;
    }

    _notify() {
        this.listeners.forEach(cb => cb(this.status));
    }
}

// Export as Singleton
const networkMonitor = new NetworkMonitor();
window.networkMonitor = networkMonitor;
export default networkMonitor;
