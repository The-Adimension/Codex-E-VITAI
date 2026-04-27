/**
 * FreshnessIndicator.js
 * Component for displaying relative timestamps and data freshness.
 * 
 * DEITY Framework: You > Human > Components
 * 
 * Provides human-readable time displays:
 * - "Just now" for very recent
 * - "2 minutes ago" for recent
 * - "1 hour ago" for older
 * - "Yesterday at 3:45 PM" for previous day
 * - Full date for older content
 */

export class FreshnessIndicator {
    constructor() {
        if (FreshnessIndicator.instance) {
            return FreshnessIndicator.instance;
        }
        FreshnessIndicator.instance = this;

        // Time thresholds in milliseconds
        this.SECOND = 1000;
        this.MINUTE = 60 * this.SECOND;
        this.HOUR = 60 * this.MINUTE;
        this.DAY = 24 * this.HOUR;
        this.WEEK = 7 * this.DAY;
        this.MONTH = 30 * this.DAY;
        this.YEAR = 365 * this.DAY;
    }

    /**
     * Format a timestamp into a relative time string
     * @param {number|Date} timestamp - The timestamp to format
     * @returns {string} Human-readable relative time
     */
    getRelativeTime(timestamp) {
        const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
        const now = new Date();
        const diff = now - date;

        // Future timestamps
        if (diff < 0) {
            return 'in the future';
        }

        // Less than 10 seconds
        if (diff < 10 * this.SECOND) {
            return 'Just now';
        }

        // Less than a minute
        if (diff < this.MINUTE) {
            const seconds = Math.floor(diff / this.SECOND);
            return `${seconds} second${seconds !== 1 ? 's' : ''} ago`;
        }

        // Less than an hour
        if (diff < this.HOUR) {
            const minutes = Math.floor(diff / this.MINUTE);
            return `${minutes} minute${minutes !== 1 ? 's' : ''} ago`;
        }

        // Less than a day
        if (diff < this.DAY) {
            const hours = Math.floor(diff / this.HOUR);
            return `${hours} hour${hours !== 1 ? 's' : ''} ago`;
        }

        // Less than a week
        if (diff < this.WEEK) {
            const days = Math.floor(diff / this.DAY);
            if (days === 1) {
                return `Yesterday at ${this._formatTime(date)}`;
            }
            return `${days} days ago`;
        }

        // Less than a month
        if (diff < this.MONTH) {
            const weeks = Math.floor(diff / this.WEEK);
            return `${weeks} week${weeks !== 1 ? 's' : ''} ago`;
        }

        // Less than a year
        if (diff < this.YEAR) {
            const months = Math.floor(diff / this.MONTH);
            return `${months} month${months !== 1 ? 's' : ''} ago`;
        }

        // Over a year
        const years = Math.floor(diff / this.YEAR);
        return `${years} year${years !== 1 ? 's' : ''} ago`;
    }

    /**
     * Format time portion of date
     * @private
     */
    _formatTime(date) {
        return date.toLocaleTimeString(undefined, {
            hour: 'numeric',
            minute: '2-digit',
            hour12: true
        });
    }

    /**
     * Get full formatted date
     * @param {number|Date} timestamp 
     * @returns {string}
     */
    getFullDate(timestamp) {
        const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
        return date.toLocaleDateString(undefined, {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
        });
    }

