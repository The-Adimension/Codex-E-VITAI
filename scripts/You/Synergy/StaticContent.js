import logger from '../../Technology/Logger.js';

// Provides alternative name for API compatibility
/**
 * StaticContent.js
 * Renders static informational content (About, Contact, etc.).
 */
export class StaticContent {
    constructor() {
        if (StaticContent.instance) {
            return StaticContent.instance;
        }
        StaticContent.instance = this;
        
        this.contentMap = {
            'about': `
                <div class="p-4">
                    <h3>About VITAI</h3>
                    <p>VITAI is an advanced academic research assistant designed to help you navigate the vast ocean of scientific literature.</p>
                    <p>Version: 2.0.0 (Beta)</p>
                </div>
            `,
            'contact': `
                <div class="p-4">
                    <h3>Contact Us</h3>
                    <p>Email: support@vitai.research</p>
                </div>
            `,
            'acknowledgements': `
                <div class="p-4">
                    <h3>Acknowledgements</h3>
                    <p>Powered by EuropePMC, OpenAI, and Hugging Face.</p>
                </div>
            `,
            'dev-hub': `
                <div class="p-4">
                    <h3>Developer Hub</h3>
                    <p>Access API documentation and source code.</p>
                </div>
            `
        };
    }

    initialize() {
        const buttons = document.querySelectorAll('[data-action="load-info"]');
        buttons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const section = e.currentTarget.getAttribute('data-section');
                this.handleLoadInfo(section);
            });
        });
        logger.info('StaticContent initialized');
    }

    handleLoadInfo(section) {
        const container = document.getElementById('vitai-content');
        if (container) {
            this.render(section, container);
            window.navigationController?.showArticleDetail();
            
            // On mobile, switch to detail tab (handled by tab navigation)
            if (window.innerWidth < 768 && window.navigationManager) {
                window.navigationManager.setActiveTab('detail');
            }
        }
    }

    render(sectionId, container) {
        if (!container) return;
        
        const content = this.contentMap[sectionId];
        if (content) {
            container.innerHTML = content;
        } else {
            container.innerHTML = `<div class="p-4 text-danger">Content not found: ${sectionId}</div>`;
        }
    }
}

export const staticContent = new StaticContent();
window.staticContent = staticContent;
