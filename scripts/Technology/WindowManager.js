/**
 * @file WindowManager.js
 * @description ATRIOM OS Window Management System for VITAI.
 * Manages desktop windows, dock integration, dragging, and responsive positioning.
 * Extracted from embedded scripts in new.html for modular architecture.
 * @module Technology/WindowManager
 * 
 * DEITY Framework: Technology > Platform
 */

import logger from './Logger.js';

/**
 * Window configuration for ATRIOM OS desktop environment
 * @typedef {Object} WindowConfig
 * @property {string} title - Window title bar text
 * @property {string} icon - Font Awesome icon class (without 'fa-' prefix)
 * @property {string} template - ID of the HTML template element
 * @property {number} x - Default x position
 * @property {number} y - Default y position
 * @property {number} width - Window width in pixels
 * @property {number} height - Window height in pixels
 */

/**
 * Window state tracking
 * @typedef {Object} WindowState
 * @property {boolean} minimized - Whether window is minimized
 * @property {boolean} maximized - Whether window is maximized
 * @property {{x: number, y: number}} lastPos - Last position before state change
 */

class WindowManager {
    constructor() {
        if (WindowManager.instance) {
            return WindowManager.instance;
        }
        WindowManager.instance = this;

        /** @type {HTMLElement|null} */
        this.desktop = null;
        
        /** @type {HTMLElement|null} */
        this.dock = null;
        
        /** @type {HTMLTemplateElement|null} */
        this.windowTemplate = null;
        
        /** @type {number} */
        this.zIndexCounter = 100;
        
        /** @type {string|null} */
        this.activeWindowId = null;
        
        /** @type {Map<string, HTMLElement>} */
        this.openWindows = new Map();
        
        /** @type {Map<string, WindowState>} */
        this.windowStates = new Map();
        
        /** @type {number|null} */
        this._resizeTimeout = null;
        
        this.initialized = false;

        /**
         * Window configurations (dimensions optimized for workflow layout)
         * @type {Object<string, WindowConfig>}
         */
        this.windowConfigs = {
            search: { 
                title: 'Search & Filters', 
                icon: 'fa-search',
                template: 'search-window-content',
                x: 16, y: 56, width: 340, height: 490
            },
            articles: { 
                title: 'Article Results', 
                icon: 'fa-newspaper',
                template: 'articles-window-content',
                x: 368, y: 56, width: 420, height: 560
            },
            detail: { 
                title: 'Article Detail', 
                icon: 'fa-file-alt',
                template: 'detail-window-content',
                x: 800, y: 56, width: 480, height: 560
            },
            ai: { 
                title: 'AI Assistant', 
                icon: 'fa-brain',
                template: 'ai-window-content',
                x: 16, y: 558, width: 340, height: 320
            },
            export: { 
                title: 'Export & Share', 
                icon: 'fa-download',
                template: 'export-window-content',
                x: 368, y: 630, width: 300, height: 280
            },
            terminal: { 
                title: 'Terminal', 
                icon: 'fa-terminal',
                template: 'terminal-window-content',
                x: 680, y: 630, width: 500, height: 280
            },
            about: { 
                title: 'About VITAI', 
                icon: 'fa-info-circle',
                template: 'about-window-content',
                x: 300, y: 100, width: 400, height: 480
            },
            privacy: { 
                title: 'Privacy Dashboard', 
                icon: 'fa-shield-alt',
                template: 'privacy-window-content',
                x: 180, y: 76, width: 460, height: 520
            }
        };
    }

    /**
     * Initialize the WindowManager
     * @returns {Promise<void>}
     */
    async initialize() {
        if (this.initialized) {
            logger.debug('WindowManager already initialized');
            return;
        }

        // Cache DOM elements
        this.desktop = document.getElementById('desktop');
        this.dock = document.getElementById('dock');
        this.windowTemplate = document.getElementById('window-template');

        if (!this.desktop || !this.dock || !this.windowTemplate) {
            logger.warn('WindowManager: Required DOM elements not found (desktop, dock, or window-template)');
            return;
        }

        // Setup dock click handler
        this._setupDockHandler();
        
        // Setup resize handler
        this._setupResizeHandler();

        this.initialized = true;
        logger.info('WindowManager initialized');
    }

