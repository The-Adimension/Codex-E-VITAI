/**
 * @file Logger.js
 * @description Centralized logging utility for VITAI.
 * Handles debug mode toggling and consistent log formatting.
 * @module Technology/Logger
 */

class Logger {
    constructor() {
        // Initialize debug mode from URL or LocalStorage
        this.debugMode = this._checkDebugMode();
        this.prefix = '[VITAI]';
    }

    /**
     * Checks if debug mode is enabled via URL parameter or LocalStorage.
     * @private
     * @returns {boolean}
     */
    _checkDebugMode() {
        if (typeof window === 'undefined') return false;
        const urlParams = new URLSearchParams(window.location.search);
        return urlParams.has('debug') || localStorage.getItem('vitai_debug') === 'true';
    }

    /**
     * Logs a message to the console if debug mode is enabled.
     * @param {...any} args - Arguments to log.
     */
    log(...args) {
        if (this.debugMode) {
            console.log(this.prefix, ...args);
        }
    }

    /**
     * Logs an info message to the console if debug mode is enabled.
     * @param {...any} args - Arguments to log.
     */
    info(...args) {
        if (this.debugMode) {
            console.info(this.prefix, ...args);
        }
    }

    /**
     * Logs a warning message to the console. Always visible.
     * @param {...any} args - Arguments to log.
     */
    warn(...args) {
        console.warn(this.prefix, ...args);
    }

    /**
     * Logs an error message to the console. Always visible.
     * @param {...any} args - Arguments to log.
     */
    error(...args) {
        console.error(this.prefix, ...args);
    }

    /**
     * Logs a debug message to the console if debug mode is enabled.
     * @param {...any} args - Arguments to log.
     */
    debug(...args) {
        if (this.debugMode) {
            console.debug(this.prefix, ...args);
        }
    }

    /**
     * Manually enable or disable debug mode.
     * @param {boolean} enabled 
     */
    setDebugMode(enabled) {
        this.debugMode = enabled;
        localStorage.setItem('vitai_debug', enabled);
        console.log(`${this.prefix} Debug mode ${enabled ? 'ENABLED' : 'DISABLED'}`);
    }
}

// Singleton Instance
const logger = new Logger();

// Global Exposure
if (typeof window !== 'undefined') {
    window.logger = logger;
    window.VITAI_DEBUG = logger.debugMode; // Maintains API compatibility
}

export default logger;
