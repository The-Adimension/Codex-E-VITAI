/**
 * @file NavigationManager.js
 * @description Unified navigation controller for VITAI.
 * Consolidates: NavigationController + TabNavigationController + PaneManager + main.js navigation
 * Handles: tabs, panes, mobile/desktop, history, swipe gestures, responsive behavior
 * @module You/Human/NavigationManager
 * 
 * GOVERNANCE: This is the SINGLE source of truth for all navigation.
 * Do NOT create separate navigation controllers.
 */

import logger from '../../Technology/Logger.js';

class NavigationManager {
    constructor() {
        if (NavigationManager.instance) {
            return NavigationManager.instance;
        }
        NavigationManager.instance = this;

        // Core state
        this.tabs = ['search', 'detail', 'settings', 'about'];
        this.activeTab = 'search';
        this.currentView = 'list'; // 'list' or 'detail'
        this.tabHistory = [];
        this.initialized = false;

        // Breakpoints
        this.breakpoints = {
            mobile: 768,
            tablet: 1024,
            desktop: 1200
        };

        // Device state
        this.isMobile = false;
        this.isTablet = false;
        this.isDesktop = false;
        this.isTouch = false;
        this.orientation = 'portrait';

        // DOM references
        this.elements = {
            tabBar: null,
            mainContent: null,
            detailPane: null,
            backdrop: null,
            emptyState: null,
            contentArea: null
        };

        // Touch tracking for swipe gestures
        this.touch = {
            startX: 0,
            startY: 0,
            threshold: 50,
            restraint: 100
        };

        // Debounce timers
        this._resizeTimeout = null;
    }

    /**
     * Initialize the navigation manager
     * @returns {Promise<void>}
     */
    async initialize() {
        if (this.initialized) {
            logger.debug('NavigationManager already initialized');
            return;
        }

        // Detect device capabilities
        this.isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

        // Cache DOM elements
        this._cacheElements();

        // Initial responsive check
        this._updateBreakpoint();

        // Setup all event listeners
        this._setupEventListeners();

        // Check URL hash for initial tab
        const hashTab = window.location.hash.replace('#', '');
        if (hashTab && this.tabs.includes(hashTab)) {
            this.activeTab = hashTab;
        }

        // Set initial active tab
        this.setActiveTab(this.activeTab, false);

        // Create mobile backdrop if needed
        this._createBackdrop();

        // Inject mobile back button
        this._injectMobileBackButton();

        // Apply device classes
        this._applyDeviceClasses();

        this.initialized = true;
        logger.info('NavigationManager initialized', {
            isMobile: this.isMobile,
            isTouch: this.isTouch,
            activeTab: this.activeTab
        });
    }

    /**
     * Cache DOM element references
     * @private
     */
    _cacheElements() {
        this.elements.tabBar = document.querySelector('.tab-bar');
        this.elements.mainContent = document.getElementById('main-content');
        this.elements.detailPane = document.querySelector('.pane-detail');
        this.elements.emptyState = document.getElementById('vitai-empty-state');
        this.elements.contentArea = document.getElementById('vitai-content');
    }

    /**
     * Create mobile backdrop overlay
     * @private
     */
    _createBackdrop() {
        if (document.getElementById('mobile-backdrop')) {
            this.elements.backdrop = document.getElementById('mobile-backdrop');
            return;
        }

        const backdrop = document.createElement('div');
        backdrop.id = 'mobile-backdrop';
        backdrop.className = 'mobile-overlay-backdrop';
        backdrop.setAttribute('aria-hidden', 'true');
        backdrop.addEventListener('click', () => this.closeMobilePanels());
        document.body.appendChild(backdrop);
        this.elements.backdrop = backdrop;
    }

    /**
     * Inject mobile back button (DEPRECATED - ATRIOM OS uses title bar back button)
     * @private
     */
    _injectMobileBackButton() {
        // ATRIOM OS handles back navigation via title bar button
        // Compatibility support: This method is kept for Bootstrap environment compatibility        // but is intentionally empty for new.html environment
        return;
    }