    /**
     * Get responsive window position based on viewport and window role
     * @param {WindowConfig} config - Window configuration
     * @param {string} id - Window ID
     * @returns {{x: number, y: number}}
     */
    getResponsivePosition(config, id) {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const padding = 16;
        const statusBarHeight = 40;
        const dockHeight = 72;
        const gap = 12;
        
        // Safe bounds
        const safeArea = {
            minX: padding,
            minY: statusBarHeight + padding,
            maxX: vw - padding,
            maxY: vh - dockHeight - padding
        };
        
        const clamp = (val, min, max) => Math.max(min, Math.min(val, max));
        
        let x, y;
        const w = config.width;
        const h = config.height;
        
        if (vw >= 1400) {
            // Large screens: side-by-side workflow layout
            const col1X = padding;
            const col2X = padding + 340 + gap;
            const col3X = col2X + 420 + gap;
            const row1Y = safeArea.minY;
            const row2Y = safeArea.minY + 490 + gap;
            
            const layoutPositions = {
                search:   { x: col1X, y: row1Y },
                articles: { x: col2X, y: row1Y },
                detail:   { x: col3X, y: row1Y },
                ai:       { x: col1X, y: row2Y },
                export:   { x: col2X, y: row2Y },
                terminal: { x: col3X, y: row2Y },
                about:    { x: Math.floor(vw / 2 - 200), y: Math.floor(vh / 2 - 250) },
                privacy:  { x: Math.floor(vw / 2 - 240), y: safeArea.minY + 20 }
            };
            const pos = layoutPositions[id] || { x: config.x, y: config.y };
            x = pos.x;
            y = pos.y;
            
        } else if (vw >= 1024) {
            // Medium screens: overlapping cascade
            const baseX = padding;
            const baseY = safeArea.minY;
            const offsetX = Math.min(280, (vw - w - padding * 2) / 3);
            
            const layoutPositions = {
                search:   { x: baseX, y: baseY },
                articles: { x: baseX + offsetX, y: baseY },
                detail:   { x: baseX + offsetX * 2, y: baseY },
                ai:       { x: baseX, y: baseY + 420 + gap },
                export:   { x: baseX + offsetX, y: baseY + 420 + gap },
                terminal: { x: baseX + offsetX * 1.5, y: baseY + 320 },
                about:    { x: Math.floor(vw / 2 - 200), y: Math.floor(vh / 2 - 250) },
                privacy:  { x: baseX + offsetX * 0.5, y: baseY + 20 }
            };
            const pos = layoutPositions[id] || { x: config.x, y: config.y };
            x = pos.x;
            y = pos.y;
            
        } else {
            // Small screens: tight cascade from top-left
            const openCount = this.openWindows.size;
            const cascadeOffset = 24;
            x = padding + (openCount * cascadeOffset);
            y = safeArea.minY + (openCount * cascadeOffset);
        }
        
        // Final safety: ensure window stays within visible area
        x = clamp(x, safeArea.minX, Math.max(safeArea.minX, safeArea.maxX - w));
        y = clamp(y, safeArea.minY, Math.max(safeArea.minY, safeArea.maxY - h));
        
        return { x: Math.round(x), y: Math.round(y) };
    }

