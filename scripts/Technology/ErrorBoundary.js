/**
 * @file ErrorBoundary.js
 * @description Global error boundary for the modern VITAI implementation.
 * Catches and handles JavaScript errors gracefully with user-friendly fallbacks.
 * @module Technology/ErrorBoundary
 */

class ErrorBoundary {
    constructor() {
        if (ErrorBoundary.instance) {
            return ErrorBoundary.instance;
        }
        ErrorBoundary.instance = this;

        this.errorQueue = [];
        this.maxErrors = 10;
        this.setupGlobalHandlers();
    }

    /**
     * Setup global error handlers
     */
    setupGlobalHandlers() {
        // Unhandled promise rejections
        window.addEventListener('unhandledrejection', (event) => {
            this.handleError({
                type: 'unhandledrejection',
                message: event.reason?.message || 'Unhandled promise rejection',
                stack: event.reason?.stack,
                timestamp: Date.now()
            });
            event.preventDefault();
        });

        // Global error handler
        window.addEventListener('error', (event) => {
            this.handleError({
                type: 'javascript',
                message: event.message,
                filename: event.filename,
                lineno: event.lineno,
                colno: event.colno,
                stack: event.error?.stack,
                timestamp: Date.now()
            });
        });

        // Service worker errors
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.addEventListener('message', (event) => {
                if (event.data && event.data.type === 'error') {
                    this.handleError({
                        type: 'serviceworker',
                        message: event.data.message,
                        stack: event.data.stack,
                        timestamp: Date.now()
                    });
                }
            });
        }
    }

    /**
     * Handle an error
     * @param {Object} error - Error object
     */
    handleError(error) {
        // Add to queue
        this.errorQueue.push(error);
        if (this.errorQueue.length > this.maxErrors) {
            this.errorQueue.shift();
        }

        // Log error
        console.error('ErrorBoundary caught error:', error);

        // Report error if allowed
        this.reportError(error);

        // Handle error based on type
        this.handleErrorByType(error);

        // Dispatch event
        document.dispatchEvent(new CustomEvent('vitai:errorOccurred', {
            detail: { error }
        }));
    }

    /**
     * Handle error based on its type
     * @param {Object} error - Error object
     */
    handleErrorByType(error) {
        switch (error.type) {
            case 'javascript':
                this.handleJavaScriptError(error);
                break;
            case 'unhandledrejection':
                this.handlePromiseRejection(error);
                break;
            case 'serviceworker':
                this.handleServiceWorkerError(error);
                break;
            case 'network':
                this.handleNetworkError(error);
                break;
            case 'ai':
                this.handleAIError(error);
                break;
            default:
                this.handleGenericError(error);
        }
    }

    /**
     * Handle JavaScript errors
     * @param {Object} error - Error object
     */
    handleJavaScriptError(error) {
        // Check if it's a critical error that breaks the app
        const criticalFiles = ['main.js', 'AppLifecycle.js', 'DependencyInjector.js'];
        const isCritical = criticalFiles.some(file => error.filename?.includes(file));

        if (isCritical) {
            this.showCriticalError(error);
        } else {
            // Show user-friendly notification
            if (window.toastNotification) {
                window.toastNotification.show(
                    'Something went wrong. Please try again.',
                    'error',
                    5000
                );
            }
        }
    }

    /**
     * Handle promise rejections
     * @param {Object} error - Error object
     */
    handlePromiseRejection(error) {
        // Most promise rejections are handled by individual components
        // Only show notification for unhandled ones
        if (window.toastNotification) {
            window.toastNotification.show(
                'An operation failed. Please check your connection and try again.',
                'warning',
                3000
            );
        }
    }

    /**
     * Handle service worker errors
     * @param {Object} error - Error object
     */
    handleServiceWorkerError(error) {
        console.warn('Service Worker error:', error);
        // Service worker errors are usually non-critical
    }

    /**
     * Handle network errors
     * @param {Object} error - Error object
     */
    handleNetworkError(error) {
        if (window.toastNotification) {
            window.toastNotification.show(
                'Network error. Please check your connection.',
                'warning',
                5000
            );
        }
    }

    /**
     * Handle AI-specific errors
     * @param {Object} error - Error object
     */
    handleAIError(error) {
        if (window.toastNotification) {
            window.toastNotification.show(
                'AI processing error. You can continue using basic features.',
                'warning',
                5000
            );
        }

        // Dispatch AI error event
        document.dispatchEvent(new CustomEvent('vitai:aiError', {
            detail: { error }
        }));
    }

    /**
     * Handle generic errors
     * @param {Object} error - Error object
     */
    handleGenericError(error) {
        // Log but don't show notification for generic errors
        console.warn('Generic error handled:', error);
    }

    /**
     * Show critical error UI
     * @param {Object} error - Error object
     */
    showCriticalError(error) {
        const errorUI = document.createElement('div');
        errorUI.className = 'critical-error-overlay';
        errorUI.innerHTML = `
            <div class="critical-error-dialog">
                <div class="error-icon">
                    <i class="fas fa-exclamation-triangle"></i>
                </div>
                <h2>Something went wrong</h2>
                <p>VITAI encountered a critical error and needs to restart.</p>
                <div class="error-details">
                    <strong>Error:</strong> ${error.message}<br>
                    <strong>File:</strong> ${error.filename || 'Unknown'}<br>
                    <strong>Line:</strong> ${error.lineno || 'Unknown'}
                </div>
                <div class="error-actions">
                    <button onclick="location.reload()" class="btn btn-primary">
                        <i class="fas fa-redo"></i> Restart App
                    </button>
                    <button onclick="this.parentElement.parentElement.parentElement.remove()" class="btn btn-secondary">
                        <i class="fas fa-times"></i> Dismiss
                    </button>
                </div>
            </div>
        `;

        document.body.appendChild(errorUI);
    }

    /**
     * Report error for analytics/debugging
     * @param {Object} error - Error object
     */
    async reportError(error) {
        // Only report if user has consented to error reporting
        if (window.privacyConsentManager && !window.privacyConsentManager.isGranted('errorReporting')) {
            return;
        }

        try {
            // Sanitize error data
            const sanitizedError = {
                type: error.type,
                message: error.message,
                timestamp: error.timestamp,
                userAgent: navigator.userAgent,
                url: window.location.href,
                // Don't include stack traces or file paths for privacy
            };

            // In a real implementation, this would send to an error reporting service
            console.log('Error reported:', sanitizedError);

            // Store locally for debugging
            const errors = JSON.parse(localStorage.getItem('vitai-errors') || '[]');
            errors.push(sanitizedError);
            if (errors.length > 50) errors.shift(); // Keep only last 50
            localStorage.setItem('vitai-errors', JSON.stringify(errors));

        } catch (reportError) {
            console.warn('Error reporting failed:', reportError);
        }
    }

    /**
     * Wrap a function with error boundary
     * @param {Function} fn - Function to wrap
     * @param {Object} context - Context for error handling
     * @returns {Function} Wrapped function
     */
    wrapFunction(fn, context = {}) {
        return async (...args) => {
            try {
                return await fn.apply(context, args);
            } catch (error) {
                this.handleError({
                    type: 'wrapped_function',
                    message: error.message,
                    stack: error.stack,
                    context,
                    timestamp: Date.now()
                });
                throw error; // Re-throw for caller to handle
            }
        };
    }

    /**
     * Wrap a component with error boundary
     * @param {HTMLElement} element - Element to wrap
     * @param {Function} renderFn - Render function
     * @returns {HTMLElement} Wrapped element
     */
    wrapComponent(element, renderFn) {
        const originalRender = renderFn;
        element.render = this.wrapFunction(originalRender, element);
        return element;
    }

    /**
     * Get error history
     * @returns {Array} Error queue
     */
    getErrorHistory() {
        return [...this.errorQueue];
    }

    /**
     * Clear error history
     */
    clearErrorHistory() {
        this.errorQueue = [];
    }

    /**
     * Check if there are recent critical errors
     * @returns {boolean}
     */
    hasCriticalErrors() {
        const recentErrors = this.errorQueue.filter(error =>
            error.timestamp > Date.now() - 60000 // Last minute
        );
        return recentErrors.some(error => this.isCriticalError(error));
    }

    /**
     * Check if error is critical
     * @param {Object} error - Error object
     * @returns {boolean}
     */
    isCriticalError(error) {
        const criticalTypes = ['javascript'];
        const criticalMessages = ['Cannot read property', 'undefined is not a function'];

        return criticalTypes.includes(error.type) ||
               criticalMessages.some(msg => error.message.includes(msg));
    }
}

// Singleton export
const errorBoundary = new ErrorBoundary();
export default errorBoundary;