    /**
     * Setup all event listeners
     * @private
     */
    _setupEventListeners() {
        // Tab bar clicks
        if (this.elements.tabBar) {
            this.elements.tabBar.addEventListener('click', (e) => {
                const button = e.target.closest('.tab-button');
                if (button) {
                    const tab = button.getAttribute('data-tab');
                    if (tab) this.setActiveTab(tab);
                }
            });

            // Keyboard navigation for tabs
            this.elements.tabBar.addEventListener('keydown', (e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                    e.preventDefault();
                    this._navigateTabsByKeyboard(e.key === 'ArrowLeft' ? -1 : 1);
                }
                if (e.key === 'Home') {
                    e.preventDefault();
                    this.setActiveTab(this.tabs[0]);
                }
                if (e.key === 'End') {
                    e.preventDefault();
                    this.setActiveTab(this.tabs[this.tabs.length - 1]);
                }
            });
        }

        // Window resize (debounced)
        window.addEventListener('resize', () => {
            clearTimeout(this._resizeTimeout);
            this._resizeTimeout = setTimeout(() => {
                this._handleResize();
            }, 100);
        });

        // Listen for orientation changes
        if (window.screen?.orientation) {
            window.screen.orientation.addEventListener('change', () => this._handleOrientationChange());
        } else {
            window.addEventListener('orientationchange', () => {
                setTimeout(() => this._handleOrientationChange(), 100);
            });
        }

        // Browser history navigation
        window.addEventListener('popstate', (e) => {
            if (e.state?.tab) {
                this.setActiveTab(e.state.tab, false);
            } else {
                const hashTab = window.location.hash.replace('#', '');
                if (hashTab && this.tabs.includes(hashTab)) {
                    this.setActiveTab(hashTab, false);
                }
            }
        });

        // Swipe gestures for mobile
        if (this.isTouch) {
            this._setupSwipeGestures();
        }

