/**
 * ThemeController.js
 * Manages application theme (Light/Dark mode).
 */
export class ThemeController {
    constructor() {
        if (ThemeController.instance) {
            return ThemeController.instance;
        }
        ThemeController.instance = this;
        
        this.theme = 'light'; // Default
    }

    initialize() {
        // Check local storage first (user preference takes priority)
        const saved = localStorage.getItem('vitai-theme') || localStorage.getItem('vitai_theme');
        if (saved) {
            this.theme = saved;
        } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
            // Fall back to system preference
            this.theme = 'dark';
        }

        this.applyTheme(this.theme);
        
        // Listen for system changes
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
            if (!localStorage.getItem('vitai-theme') && !localStorage.getItem('vitai_theme')) {
                this.applyTheme(e.matches ? 'dark' : 'light');
            }
        });

        console.log('ThemeController initialized with theme:', this.theme);
    }

    toggleTheme() {
        this.theme = this.theme === 'light' ? 'dark' : 'light';
        this.applyTheme(this.theme);
        localStorage.setItem('vitai-theme', this.theme);
    }

    applyTheme(theme) {
        this.theme = theme;
        document.documentElement.setAttribute('data-theme', theme);
        
        if (theme === 'dark') {
            document.body.classList.add('dark-mode');
        } else {
            document.body.classList.remove('dark-mode');
        }
        
        // Update theme toggle icon
        this._updateThemeIcon(theme);
        
        // Update meta theme-color for mobile browsers
        this._updateMetaThemeColor(theme);
    }
    
    /**
     * Update the theme toggle button icon
     * @param {string} theme - 'light' or 'dark'
     */
    _updateThemeIcon(theme) {
        const icon = document.getElementById('theme-icon');
        if (icon) {
            icon.className = theme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
        }
    }
    
    /**
     * Update meta theme-color for mobile browser address bar
     * @param {string} theme - 'light' or 'dark'
     */
    _updateMetaThemeColor(theme) {
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) {
            meta.content = theme === 'dark' ? '#1a1b26' : '#e8e8e8';
        }
    }
}

export const themeController = new ThemeController();
window.themeController = themeController;
