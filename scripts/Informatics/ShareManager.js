/**
 * @file ShareManager.js
 * @description Generates social sharing links and handles native sharing.
 * @module Informatics/ShareManager
 */

import logger from '../Technology/Logger.js';

class ShareManager {
    /**
     * Share content via native API or fallback to URL generation.
     * @param {Object} content - { title, text, url }
     */
    async share(content) {
        if (navigator.share) {
            try {
                await navigator.share(content);
                logger.info('ShareManager: Shared successfully via native API.');
                return true;
            } catch (error) {
                if (error.name !== 'AbortError') {
                    logger.error('ShareManager: Native share failed', error);
                }
            }
        }
        
        // Fallback: Just log for now, or return false to trigger UI fallback
        return false;
    }

    /**
     * Generate a Twitter/X share link.
     * @param {string} text 
     * @param {string} url 
     */
    getTwitterLink(text, url) {
        return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
    }

    /**
     * Generate a LinkedIn share link.
     * @param {string} url 
     */
    getLinkedInLink(url) {
        return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;
    }

    /**
     * Generate a Mailto link.
     * @param {string} subject 
     * @param {string} body 
     */
    getEmailLink(subject, body) {
        return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    }

    /**
     * Get current article context for sharing
     * @returns {Object} Article context or default values
     */
    _getShareContext() {
        const currentArticle = window.VITAI?.repository?.getCurrentArticle?.();
        if (currentArticle) {
            return {
                title: currentArticle.title || 'VITAI Article',
                text: `Check out this research: ${currentArticle.title}`,
                url: currentArticle.doi ? `https://doi.org/${currentArticle.doi}` : window.location.href
            };
        }
        return {
            title: 'VITAI Research',
            text: 'Check out VITAI - AI-powered medical literature search',
            url: window.location.href
        };
    }

    /**
     * Share to Twitter/X
     */
    shareToTwitter() {
        const ctx = this._getShareContext();
        const link = this.getTwitterLink(ctx.text, ctx.url);
        window.open(link, '_blank', 'width=600,height=400');
        logger.info('ShareManager: Opened Twitter share dialog');
    }

    /**
     * Share to LinkedIn
     */
    shareToLinkedIn() {
        const ctx = this._getShareContext();
        const link = this.getLinkedInLink(ctx.url);
        window.open(link, '_blank', 'width=600,height=600');
        logger.info('ShareManager: Opened LinkedIn share dialog');
    }

    /**
     * Share via Email
     */
    shareViaEmail() {
        const ctx = this._getShareContext();
        const link = this.getEmailLink(ctx.title, `${ctx.text}\n\n${ctx.url}`);
        window.location.href = link;
        logger.info('ShareManager: Opened email client');
    }
}

// Export as Singleton
const shareManager = new ShareManager();
window.shareManager = shareManager;
export default shareManager;
