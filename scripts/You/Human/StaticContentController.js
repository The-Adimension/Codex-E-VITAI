import { staticContent } from '../Synergy/StaticContent.js';

// Provides alternative name for API compatibility
/**
 * StaticContentController.js
 * Handles navigation to static content sections (About, Contact, etc.).
 */
export class StaticContentController {
    constructor() {
        if (StaticContentController.instance) {
            return StaticContentController.instance;
        }
        StaticContentController.instance = this;
        
        this.container = null;
    }

    initialize() {
        this.container = document.getElementById('vitai-content');
        this._attachListeners();
        this._attachMobileMenuListener();
        console.log('StaticContentController initialized');
    }

    _attachListeners() {
        // Find all elements with data-info-section attribute
        const infoButtons = document.querySelectorAll('[data-info-section]');
        infoButtons.forEach(btn => {
            const section = btn.getAttribute('data-info-section');
            if (section) {
                btn.addEventListener('click', (e) => {
                    e.preventDefault();
                    this.loadSection(section);
                });
            }
        });
    }

    _attachMobileMenuListener() {
        // Mobile menu toggle - now handled via tab navigation
        const mobileMenuBtn = document.getElementById('mobile-menu-toggle');
        if (mobileMenuBtn) {
            mobileMenuBtn.addEventListener('click', () => {
                // Toggle to search tab on mobile
                if (window.navigationManager) {
                    window.navigationManager.setActiveTab('search');
                }
            });
        }
    }

    loadSection(section) {
        if (this.container) {
            staticContent.render(section, this.container);
            window.navigationController?.showArticleDetail();
            
            // On mobile, close codex
            if (window.innerWidth < 768) {
                window.paneManager?.closePane('codex');
            }
        }
    }
}

export const staticContentController = new StaticContentController();
window.staticContentController = staticContentController;