    /**
     * Create a window
     * @param {string} id - Window ID
     * @returns {HTMLElement|null} Created window element
     */
    createWindow(id) {
        const config = this.windowConfigs[id];
        if (!config) {
            logger.warn(`WindowManager: Unknown window ID: ${id}`);
            return null;
        }
        
        if (this.openWindows.has(id)) {
            return this.openWindows.get(id);
        }
        
        // Get responsive position
        const pos = this.getResponsivePosition(config, id);
        
        const windowEl = this.windowTemplate.content.firstElementChild.cloneNode(true);
        windowEl.id = `window-${id}`;
        windowEl.dataset.windowId = id;
        windowEl.style.cssText = `left: ${pos.x}px; top: ${pos.y}px; width: ${config.width}px; height: ${config.height}px;`;
        
        // Initialize window state
        this.windowStates.set(id, { minimized: false, maximized: false, lastPos: pos });
        
        // Set title
        const titleBar = windowEl.querySelector('.title-bar');
        titleBar.querySelector('i').className = `fas ${config.icon}`;
        titleBar.querySelector('.window-title-text').textContent = config.title;
        
        // Add back button for detail window
        if (id === 'detail') {
            this._addDetailBackButton(titleBar);
        }
        
        // Load content from template
        const contentTemplate = document.getElementById(config.template);
        if (contentTemplate) {
            windowEl.querySelector('.window-body').appendChild(contentTemplate.content.cloneNode(true));
        }
        
        this.desktop.appendChild(windowEl);
        this.openWindows.set(id, windowEl);
        
        // Setup interactions
        this._makeDraggable(windowEl, titleBar);
        windowEl.querySelector('.minimize-btn').addEventListener('click', () => this.minimizeWindow(id));
        windowEl.querySelector('.close-btn').addEventListener('click', () => this.closeWindow(id));
        windowEl.querySelector('.maximize-btn').addEventListener('click', () => this._toggleMaximize(windowEl, id));
        windowEl.addEventListener('mousedown', () => this.bringToFront(windowEl));
        
        // Initialize window-specific functionality
        if (id === 'terminal') this._initTerminal(windowEl);
        if (id === 'privacy') this._initPrivacyWindow(windowEl);
        
        return windowEl;
    }

    /**
     * Open a window
     * @param {string} id - Window ID
     * @returns {HTMLElement|null}
     */
    openWindow(id) {
        let windowEl = this.openWindows.get(id);
        if (!windowEl) {
            windowEl = this.createWindow(id);
        }
        
        if (!windowEl) return null;
        
        // If minimized, restore instead
        const state = this.windowStates.get(id);
        if (state?.minimized) {
            this.restoreWindow(id);
            return windowEl;
        }
        
        windowEl.classList.remove('hidden');
        this.bringToFront(windowEl);
        this._updateDockState(id, true);
        return windowEl;
    }

    /**
     * Close a window
     * @param {string} id - Window ID
     */
    closeWindow(id) {
        const windowEl = this.openWindows.get(id);
        if (windowEl) {
            windowEl.classList.add('hidden');
            windowEl.classList.remove('minimized', 'maximized');
            const state = this.windowStates.get(id);
            if (state) {
                state.minimized = false;
                state.maximized = false;
            }
            this._updateDockState(id, false);
        }
    }

    /**
     * Toggle window visibility
     * @param {string} id - Window ID
     */
    toggleWindow(id) {
        const windowEl = this.openWindows.get(id);
        const state = this.windowStates.get(id);
        
        // If minimized, restore
        if (state?.minimized) {
            this.restoreWindow(id);
            return;
        }
        
        if (!windowEl || windowEl.classList.contains('hidden')) {
            this.openWindow(id);
        } else {
            // If visible and is the active window, minimize; otherwise bring to front
            if (this.activeWindowId === id) {
                this.minimizeWindow(id);
                this.activeWindowId = null;
            } else {
                this.bringToFront(windowEl);
            }
        }
    }

    /**
     * Minimize a window
     * @param {string} id - Window ID
     */
    minimizeWindow(id) {
        const windowEl = this.openWindows.get(id);
        const state = this.windowStates.get(id);
        if (windowEl && state) {
            state.minimized = true;
            windowEl.classList.add('minimized');
            this._updateDockState(id, true, true);
        }
    }

    /**
     * Restore a window from minimized state
     * @param {string} id - Window ID
     */
    restoreWindow(id) {
        const windowEl = this.openWindows.get(id);
        const state = this.windowStates.get(id);
        if (windowEl && state?.minimized) {
            state.minimized = false;
            windowEl.classList.add('restoring');
            windowEl.classList.remove('minimized', 'hidden');
            this.bringToFront(windowEl);
            setTimeout(() => windowEl.classList.remove('restoring'), 300);
            this._updateDockState(id, true, false);
        }
    }

    /**
     * Bring window to front
     * @param {HTMLElement} windowEl - Window element
     */
    bringToFront(windowEl) {
        this.zIndexCounter++;
        windowEl.style.zIndex = this.zIndexCounter;
        this.activeWindowId = windowEl.dataset.windowId;
    }

