/**
 * @file Security.js
 * @description Validates the security context of the current session.
 * Ensures the application is running in a secure environment (HTTPS/Localhost).
 * @module Ethics/Security
 */

import logger from '../Technology/Logger.js';

class SessionIntegrity {
    constructor() {
        if (SessionIntegrity.instance) {
            return SessionIntegrity.instance;
        }
        SessionIntegrity.instance = this;

        this.sessionId = null;
        this.isSecure = false;
        this.startTime = Date.now();
    }

    /**
     * Initialize session security checks.
     */
    initialize() {
        this.sessionId = crypto.randomUUID();
        this.isSecure = window.isSecureContext;
        
        if (!this.isSecure) {
            logger.warn('SessionIntegrity: Application is running in an INSECURE context. Some features (Crypto, Workers) may fail.');
        } else {
            logger.info(`SessionIntegrity: Secure session established. ID: ${this.sessionId}`);
        }
    }

    /**
     * Get the current session ID.
     * @returns {string}
     */
    getSessionId() {
        return this.sessionId;
    }

    /**
     * Check if the environment is secure.
     * @returns {boolean}
     */
    checkSecurity() {
        return window.isSecureContext;
    }

    /**
     * Get session duration in milliseconds
     * @returns {number}
     */
    getSessionDuration() {
        return Date.now() - this.startTime;
    }

    /**
     * Get session info summary
     * @returns {Object}
     */
    getSessionInfo() {
        return {
            sessionId: this.sessionId,
            isSecure: this.isSecure,
            startTime: this.startTime,
            duration: this.getSessionDuration(),
            userAgent: navigator.userAgent,
            origin: window.location.origin
        };
    }
}

// Export as Singleton
const sessionIntegrity = new SessionIntegrity();
window.sessionIntegrity = sessionIntegrity;
export default sessionIntegrity;
