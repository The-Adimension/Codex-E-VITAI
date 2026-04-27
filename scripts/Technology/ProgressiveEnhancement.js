/**
 * @file ProgressiveEnhancement.js
 * @description Manages progressive enhancement features for the modern VITAI implementation.
 * Detects browser capabilities and gracefully degrades or enhances features accordingly.
 * @module Technology/ProgressiveEnhancement
 */

class ProgressiveEnhancement {
    constructor() {
        if (ProgressiveEnhancement.instance) {
            return ProgressiveEnhancement.instance;
        }
        ProgressiveEnhancement.instance = this;

        this.capabilities = {};
        this.features = {};
    }

    /**
     * Initialize progressive enhancement detection
     * @returns {Promise<void>}
     */
    async initialize() {
        await this.detectCapabilities();
        this.applyEnhancements();
        this.setupFeatureDetection();
    }

    /**
     * Detect browser and device capabilities
     * @returns {Promise<void>}
     */
    async detectCapabilities() {
        // Core Web APIs
        this.capabilities = {
            // Storage
            localStorage: this.testLocalStorage(),
            indexedDB: 'indexedDB' in window,
            serviceWorker: 'serviceWorker' in navigator,

            // Network
            fetch: 'fetch' in window,
            webSocket: 'WebSocket' in window,

            // Performance
            performance: 'performance' in window,
            performanceObserver: 'PerformanceObserver' in window,

            // Hardware
            webGL: this.testWebGL(),
            webGPU: 'gpu' in navigator,
            sharedArrayBuffer: 'SharedArrayBuffer' in window,

            // Modern APIs
            intersectionObserver: 'IntersectionObserver' in window,
            resizeObserver: 'ResizeObserver' in window,
            mutationObserver: 'MutationObserver' in window,

            // Input
            touch: 'ontouchstart' in window,
            pointerEvents: 'PointerEvent' in window,

            // Media
            webRTC: 'RTCPeerConnection' in window,
            getUserMedia: 'getUserMedia' in navigator,

            // CSS
            cssGrid: this.testCSSGrid(),
            cssCustomProperties: this.testCSSCustomProperties(),
            cssContainerQueries: this.testCSSContainerQueries(),

            // JavaScript
            asyncAwait: this.testAsyncAwait(),
            promises: 'Promise' in window,
            proxy: 'Proxy' in window,
            modules: 'import' in window,

            // AI/ML
            webAssembly: 'WebAssembly' in window,
            webNN: 'ml' in navigator,
            transformers: false // Will be set by AI system
        };

        console.log('Capabilities detected:', this.capabilities);
    }

    /**
     * Test localStorage availability
     * @returns {boolean}
     */
    testLocalStorage() {
        try {
            const test = '__storage_test__';
            localStorage.setItem(test, test);
            localStorage.removeItem(test);
            return true;
        } catch (e) {
            return false;
        }
    }

    /**
     * Test WebGL support
     * @returns {boolean}
     */
    testWebGL() {
        try {
            const canvas = document.createElement('canvas');
            return !!(canvas.getContext('webgl') || canvas.getContext('experimental-webgl'));
        } catch (e) {
            return false;
        }
    }

    /**
     * Test CSS Grid support
     * @returns {boolean}
     */
    testCSSGrid() {
        const element = document.createElement('div');
        element.style.display = 'grid';
        return element.style.display === 'grid';
    }

    /**
     * Test CSS Custom Properties support
     * @returns {boolean}
     */
    testCSSCustomProperties() {
        const element = document.createElement('div');
        element.style.setProperty('--test', 'value');
        return element.style.getPropertyValue('--test') === 'value';
    }

    /**
     * Test CSS Container Queries support
     * @returns {boolean}
     */
    testCSSContainerQueries() {
        return CSS.supports('container-type', 'inline-size');
    }

    /**
     * Test async/await support
     * @returns {boolean}
     */
    testAsyncAwait() {
        try {
            eval('async function test() { return await Promise.resolve(true); }');
            return true;
        } catch (e) {
            return false;
        }
    }

    /**
     * Apply progressive enhancements based on capabilities
     */
    applyEnhancements() {
        const html = document.documentElement;

        // Add capability classes to HTML element
        Object.entries(this.capabilities).forEach(([feature, supported]) => {
            html.classList.toggle(`supports-${feature}`, supported);
        });

        // Apply feature-specific enhancements
        this.enhanceStorage();
        this.enhanceNetworking();
        this.enhancePerformance();
        this.enhanceUI();
    }

    /**
     * Enhance storage capabilities
     */
    enhanceStorage() {
        if (this.capabilities.indexedDB) {
            // Enable advanced caching
            document.dispatchEvent(new CustomEvent('vitai:enhancedStorageAvailable'));
        }

        if (!this.capabilities.localStorage) {
            // Fallback to memory storage
            console.warn('localStorage not available, using memory fallback');
        }
    }

