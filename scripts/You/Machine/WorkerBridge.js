/**
 * @file WorkerBridge.js
 * @description Low-level bridge for communicating with the AI Web Worker.
 * Handles message passing, error handling, and worker lifecycle.
 * @module You/Machine/WorkerBridge
 */

import logger from '../../Technology/Logger.js';

class WorkerBridge {
    constructor() {
        this.worker = null;
        this.workerUrl = new URL('./worker.js', import.meta.url);
        this.pendingRequests = new Map();
        this.messageIdCounter = 0;
        this.listeners = new Map(); // Event listeners for non-request messages (like progress)
    }

    /**
     * Initialize the worker.
     * @returns {Promise<void>}
     */
    async initialize() {
        if (this.worker) return;

        logger.info('Initializing AI WorkerBridge...');
        try {
            this.worker = new Worker(this.workerUrl, { type: 'module' });
            this.worker.onmessage = this._handleMessage.bind(this);
            this.worker.onerror = this._handleError.bind(this);
            logger.info('AI Worker created successfully.');
        } catch (error) {
            logger.error('Failed to create AI Worker:', error);
            throw error;
        }
    }

    /**
     * Terminate the worker.
     */
    terminate() {
        if (this.worker) {
            this.worker.terminate();
            this.worker = null;
            this.pendingRequests.clear();
            logger.info('AI Worker terminated.');
        }
    }

    /**
     * Send a message to the worker and wait for a response.
     * @param {string} type - The message type (e.g., 'INIT', 'LOAD_MODEL').
     * @param {Object} payload - The data to send.
     * @param {number} [timeout=30000] - Timeout in milliseconds.
     * @returns {Promise<Object>} The response payload.
     */
    async sendRequest(type, payload = {}, timeout = 0) {
        if (!this.worker) throw new Error('Worker not initialized');

        const id = this.messageIdCounter++;
        return new Promise((resolve, reject) => {
            const timeoutId = timeout > 0 ? setTimeout(() => {
                if (this.pendingRequests.has(id)) {
                    this.pendingRequests.delete(id);
                    reject(new Error(`Request ${type} timed out after ${timeout}ms`));
                }
            }, timeout) : null;

            this.pendingRequests.set(id, { resolve, reject, timeoutId, type });
            this.worker.postMessage({ id, type, payload });
        });
    }

    /**
     * Add a listener for specific message types (e.g., 'PROGRESS').
     * @param {string} type - The message type to listen for.
     * @param {Function} callback - The callback function.
     */
    on(type, callback) {
        if (!this.listeners.has(type)) {
            this.listeners.set(type, new Set());
        }
        this.listeners.get(type).add(callback);
    }

    /**
     * Remove a listener.
     * @param {string} type - The message type.
     * @param {Function} callback - The callback function.
     */
    off(type, callback) {
        if (this.listeners.has(type)) {
            this.listeners.get(type).delete(callback);
        }
    }

    /**
     * Internal message handler.
     * @param {MessageEvent} event 
     */
    _handleMessage(event) {
        const { id, type, payload, error } = event.data;

        // PROGRESS messages should always go to listeners, not resolve requests
        // (Worker sends progress during load with same id, but we don't want to resolve yet)
        if (type === 'PROGRESS') {
            if (this.listeners.has('PROGRESS')) {
                this.listeners.get('PROGRESS').forEach(cb => cb(payload));
            }
            return;
        }

        // Handle request responses (READY, COMPLETE, ERROR, etc.)
        if (this.pendingRequests.has(id)) {
            const { resolve, reject, timeoutId } = this.pendingRequests.get(id);
            if (timeoutId) clearTimeout(timeoutId);
            this.pendingRequests.delete(id);

            if (type === 'ERROR' || error) {
                reject(new Error(error || payload?.error || 'Unknown worker error'));
            } else {
                resolve(payload);
            }
            return;
        }

        // Handle general events for other types
        if (this.listeners.has(type)) {
            this.listeners.get(type).forEach(cb => cb(payload));
        }
    }

    /**
     * Internal error handler.
     * @param {ErrorEvent} error 
     */
    _handleError(error) {
        logger.error('AI Worker Error:', error);
        // Propagate to all pending requests? Or just log?
        // For now, just log.
    }
}

// Export as Singleton
const workerBridge = new WorkerBridge();
export default workerBridge;
