/**
 * ToastNotification.js
 * Displays toast notifications to the user.
 * @module You/Human/ToastNotification
 */

import logger from '../../Technology/Logger.js';

export class ToastNotification {
    constructor() {
        if (ToastNotification.instance) {
            return ToastNotification.instance;
        }
        ToastNotification.instance = this;
        
        this.container = null;
    }

    initialize() {
        this.container = document.getElementById('toast-container');
        if (!this.container) {
            // Create if missing
            this.container = document.createElement('div');
            this.container.id = 'toast-container';
            document.body.appendChild(this.container);
        }
        logger.info('ToastNotification initialized');
    }

    /**
     * Show a toast message.
     * @param {string} message 
     * @param {string} type - 'success', 'error', 'info', 'warning'
     * @param {number} duration - ms
     */
    show(message, type = 'info', duration = 3000) {
        if (!this.container) {
            this.initialize();
        }

        const id = 'toast-' + Date.now();
        const icon = this._getIcon(type);

        // Create toast element (works with both Bootstrap and ATRIOM OS)
        const toastEl = document.createElement('div');
        toastEl.id = id;
        toastEl.className = `toast toast-${type}`;
        toastEl.setAttribute('role', 'alert');
        toastEl.innerHTML = `
            <i class="${icon}"></i>
            <span>${message}</span>
        `;

        this.container.appendChild(toastEl);

        // Initialize Bootstrap Toast if available, otherwise use CSS animation
        if (window.bootstrap && window.bootstrap.Toast) {
            // Bootstrap mode
            toastEl.classList.add('align-items-center', 'text-white', this._getBgClass(type), 'border-0');
            toastEl.innerHTML = `
                <div class="d-flex">
                    <div class="toast-body">
                        <i class="${icon} me-2"></i> ${message}
                    </div>
                    <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
                </div>
            `;
            const toast = new window.bootstrap.Toast(toastEl, { delay: duration });
            toast.show();
            toastEl.addEventListener('hidden.bs.toast', () => {
                toastEl.remove();
            });
        } else {
            // ATRIOM OS / standalone mode - use CSS animations
            toastEl.style.animation = 'fadeIn 0.3s ease-out';
            
            setTimeout(() => {
                toastEl.style.opacity = '0';
                toastEl.style.transform = 'translateX(100%)';
                toastEl.style.transition = 'all 0.3s ease-out';
                setTimeout(() => toastEl.remove(), 300);
            }, duration);
        }
    }

    _getBgClass(type) {
        switch (type) {
            case 'success': return 'bg-success';
            case 'error': return 'bg-danger';
            case 'warning': return 'bg-warning text-dark';
            default: return 'bg-primary';
        }
    }

    _getIcon(type) {
        switch (type) {
            case 'success': return 'fas fa-check-circle';
            case 'error': return 'fas fa-exclamation-circle';
            case 'warning': return 'fas fa-exclamation-triangle';
            default: return 'fas fa-info-circle';
        }
    }
}

export const toastNotification = new ToastNotification();
window.toastNotification = toastNotification;

// Global helper function for convenience
window.showToast = function(message, type = 'info', duration = 3000) {
    toastNotification.show(message, type, duration);
};