    /**
     * C5 FIX — Focus mode: minimize peer windows so the user gets an
     * uncluttered view of the focused window plus a small set of companion
     * windows that are functionally related. Non-destructive: never closes,
     * only minimizes; only acts on currently-visible (not already-minimized
     * and not hidden) windows. Idempotent.
     *
     * @param {string} focusedId - Window ID to keep focused.
     * @param {{companions?: string[]}} [options] - companion IDs to keep visible.
     * @returns {string[]} IDs that were minimized by this call.
     */
    focusMode(focusedId, options = {}) {
        const companions = Array.isArray(options.companions) ? options.companions : [];
        const keep = new Set([focusedId, ...companions]);
        const minimized = [];
        for (const [id, el] of this.openWindows.entries()) {
            if (keep.has(id)) continue;
            if (!el || el.classList.contains('hidden')) continue;
            const state = this.windowStates.get(id);
            if (state?.minimized) continue;
            this.minimizeWindow(id);
            minimized.push(id);
        }
        const focusedEl = this.openWindows.get(focusedId);
        if (focusedEl) this.bringToFront(focusedEl);
        return minimized;
    }

    /**
     * Get a window element by ID
     * @param {string} id - Window ID
     * @returns {HTMLElement|null}
     */
    getWindow(id) {
        return this.openWindows.get(id) || null;
    }

    /**
     * Pre-create all windows (hidden) so DOM elements exist for main.js
     */
    preCreateAllWindows() {
        Object.keys(this.windowConfigs).forEach(id => {
            this.createWindow(id);
        });
        logger.info('WindowManager: All windows pre-created');
    }

    // =========================================================================
    // Private Methods
    // =========================================================================

    /**
     * Setup dock click handler
     * @private
     */
    _setupDockHandler() {
        this.dock.addEventListener('click', (e) => {
            const item = e.target.closest('.dock-item');
            if (item) {
                this.toggleWindow(item.dataset.window);
            }
        });
    }

    /**
     * Setup resize handler for keeping windows in bounds
     * @private
     */
    _setupResizeHandler() {
        window.addEventListener('resize', () => {
            clearTimeout(this._resizeTimeout);
            this._resizeTimeout = setTimeout(() => {
                this._handleResize();
            }, 150);
        });
    }

    /**
     * Handle viewport resize
     * @private
     */
    _handleResize() {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const padding = 16;
        const statusBarHeight = 40;
        const dockHeight = 72;
        
        this.openWindows.forEach((windowEl, id) => {
            if (windowEl.classList.contains('hidden')) return;
            
            const config = this.windowConfigs[id];
            if (!config) return;
            
            const rect = windowEl.getBoundingClientRect();
            const maxX = Math.max(padding, vw - config.width - padding);
            const maxY = Math.max(statusBarHeight + padding, vh - config.height - dockHeight - padding);
            
            let x = parseInt(windowEl.style.left) || rect.left;
            let y = parseInt(windowEl.style.top) || rect.top;
            
            x = Math.max(padding, Math.min(x, maxX));
            y = Math.max(statusBarHeight + padding, Math.min(y, maxY));
            
            if (x !== rect.left || y !== rect.top) {
                windowEl.style.left = x + 'px';
                windowEl.style.top = y + 'px';
            }
        });
    }

    /**
     * Toggle maximize state
     * @param {HTMLElement} windowEl - Window element
     * @param {string} id - Window ID
     * @private
     */
    _toggleMaximize(windowEl, id) {
        const isMaximized = windowEl.classList.toggle('maximized');
        const state = this.windowStates.get(id);
        if (state) {
            state.maximized = isMaximized;
        }
        const icon = windowEl.querySelector('.maximize-btn i');
        if (icon) {
            icon.className = isMaximized ? 'fas fa-compress' : 'fas fa-expand';
        }
    }

    /**
     * Update dock indicator state
     * @param {string} windowId - Window ID
     * @param {boolean} isOpen - Whether window is open
     * @param {boolean} [isMinimized=false] - Whether window is minimized
     * @private
     */
    _updateDockState(windowId, isOpen, isMinimized = false) {
        const dockItem = this.dock.querySelector(`[data-window="${windowId}"]`);
        if (dockItem) {
            dockItem.classList.toggle('active', isOpen);
            dockItem.classList.toggle('minimized', isMinimized);
        }
    }

