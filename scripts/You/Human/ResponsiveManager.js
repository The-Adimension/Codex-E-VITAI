/**
 * ResponsiveManager.js
 * Handles responsive layout adaptations and window resize events.
 * Enhanced for comprehensive device support and orientation changes.
 */

import logger from '../../Technology/Logger.js';

export class ResponsiveManager {
    constructor() {
        if (ResponsiveManager.instance) {
            return ResponsiveManager.instance;
        }
        ResponsiveManager.instance = this;
        
        this.breakpoints = {
            xs: 375,      // Extra small devices (iPhone SE)
            sm: 576,      // Small devices
            md: 768,      // Medium devices (tablets portrait)
            lg: 992,      // Large devices (tablets landscape, small laptops)
            xl: 1200,     // Extra large devices (desktops)
            xxl: 1400     // Extra extra large devices
        };
        
        this.currentBreakpoint = null;
        this.orientation = null;
        this.isTouch = false;
    }

    initialize() {
        // Detect touch capability
        this.isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
        
        // Listen for resize events (debounced)
        let resizeTimeout;
        window.addEventListener('resize', () => {
            clearTimeout(resizeTimeout);
            resizeTimeout = setTimeout(() => this._handleResize(), 100);
        });
        
        // Listen for orientation changes
        if (window.screen?.orientation) {
            window.screen.orientation.addEventListener('change', () => this._handleOrientationChange());
        } else {
            window.addEventListener('orientationchange', () => {
                setTimeout(() => this._handleOrientationChange(), 100);
            });
        }
        
        // Initial checks
        this._handleResize();
        this._handleOrientationChange();
        this._setTouchClass();
        
        logger.info('ResponsiveManager initialized with enhanced device support');
    }
    
    _setTouchClass() {
        const body = document.body;
        if (this.isTouch) {
            body.classList.add('is-touch');
            body.classList.remove('is-pointer');
        } else {
            body.classList.add('is-pointer');
            body.classList.remove('is-touch');
        }
    }

    _handleResize() {
        const width = window.innerWidth;
        const body = document.body;
        const newBreakpoint = this._getBreakpoint(width);
        
        // Only update if breakpoint changed
        if (newBreakpoint !== this.currentBreakpoint) {
            this.currentBreakpoint = newBreakpoint;
            this._updateBreakpointClasses(body, newBreakpoint);
            this._dispatchBreakpointEvent(newBreakpoint);
        }
        
        // Compatibility support: Update mobile/desktop classes
        if (width < this.breakpoints.md) {
            body.classList.add('is-mobile');
            body.classList.remove('is-tablet', 'is-desktop');
        } else if (width < this.breakpoints.lg) {
            body.classList.add('is-tablet');
            body.classList.remove('is-mobile', 'is-desktop');
        } else {
            body.classList.add('is-desktop');
            body.classList.remove('is-mobile', 'is-tablet');
        }
        
        // Update CSS custom property for viewport width
        document.documentElement.style.setProperty('--vw', `${width}px`);
        document.documentElement.style.setProperty('--vh', `${window.innerHeight}px`);
    }
    
    _handleOrientationChange() {
        const body = document.body;
        const isLandscape = window.innerWidth > window.innerHeight;
        
        if (isLandscape) {
            this.orientation = 'landscape';
            body.classList.add('is-landscape');
            body.classList.remove('is-portrait');
        } else {
            this.orientation = 'portrait';
            body.classList.add('is-portrait');
            body.classList.remove('is-landscape');
        }
        
        // Dispatch orientation event
        window.dispatchEvent(new CustomEvent('orientationChanged', {
            detail: { orientation: this.orientation }
        }));
    }
    
    _getBreakpoint(width) {
        if (width < this.breakpoints.xs) return 'xxs';
        if (width < this.breakpoints.sm) return 'xs';
        if (width < this.breakpoints.md) return 'sm';
        if (width < this.breakpoints.lg) return 'md';
        if (width < this.breakpoints.xl) return 'lg';
        if (width < this.breakpoints.xxl) return 'xl';
        return 'xxl';
    }
    
    _updateBreakpointClasses(body, breakpoint) {
        // Remove all breakpoint classes
        body.classList.remove('bp-xxs', 'bp-xs', 'bp-sm', 'bp-md', 'bp-lg', 'bp-xl', 'bp-xxl');
        // Add current breakpoint class
        body.classList.add(`bp-${breakpoint}`);
    }
    
    _dispatchBreakpointEvent(breakpoint) {
        window.dispatchEvent(new CustomEvent('breakpointChanged', {
            detail: { 
                breakpoint,
                isMobile: ['xxs', 'xs', 'sm'].includes(breakpoint),
                isTablet: breakpoint === 'md',
                isDesktop: ['lg', 'xl', 'xxl'].includes(breakpoint)
            }
        }));
    }
    
    /**
     * Check if current viewport is mobile
     * @returns {boolean}
     */
    isMobile() {
        return ['xxs', 'xs', 'sm'].includes(this.currentBreakpoint);
    }
    
    /**
     * Check if current viewport is tablet
     * @returns {boolean}
     */
    isTablet() {
        return this.currentBreakpoint === 'md';
    }
    
    /**
     * Check if current viewport is desktop
     * @returns {boolean}
     */
    isDesktop() {
        return ['lg', 'xl', 'xxl'].includes(this.currentBreakpoint);
    }
    
    /**
     * Get current breakpoint name
     * @returns {string}
     */
    getBreakpoint() {
        return this.currentBreakpoint;
    }
    
    /**
     * Get current orientation
     * @returns {string} 'portrait' or 'landscape'
     */
    getOrientation() {
        return this.orientation;
    }
}

export const responsiveManager = new ResponsiveManager();
window.responsiveManager = responsiveManager;