        // ESC key to close panels
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.isMobile) {
                this.closeMobilePanels();
            }
        });

        // Navigation back event (from external components)
        window.addEventListener('navigation-back', () => this.backToList());
    }

    /**
     * Setup touch swipe gestures
     * @private
     */
    _setupSwipeGestures() {
        const content = this.elements.mainContent || document.body;

        content.addEventListener('touchstart', (e) => {
            this.touch.startX = e.changedTouches[0].screenX;
            this.touch.startY = e.changedTouches[0].screenY;
        }, { passive: true });

        content.addEventListener('touchend', (e) => {
            if (!this.isMobile) return;

            const endX = e.changedTouches[0].screenX;
            const endY = e.changedTouches[0].screenY;
            const distX = endX - this.touch.startX;
            const distY = Math.abs(endY - this.touch.startY);

            // Only horizontal swipes
            if (Math.abs(distX) >= this.touch.threshold && distY <= this.touch.restraint) {
                if (distX > 0) {
                    // Swipe right - go back or to previous tab
                    if (this.currentView === 'detail') {
                        this.backToList();
                    } else {
                        this._navigateTabsByKeyboard(-1);
                    }
                } else {
                    // Swipe left - go to next tab
                    this._navigateTabsByKeyboard(1);
                }
            }
        }, { passive: true });
    }

    /**
     * Handle window resize
     * @private
     */
    _handleResize() {
        const wasDesktop = this.isDesktop;
        this._updateBreakpoint();
        this._applyDeviceClasses();

        // Clean up mobile state when switching to desktop
        if (!wasDesktop && this.isDesktop) {
            document.body.classList.remove('mobile-detail-view');
            this.closeMobilePanels();
        }

        // Dispatch event for other components
        window.dispatchEvent(new CustomEvent('vitai:breakpointChanged', {
            detail: {
                isMobile: this.isMobile,
                isTablet: this.isTablet,
                isDesktop: this.isDesktop
            }
        }));
    }

    /**
     * Handle orientation change
     * @private
     */
    _handleOrientationChange() {
        this.orientation = window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
        document.body.classList.toggle('is-landscape', this.orientation === 'landscape');
        document.body.classList.toggle('is-portrait', this.orientation === 'portrait');
    }

    /**
     * Update breakpoint state
     * @private
     */
    _updateBreakpoint() {
        const width = window.innerWidth;
        this.isMobile = width < this.breakpoints.mobile;
        this.isTablet = width >= this.breakpoints.mobile && width < this.breakpoints.desktop;
        this.isDesktop = width >= this.breakpoints.desktop;
    }

    /**
     * Apply device-specific CSS classes to body
     * @private
     */
    _applyDeviceClasses() {
        const body = document.body;
        body.classList.toggle('is-mobile', this.isMobile);
        body.classList.toggle('is-tablet', this.isTablet);
        body.classList.toggle('is-desktop', this.isDesktop);
        body.classList.toggle('is-touch', this.isTouch);
        body.classList.toggle('is-pointer', !this.isTouch);

        // Update CSS custom properties for viewport
        document.documentElement.style.setProperty('--vw', `${window.innerWidth}px`);
        document.documentElement.style.setProperty('--vh', `${window.innerHeight}px`);
    }

    /**
     * Navigate tabs using keyboard
     * @param {number} direction - -1 for left, 1 for right
     * @private
     */
    _navigateTabsByKeyboard(direction) {
        const currentIndex = this.tabs.indexOf(this.activeTab);
        const newIndex = (currentIndex + direction + this.tabs.length) % this.tabs.length;
        this.setActiveTab(this.tabs[newIndex]);

        // Focus the new tab button for accessibility
        const newButton = this.elements.tabBar?.querySelector(`[data-tab="${this.tabs[newIndex]}"]`);
        if (newButton) newButton.focus();
    }

    // ========================================================================
    // PUBLIC API - Tab Navigation
    // ========================================================================

    /**
     * Set active tab
     * @param {string} tab - Tab name ('search', 'detail', 'settings', 'about')
     * @param {boolean} updateHistory - Whether to update browser history
     */
    setActiveTab(tab, updateHistory = true) {
        // Compatibility support: redirect 'articles' to 'search'
        if (tab === 'articles') tab = 'search';

        if (!this.tabs.includes(tab)) {
            logger.warn('Invalid tab:', tab);
            return;
        }

        const previousTab = this.activeTab;

        // Update tab buttons
        if (this.elements.tabBar) {
            this.elements.tabBar.querySelectorAll('.tab-button').forEach(button => {
                const isActive = button.getAttribute('data-tab') === tab;
                button.classList.toggle('active', isActive);
                button.setAttribute('aria-selected', String(isActive));
                button.setAttribute('tabindex', isActive ? '0' : '-1');
            });
        }

        // Update panels
        if (this.elements.mainContent) {
            this.elements.mainContent.querySelectorAll('.tab-panel').forEach(panel => {
                const isActive = panel.id === `panel-${tab}`;
                panel.style.display = isActive ? 'block' : 'none';
                panel.classList.toggle('active', isActive);
                panel.setAttribute('aria-hidden', String(!isActive));
            });
        }

        this.activeTab = tab;

        // Update browser history
        if (updateHistory && previousTab !== tab) {
            history.pushState({ tab }, '', `#${tab}`);
        }

        // Dispatch event
        document.dispatchEvent(new CustomEvent('vitai:tabChanged', {
            detail: { tab, previousTab, timestamp: Date.now() }
        }));

        // Update tab history
        this.tabHistory.push(tab);
        if (this.tabHistory.length > 20) this.tabHistory.shift();

        // Tab-specific actions
        this._handleTabActivation(tab);

        logger.debug('Tab changed:', previousTab, '->', tab);
    }

    /**
     * Handle tab-specific activation logic
     * @param {string} tab - Tab name
     * @private
     */
    _handleTabActivation(tab) {
        switch (tab) {
            case 'search':
                const articleList = document.getElementById('article-list-container');
                if (articleList) articleList.scrollTop = 0;
                break;
            case 'detail':
                const detailPanel = document.getElementById('panel-detail');
                if (detailPanel) detailPanel.scrollTop = 0;
                break;
            case 'settings':
                this._syncSettingsUI();
                break;
        }
    }

    /**
     * Sync settings UI with current state
     * @private
     */
    _syncSettingsUI() {
        // Sync theme toggle
        const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
        const themeIcon = document.getElementById('settings-theme-icon');
        const themeLabel = document.getElementById('settings-theme-label');

        if (themeIcon) {
            themeIcon.className = currentTheme === 'dark' ? 'fas fa-sun me-1' : 'fas fa-moon me-1';
        }
        if (themeLabel) {
            themeLabel.textContent = currentTheme === 'dark' ? 'Light Mode' : 'Dark Mode';
        }
    }

    /**
     * Get current active tab
     * @returns {string}
     */
    getActiveTab() {
        return this.activeTab;
    }

    /**
     * Switch to a specific tab (alias for setActiveTab)
     * @param {string} tab - Tab name
     */
    switchToTab(tab) {
        this.setActiveTab(tab);
    }

    /**
     * Check if a specific tab is active
     * @param {string} tab - Tab name
     * @returns {boolean}
     */
    isTabActive(tab) {
        return this.activeTab === tab;
    }

    /**
     * Go back to previous tab
     * @returns {boolean} - Whether navigation occurred
     */
    goBack() {
        if (this.tabHistory.length > 1) {
            this.tabHistory.pop();
            const previousTab = this.tabHistory[this.tabHistory.length - 1];
            if (previousTab) {
                this.setActiveTab(previousTab, false);
                return true;
            }
        }
        return false;
    }

    // ========================================================================
    // PUBLIC API - Detail View Navigation
    // ========================================================================

    /**
     * Show article detail view
     */
    showArticleDetail() {
        this.currentView = 'detail';

        if (this.elements.emptyState) {
            this.elements.emptyState.style.display = 'none';
        }
        if (this.elements.contentArea) {
            this.elements.contentArea.style.display = 'block';
        }

        if (this.isMobile) {
            document.body.classList.add('mobile-detail-view');
            if (this.elements.detailPane) {
                this.elements.detailPane.classList.add('active');
            }
            // Scroll to top
            const vitaiPane = document.getElementById('pane-vitai');
            if (vitaiPane) vitaiPane.scrollTop = 0;
        }

        // Switch to detail tab
        this.setActiveTab('detail');
    }

    /**
     * Show empty state (article list view)
     */
    showEmptyState() {
        this.currentView = 'list';

        if (this.elements.emptyState) {
            this.elements.emptyState.style.display = 'block';
        }
        if (this.elements.contentArea) {
            this.elements.contentArea.style.display = 'none';
        }

        if (this.isMobile) {
            document.body.classList.remove('mobile-detail-view');
        }
    }

    /**
     * Return to article list view
     */
    backToList() {
        this.currentView = 'list';

        // ATRIOM OS: Close detail window and show articles window
        if (window.VITAI_OS?.closeWindow) {
            window.VITAI_OS.closeWindow('detail');
            window.VITAI_OS.openWindow('articles');
            // Reset detail content for next use
            const contentArea = document.getElementById('vitai-content');
            const emptyState = document.getElementById('vitai-empty-state');
            if (contentArea) {
                contentArea.innerHTML = '';
                contentArea.classList.add('d-none');
            }
            if (emptyState) {
                emptyState.classList.remove('d-none');
            }
            // Dispatch event
            window.dispatchEvent(new CustomEvent('navigation-back'));
            return;
        }

        // Compatibility support: Bootstrap navigation
        if (this.isMobile) {
            document.body.classList.remove('mobile-detail-view');
            if (this.elements.detailPane) {
                this.elements.detailPane.classList.remove('active');
            }
        }

        if (this.elements.contentArea) {
            this.elements.contentArea.innerHTML = '';
            this.elements.contentArea.style.display = 'none';
        }
        if (this.elements.emptyState) {
            this.elements.emptyState.style.display = 'block';
        }

        // Switch to search tab
        this.setActiveTab('search');

        // Dispatch event
        window.dispatchEvent(new CustomEvent('navigation-back'));
    }

    /**
     * Open detail view with content (legacy compatibility)
     * @param {string} title - Title to display
     * @param {string|HTMLElement} content - Content to display
     */
    openDetailView(title, content) {
        const detailPane = this.elements.detailPane || document.querySelector('.pane-detail');
        const detailTitle = document.querySelector('.detail-title');
        const detailContent = document.querySelector('.detail-content');

        if (!detailPane) return;

        if (detailTitle) detailTitle.textContent = title;

        if (detailContent) {
            if (typeof content === 'string') {
                detailContent.innerHTML = content;
            } else if (content instanceof HTMLElement) {
                detailContent.innerHTML = '';
                detailContent.appendChild(content);
            }
        }

        detailPane.classList.add('active');
        this.showArticleDetail();
    }

    /**
     * Close detail view (legacy compatibility)
     */
    closeDetailView() {
        if (this.elements.detailPane) {
            this.elements.detailPane.classList.remove('active');
        }
        this.backToList();
    }

    // ========================================================================
    // PUBLIC API - Mobile Panels
    // ========================================================================

    /**
     * Close all mobile panels
     */
    closeMobilePanels() {
        if (this.elements.backdrop) {
            this.elements.backdrop.classList.remove('show');
        }
        document.body.style.overflow = '';

        // Close any open mobile overlays
        document.querySelectorAll('.mobile-panel.show').forEach(panel => {
            panel.classList.remove('show');
        });
    }

    /**
     * Toggle a specific pane (legacy compatibility)
     * @param {string} paneName - 'codex', 'editoris', or 'vitai'
     */
    togglePane(paneName) {
        const tabMap = {
            codex: 'search',
            editoris: 'search',
            vitai: 'detail'
        };

        const tabName = tabMap[paneName];
        if (tabName) {
            this.setActiveTab(tabName);
        }
    }

    // ========================================================================
    // PUBLIC API - Utility Methods
    // ========================================================================

    /**
     * Check if currently on mobile
     * @returns {boolean}
     */
    get mobile() {
        return this.isMobile;
    }

    /**
     * Navigate to a specific section (legacy compatibility)
     * @param {string} target - Target section ID
     */
    navigateToSection(target) {
        // Map old panel IDs to tabs
        if (target.startsWith('panel-')) {
            target = target.replace('panel-', '');
        }
        this.setActiveTab(target);
    }

    /**
     * Show detail tab (convenience method)
     */
    showDetail() {
        this.setActiveTab('detail');
    }

    /**
     * Show articles/search tab (convenience method)
     */
    showArticles() {
        this.setActiveTab('search');
    }

    /**
     * Get tab history
     * @returns {string[]}
     */
    getTabHistory() {
        return [...this.tabHistory];
    }
}

// Singleton instance
const navigationManager = new NavigationManager();

// Compatibility support: Global exposure for compatibility
if (typeof window !== 'undefined') {
    window.navigationManager = navigationManager;
    // Provides alternative name for API compatibility
    window.navigationController = navigationManager;
    window.paneManager = navigationManager;
    window.tabNavigationController = navigationManager;
}

export default navigationManager;
export { navigationManager, NavigationManager };