    /**
     * Enhance networking capabilities
     */
    enhanceNetworking() {
        if (this.capabilities.fetch) {
            // Enable modern fetch-based requests
            document.dispatchEvent(new CustomEvent('vitai:enhancedNetworkingAvailable'));
        }

        if (this.capabilities.serviceWorker) {
            // Enable offline functionality
            document.dispatchEvent(new CustomEvent('vitai:offlineAvailable'));
        }
    }

    /**
     * Enhance performance monitoring
     */
    enhancePerformance() {
        if (this.capabilities.performanceObserver) {
            // Enable detailed performance monitoring
            this.setupPerformanceMonitoring();
        }

        if (this.capabilities.intersectionObserver) {
            // Enable lazy loading and scroll-based features
            document.dispatchEvent(new CustomEvent('vitai:intersectionObserverAvailable'));
        }
    }

    /**
     * Enhance UI based on capabilities
     */
    enhanceUI() {
        if (this.capabilities.touch) {
            document.documentElement.classList.add('touch-device');
        }

        if (this.capabilities.cssGrid) {
            document.documentElement.classList.add('grid-layout');
        }

        if (this.capabilities.cssContainerQueries) {
            document.documentElement.classList.add('container-queries');
        }

        // Set device type classes
        this.setDeviceClasses();
    }

    /**
     * Set device type classes on HTML element
     */
    setDeviceClasses() {
        const html = document.documentElement;
        const width = window.innerWidth;

        // Remove existing device classes
        html.classList.remove('device-mobile', 'device-tablet', 'device-desktop');

        if (width < 768) {
            html.classList.add('device-mobile');
        } else if (width < 1024) {
            html.classList.add('device-tablet');
        } else {
            html.classList.add('device-desktop');
        }
    }

    /**
     * Setup performance monitoring
     */
    setupPerformanceMonitoring() {
        if (!this.capabilities.performanceObserver) return;

        try {
            // Monitor Largest Contentful Paint
            new PerformanceObserver((list) => {
                const entries = list.getEntries();
                entries.forEach((entry) => {
                    if (entry.entryType === 'largest-contentful-paint') {
                        console.log('LCP:', entry.startTime);
                        document.dispatchEvent(new CustomEvent('vitai:lcpMeasured', {
                            detail: { lcp: entry.startTime }
                        }));
                    }
                });
            }).observe({ entryTypes: ['largest-contentful-paint'] });

            // Monitor First Input Delay
            new PerformanceObserver((list) => {
                const entries = list.getEntries();
                entries.forEach((entry) => {
                    console.log('FID:', entry.processingStart - entry.startTime);
                });
            }).observe({ entryTypes: ['first-input'] });

            // Monitor Cumulative Layout Shift
            new PerformanceObserver((list) => {
                let clsValue = 0;
                const entries = list.getEntries();
                entries.forEach((entry) => {
                    if (!entry.hadRecentInput) {
                        clsValue += entry.value;
                    }
                });
                console.log('CLS:', clsValue);
            }).observe({ entryTypes: ['layout-shift'] });

        } catch (error) {
            console.warn('Performance monitoring setup failed:', error);
        }
    }

    /**
     * Setup ongoing feature detection
     */
    setupFeatureDetection() {
        // Monitor window resize for responsive changes
        window.addEventListener('resize', () => {
            this.setDeviceClasses();
        });

        // Monitor for dynamically loaded features
        document.addEventListener('vitai:aiSystemReady', () => {
            this.capabilities.transformers = true;
            document.documentElement.classList.add('supports-transformers');
        });
    }

    /**
     * Check if a specific feature is supported
     * @param {string} feature - Feature name
     * @returns {boolean}
     */
    supports(feature) {
        return this.capabilities[feature] === true;
    }

    /**
     * Get all detected capabilities
     * @returns {Object}
     */
    getCapabilities() {
        return { ...this.capabilities };
    }

    /**
     * Gracefully degrade a feature
     * @param {string} feature - Feature name
     * @param {Function} enhanced - Enhanced implementation
     * @param {Function} fallback - Fallback implementation
     */
    gracefullyDegrade(feature, enhanced, fallback) {
        if (this.supports(feature)) {
            return enhanced();
        } else {
            console.log(`Feature ${feature} not supported, using fallback`);
            return fallback();
        }
    }

    /**
     * Apply enhancement only if supported
     * @param {string} feature - Feature name
     * @param {Function} enhancement - Enhancement function
     */
    enhanceIfSupported(feature, enhancement) {
        if (this.supports(feature)) {
            enhancement();
        }
    }
}

// Singleton export
const progressiveEnhancement = new ProgressiveEnhancement();
export default progressiveEnhancement;