    /**
     * Make window draggable
     * @param {HTMLElement} element - Window element
     * @param {HTMLElement} handle - Drag handle (title bar)
     * @private
     */
    _makeDraggable(element, handle) {
        let startX, startY, initialX, initialY;
        
        handle.addEventListener('mousedown', (e) => {
            if (e.target.closest('.window-controls')) return;
            if (e.target.closest('.title-bar-back-btn')) return;
            e.preventDefault();
            startX = e.clientX;
            startY = e.clientY;
            initialX = element.offsetLeft;
            initialY = element.offsetTop;
            this.bringToFront(element);
            
            const moveHandler = (e) => {
                const dx = e.clientX - startX;
                const dy = e.clientY - startY;
                element.style.left = `${initialX + dx}px`;
                element.style.top = `${initialY + dy}px`;
            };
            
            const upHandler = () => {
                document.removeEventListener('mousemove', moveHandler);
                document.removeEventListener('mouseup', upHandler);
            };
            
            document.addEventListener('mousemove', moveHandler);
            document.addEventListener('mouseup', upHandler);
        });
    }

    /**
     * Add back button to detail window title bar
     * @param {HTMLElement} titleBar - Title bar element
     * @private
     */
    _addDetailBackButton(titleBar) {
        const backBtn = document.createElement('button');
        backBtn.className = 'title-bar-back-btn';
        backBtn.title = 'Return to Results';
        backBtn.innerHTML = '<i class="fas fa-arrow-left"></i><span>Return to Results</span>';
        backBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.openWindow('articles');
        });
        const windowControls = titleBar.querySelector('.window-controls');
        titleBar.insertBefore(backBtn, windowControls);
    }

    /**
     * Initialize terminal window
     * @param {HTMLElement} windowEl - Window element
     * @private
     */
    _initTerminal(windowEl) {
        const input = windowEl.querySelector('#terminal-input');
        const output = windowEl.querySelector('#terminal-output');
        
        if (!input || !output) return;
        
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                const cmd = input.value.trim();
                if (cmd) {
                    this._executeCommand(cmd, output);
                    input.value = '';
                }
            }
        });
        
        windowEl.querySelector('.terminal-body')?.addEventListener('click', () => input.focus());
    }

    /**
     * Execute terminal command
     * @param {string} cmd - Command string
     * @param {HTMLElement} output - Output container
     * @private
     */
    _executeCommand(cmd, output) {
        this._appendOutput(output, `<span class="terminal-prompt">vitai &gt;</span> ${this._escapeHtml(cmd)}`, '');
        
        const parts = cmd.toLowerCase().split(/\s+/);
        const command = parts[0];
        const args = parts.slice(1);
        
        const commands = {
            help: () => `Available commands:
  search [query]   - Search publications
  export [format]  - Export articles (json, csv, pdf)
  ai init          - Initialize AI model
  ai status        - Show AI status
  clear            - Clear terminal
  about            - About VITAI
  open [window]    - Open a window (search, articles, detail, ai, export)`,
            
            search: () => {
                if (window.VITAI?.searchController) {
                    window.VITAI.searchController.handleSearch();
                    return 'Initiating search...';
                }
                return 'Search controller not ready.';
            },
            
            export: () => {
                const format = args[0] || 'json';
                if (window.exportArticles) {
                    window.exportArticles(format);
                    return `Exporting as ${format.toUpperCase()}...`;
                }
                return 'Export function not available.';
            },
            
            ai: () => {
                if (args[0] === 'init') {
                    if (window.initializeAIModel) {
                        window.initializeAIModel();
                        return 'Initializing AI model...';
                    }
                } else if (args[0] === 'status') {
                    const status = document.getElementById('ai-status');
                    return `AI Status: ${status?.textContent || 'Unknown'}`;
                }
                return 'Usage: ai init | ai status';
            },
            
            clear: () => {
                output.innerHTML = '';
                return null;
            },
            
            about: () => {
                this.openWindow('about');
                return 'Opening About window...';
            },
            
            open: () => {
                const windowId = args[0];
                if (this.windowConfigs[windowId]) {
                    this.openWindow(windowId);
                    return `Opening ${this.windowConfigs[windowId].title}...`;
                }
                return `Unknown window: ${windowId}. Try: search, articles, detail, ai, export`;
            }
        };
        
        const handler = commands[command];
        if (handler) {
            const result = handler();
            if (result) this._appendOutput(output, result, 'terminal-info');
        } else {
            this._appendOutput(output, `Command not found: ${command}. Type 'help' for available commands.`, 'terminal-error');
        }
        
        output.parentElement.scrollTop = output.parentElement.scrollHeight;
    }

    /**
     * Append output to terminal
     * @param {HTMLElement} container - Output container
     * @param {string} text - Text to append
     * @param {string} className - CSS class for styling
     * @private
     */
    _appendOutput(container, text, className) {
        const line = document.createElement('div');
        line.className = `terminal-line ${className}`;
        line.innerHTML = text;
        container.appendChild(line);
    }

    /**
     * Escape HTML entities
     * @param {string} str - String to escape
     * @returns {string}
     * @private
     */
    _escapeHtml(str) {
        return str.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    }

    /**
     * Initialize privacy dashboard window
     * Delegates to PrivacyDashboard from Transparency.js when available
     * @param {HTMLElement} windowEl - Window element
     * @private
     */
    async _initPrivacyWindow(windowEl) {
        const container = windowEl.querySelector('#privacy-dashboard-container');
        if (!container) return;
        
        try {
            // Ensure regulationEngine is initialized
            if (window.regulationEngine?.initialize && !window.regulationEngine.initialized) {
                await window.regulationEngine.initialize();
            }
            
            // Delegate to PrivacyDashboard if available
            if (window.privacyDashboard?.renderDashboardHTML) {
                container.innerHTML = window.privacyDashboard.renderDashboardHTML();
                if (window.privacyDashboard.attachDashboardEvents) {
                    window.privacyDashboard.attachDashboardEvents();
                }
            } else if (window.privacyDashboard?.renderRegulationSection) {
                container.innerHTML = this._buildPrivacyContent();
                if (window.privacyDashboard.attachDashboardEvents) {
                    window.privacyDashboard.attachDashboardEvents();
                }
            } else {
                container.innerHTML = this._getStaticPrivacyContent();
            }
            
            // Audit log
            if (window.auditLogger?.log) {
                window.auditLogger.log('PRIVACY_DASHBOARD_OPENED', {}, 'USER');
            }
        } catch (error) {
            logger.error('Error initializing privacy dashboard:', error);
            container.innerHTML = this._getStaticPrivacyContent();
        }
    }

    /**
     * Build privacy content from available PrivacyDashboard components
     * @returns {string} HTML string
     * @private
     */
    _buildPrivacyContent() {
        const pd = window.privacyDashboard;
        let html = `<div class="privacy-content">
            <div class="privacy-header">
                <i class="fas fa-shield-alt"></i>
                <h5>Privacy Dashboard</h5>
            </div>`;
        
        // Consent summary
        const consent = JSON.parse(localStorage.getItem('vitai-boot-consent') || '{}');
        const regLabels = { baseline: 'Baseline', gdpr: 'GDPR', ukgdpr: 'UK GDPR', hipaa: 'HIPAA', ccpa: 'CCPA' };
        const activeReg = window.regulationEngine?.getActiveRegulation?.() || consent.regulation || 'baseline';
        const regLabel = regLabels[activeReg] || 'Baseline';
        const consentTime = consent.timestamp ? new Date(consent.timestamp).toLocaleString() : 'N/A';
        
        html += `<div class="privacy-section consent-summary" style="background: var(--bg-elevated); padding: 12px; border-radius: 8px; margin-bottom: 16px;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
                <div>
                    <span style="font-size: 0.8rem; color: var(--text-muted);">Active Framework</span>
                    <div style="font-weight: 600; font-size: 1.1rem;">${regLabel}</div>
                </div>
                <div style="text-align: right;">
                    <span style="font-size: 0.8rem; color: var(--text-muted);">Consent</span>
                    <div style="color: var(--accent-success);"><i class="fas fa-check-circle"></i> ${consentTime}</div>
                </div>
            </div>
        </div>`;
        
        // Consent Management Section
        html += `<div class="privacy-section consent-management" style="background: var(--bg-elevated); padding: 16px; border-radius: 8px; margin-bottom: 16px; border: 1px solid var(--border-color);">
            <h6 style="margin-bottom: 12px;"><i class="fas fa-user-cog"></i> Consent Management</h6>
            <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 12px;">You have the right to modify or revoke your consent at any time.</p>
            
            <div style="margin-bottom: 12px;">
                <label style="display: block; font-size: 0.8rem; color: var(--text-muted); margin-bottom: 6px;">Change Privacy Framework:</label>
                <select id="privacy-regulation-select" style="width: 100%; padding: 8px 12px; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px; font-size: 0.9rem;">
                    <option value="baseline" ${consent.regulation === 'baseline' ? 'selected' : ''}>Baseline Privacy Standards</option>
                    <option value="gdpr" ${consent.regulation === 'gdpr' ? 'selected' : ''}>GDPR - EU Data Protection</option>
                    <option value="ukgdpr" ${consent.regulation === 'ukgdpr' ? 'selected' : ''}>UK GDPR - UK Data Protection</option>
                    <option value="hipaa" ${consent.regulation === 'hipaa' ? 'selected' : ''}>HIPAA - US Healthcare Privacy</option>
                    <option value="ccpa" ${consent.regulation === 'ccpa' ? 'selected' : ''}>CCPA - California Consumer Privacy</option>
                </select>
            </div>
            
            <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                <button onclick="window.VITAI_OS.updateConsentRegulation()" class="btn btn-sm" style="background: var(--accent-primary); color: #000; padding: 8px 16px; border: none; border-radius: 4px; cursor: pointer;">
                    <i class="fas fa-save"></i> Update Framework
                </button>
                <button onclick="window.VITAI_OS.revokeConsent()" class="btn btn-sm" style="background: transparent; color: var(--accent-error); padding: 8px 16px; border: 1px solid var(--accent-error); border-radius: 4px; cursor: pointer;">
                    <i class="fas fa-times-circle"></i> Revoke Consent
                </button>
            </div>
        </div>`;
        
        // Regulation section
        if (pd?.renderRegulationSection) {
            html += `<div class="privacy-section">${pd.renderRegulationSection()}</div>`;
        }
        
        // Score section
        if (pd?.getScoreDescription) {
            const score = pd.state?.privacyScore ?? 100;
            const grade = score >= 90 ? 'A' : score >= 70 ? 'B' : score >= 50 ? 'C' : 'D';
            html += `<div class="privacy-section privacy-score">
                <h6><i class="fas fa-chart-line"></i> Privacy Score</h6>
                <div class="score-display">
                    <span class="score-value">${score}</span>
                    <span class="score-grade">${grade}</span>
                </div>
                <p class="score-description">${pd.getScoreDescription(score)}</p>
            </div>`;
        }
        
        // Commitments section
        if (pd?.renderPrivacyCommitment && pd?.privacyCommitments) {
            html += `<div class="privacy-section privacy-commitments">
                <h6><i class="fas fa-handshake"></i> Our Commitments</h6>`;
            pd.privacyCommitments.forEach(commitment => {
                html += pd.renderPrivacyCommitment(commitment);
            });
            html += `</div>`;
        }
        
        html += '</div>';
        return html;
    }

    /**
     * Static fallback privacy content
     * @returns {string} HTML string
     * @private
     */
    _getStaticPrivacyContent() {
        const consent = JSON.parse(localStorage.getItem('vitai-boot-consent') || '{}');
        const consentTime = consent.timestamp ? new Date(consent.timestamp).toLocaleString() : 'Not recorded';
        const regLabels = { baseline: 'Baseline Privacy', gdpr: 'GDPR', ukgdpr: 'UK GDPR', hipaa: 'HIPAA', ccpa: 'CCPA' };
        const regLabel = regLabels[consent.regulation] || 'Baseline Privacy';
        
        return `<div class="privacy-content">
            <div class="privacy-header">
                <i class="fas fa-shield-alt"></i>
                <h5>Privacy Dashboard</h5>
            </div>
            
            <div class="privacy-section">
                <h6><i class="fas fa-check-circle"></i> Consent Status</h6>
                <div class="consent-status ${consent.accepted ? 'granted' : 'pending'}">
                    <span class="status-icon">${consent.accepted ? '✓' : '○'}</span>
                    <span class="status-text">${consent.accepted ? 'Consent Granted' : 'Pending'}</span>
                </div>
                ${consent.timestamp ? `<p class="consent-time">Granted: ${consentTime}</p>` : ''}
            </div>
            
            <div class="privacy-section">
                <h6><i class="fas fa-balance-scale"></i> Regulatory Framework</h6>
                <div class="regulation-badge" style="display: inline-block; padding: 4px 12px; background: var(--accent-primary); color: #fff; border-radius: 4px; font-weight: 600;">
                    ${regLabel}
                </div>
                <p class="privacy-note mt-2">Selected during initial consent.</p>
            </div>
            
            <div class="privacy-section consent-management" style="background: var(--bg-elevated); padding: 16px; border-radius: 8px; border: 1px solid var(--border-color);">
                <h6 style="margin-bottom: 12px;"><i class="fas fa-user-cog"></i> Consent Management</h6>
                <p style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 12px;">You have the right to modify or revoke your consent at any time.</p>
                
                <div style="margin-bottom: 12px;">
                    <label style="display: block; font-size: 0.8rem; color: var(--text-muted); margin-bottom: 6px;">Change Privacy Framework:</label>
                    <select id="privacy-regulation-select" style="width: 100%; padding: 8px 12px; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--text-primary); border-radius: 4px; font-size: 0.9rem;">
                        <option value="baseline" ${consent.regulation === 'baseline' ? 'selected' : ''}>Baseline Privacy Standards</option>
                        <option value="gdpr" ${consent.regulation === 'gdpr' ? 'selected' : ''}>GDPR - EU Data Protection</option>
                        <option value="ukgdpr" ${consent.regulation === 'ukgdpr' ? 'selected' : ''}>UK GDPR - UK Data Protection</option>
                        <option value="hipaa" ${consent.regulation === 'hipaa' ? 'selected' : ''}>HIPAA - US Healthcare Privacy</option>
                        <option value="ccpa" ${consent.regulation === 'ccpa' ? 'selected' : ''}>CCPA - California Consumer Privacy</option>
                    </select>
                </div>
                
                <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                    <button onclick="window.VITAI_OS.updateConsentRegulation()" class="btn btn-sm" style="background: var(--accent-primary); color: #000; padding: 8px 16px; border: none; border-radius: 4px; cursor: pointer;">
                        <i class="fas fa-save"></i> Update Framework
                    </button>
                    <button onclick="window.VITAI_OS.revokeConsent()" class="btn btn-sm" style="background: transparent; color: var(--accent-error); padding: 8px 16px; border: 1px solid var(--accent-error); border-radius: 4px; cursor: pointer;">
                        <i class="fas fa-times-circle"></i> Revoke Consent
                    </button>
                </div>
            </div>
            
            <div class="privacy-section">
                <h6><i class="fas fa-database"></i> Data Handling</h6>
                <ul class="privacy-list">
                    <li><i class="fas fa-check text-success"></i> No personal data collected</li>
                    <li><i class="fas fa-check text-success"></i> All processing runs locally</li>
                    <li><i class="fas fa-check text-success"></i> No tracking or analytics</li>
                    <li><i class="fas fa-check text-success"></i> API calls go direct to sources</li>
                </ul>
            </div>
            
            <div class="privacy-section">
                <h6><i class="fas fa-server"></i> Third-Party Services</h6>
                <ul class="privacy-list">
                    <li><i class="fas fa-newspaper"></i> PubMed, EuropePMC, OpenAlex (search)</li>
                    <li><i class="fas fa-brain"></i> Hugging Face (AI models, on-device)</li>
                    <li><i class="fas fa-code"></i> CDN resources (Font Awesome)</li>
                </ul>
            </div>
        </div>`;
    }
}

// Export singleton instance
const windowManager = new WindowManager();
export default windowManager;

// Also export class for testing
export { WindowManager };