    /**
     * Render freshness indicator HTML
     * @param {number|Date} timestamp - The timestamp to display
     * @param {Object} options - Rendering options
     * @param {boolean} [options.showIcon=true] - Show clock icon
     * @param {boolean} [options.showTooltip=true] - Show full date on hover
     * @param {string} [options.size='normal'] - Size: 'small', 'normal', 'large'
     * @returns {string} HTML string
     */
    render(timestamp, options = {}) {
        if (!timestamp) return '';

        const {
            showIcon = true,
            showTooltip = true,
            size = 'normal'
        } = options;

        const relativeTime = this.getRelativeTime(timestamp);
        const fullDate = this.getFullDate(timestamp);
        const freshness = this._getFreshnessLevel(timestamp);

        const sizeClass = size === 'small' ? 'small' : (size === 'large' ? '' : 'small');
        const iconClass = showIcon ? `<i class="fas fa-clock me-1 text-${freshness.color}"></i>` : '';
        const tooltipAttr = showTooltip ? `title="${fullDate}" data-bs-toggle="tooltip"` : '';

        return `
            <span class="freshness-indicator d-inline-flex align-items-center ${sizeClass} text-muted" 
                  data-timestamp="${new Date(timestamp).getTime()}"
                  ${tooltipAttr}>
                ${iconClass}
                <span class="freshness-text">${relativeTime}</span>
            </span>
        `;
    }

    /**
     * Render a freshness badge with stale warning
     * @param {number|Date} timestamp 
     * @param {number} staleThreshold - Age in ms to consider stale
     * @returns {string} HTML string
     */
    renderWithStaleWarning(timestamp, staleThreshold = this.DAY) {
        if (!timestamp) return '';

        const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
        const age = Date.now() - date.getTime();
        const isStale = age > staleThreshold;

        if (isStale) {
            return `
                <span class="freshness-indicator freshness-stale d-inline-flex align-items-center small">
                    <span class="badge bg-warning-subtle text-warning border border-warning-subtle">
                        <i class="fas fa-exclamation-triangle me-1"></i>
                        ${this.getRelativeTime(timestamp)}
                    </span>
                    <small class="text-muted ms-1">(may be outdated)</small>
                </span>
            `;
        }

        return this.render(timestamp);
    }

    /**
     * Get freshness level based on age
     * @private
     * @param {number|Date} timestamp 
     * @returns {Object} Freshness level info
     */
    _getFreshnessLevel(timestamp) {
        const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
        const age = Date.now() - date.getTime();

        if (age < 5 * this.MINUTE) {
            return { level: 'fresh', color: 'success', label: 'Fresh' };
        }
        if (age < this.HOUR) {
            return { level: 'recent', color: 'info', label: 'Recent' };
        }
        if (age < this.DAY) {
            return { level: 'today', color: 'secondary', label: 'Today' };
        }
        if (age < this.WEEK) {
            return { level: 'thisWeek', color: 'secondary', label: 'This Week' };
        }
        return { level: 'older', color: 'warning', label: 'Older' };
    }

    /**
     * Create a live-updating freshness element
     * @param {number|Date} timestamp 
     * @param {HTMLElement} container - Container element to update
     * @param {number} [interval=60000] - Update interval in ms
     * @returns {Function} Cleanup function to stop updates
     */
    createLiveIndicator(timestamp, container, interval = 60000) {
        const update = () => {
            if (container.isConnected) {
                const textEl = container.querySelector('.freshness-text');
                if (textEl) {
                    textEl.textContent = this.getRelativeTime(timestamp);
                }
            }
        };

        // Initial render
        container.innerHTML = this.render(timestamp);

        // Set up interval
        const intervalId = setInterval(update, interval);

        // Return cleanup function
        return () => clearInterval(intervalId);
    }

    /**
     * Update all freshness indicators in a container
     * @param {HTMLElement} container - Container to search for indicators
     */
    updateAll(container = document) {
        const indicators = container.querySelectorAll('.freshness-indicator[data-timestamp]');
        indicators.forEach(indicator => {
            const timestamp = parseInt(indicator.dataset.timestamp, 10);
            if (!isNaN(timestamp)) {
                const textEl = indicator.querySelector('.freshness-text');
                if (textEl) {
                    textEl.textContent = this.getRelativeTime(timestamp);
                }
            }
        });
    }
}

// Singleton instance
export const freshnessIndicator = new FreshnessIndicator();
export default freshnessIndicator;
