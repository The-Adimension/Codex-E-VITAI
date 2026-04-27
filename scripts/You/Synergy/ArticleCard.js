import { badgeRegistry } from '../../Informatics/BadgeRegistry.js';
import repository from '../../Data/Repository.js';
import fullTextService from '../../Data/FullTextService.js';
import citationsService from '../../Data/CitationsService.js';
import logger from '../../Technology/Logger.js';
import { summaryMethodBadge } from '../Human/SummaryMethodBadge.js';
import { summaryMethodSelector } from '../Human/SummaryMethodSelector.js';
import templateEngine, { abstractExtractor, templateExtractor } from '../../Informatics/TemplateEngine.js';
import { safeguards } from '../../Ethics/Governance.js';
import { NO_ABSTRACT_SENTINEL } from '../../Data/Schema.js';

/**
 * Reusable X/Twitter icon SVG path (avoids duplication)
 * @constant {string}
 */
const X_TWITTER_SVG_PATH = 'M714.163 519.284L1160.89 0H1055.03L667.137 450.887L357.328 0H0L468.492 681.821L0 1226.37H105.866L515.491 750.218L842.672 1226.37H1200L714.137 519.284H714.163ZM569.165 687.828L521.697 619.934L144.011 79.6944H306.615L611.412 515.685L658.88 583.579L1055.08 1150.3H892.476L569.165 687.854V687.828Z';

/**
 * Generate X/Twitter SVG icon HTML
 * @param {number} size - Icon size in pixels
 * @param {string} fill - Fill color (default: 'currentColor')
 * @returns {string} SVG HTML string
 */
const getXTwitterIcon = (size = 12, fill = 'currentColor') => 
    `<svg width="${size}" height="${size}" viewBox="0 0 1200 1227" fill="${fill}"><path d="${X_TWITTER_SVG_PATH}"/></svg>`;

/**
 * ArticleCard.js
 * Renders individual article cards for list view and detail view.
 * Includes full-text loading, citations, and AI abstract summarization.
 */
export class ArticleCard {
    constructor() {
        if (ArticleCard.instance) {
            return ArticleCard.instance;
        }
        ArticleCard.instance = this;
        this.displayOptions = [];
        this.currentArticle = null;
        this.selectedArticles = new Set(); // Track selected article IDs for export
    }

    /**
     * Toggle article selection state
     * @param {string} id - Article ID
     * @param {boolean} selected - Selection state
     */
    toggleSelection(id, selected) {
        const card = document.querySelector(`.article-card[data-id="${id}"]`);
        if (selected) {
            this.selectedArticles.add(id);
            card?.classList.add('selected');
        } else {
            this.selectedArticles.delete(id);
            card?.classList.remove('selected');
        }
        // Emit custom event for export system
        window.dispatchEvent(new CustomEvent('articleSelectionChanged', {
            detail: { selectedCount: this.selectedArticles.size, selectedIds: [...this.selectedArticles] }
        }));
        logger.debug(`Article selection changed: ${this.selectedArticles.size} selected`);
    }

    /**
     * Get all selected articles
     * @returns {Set<string>} Set of selected article IDs
     */
    getSelectedArticles() {
        return this.selectedArticles;
    }

    /**
     * Select all currently visible articles
     */
    selectAll() {
        document.querySelectorAll('.article-card .card-checkbox').forEach(cb => {
            cb.checked = true;
            const id = cb.dataset.articleId;
            if (id) this.selectedArticles.add(id);
        });
        document.querySelectorAll('.article-card').forEach(card => card.classList.add('selected'));
        window.dispatchEvent(new CustomEvent('articleSelectionChanged', {
            detail: { selectedCount: this.selectedArticles.size, selectedIds: [...this.selectedArticles] }
        }));
    }

    /**
     * Clear all selections
     */
    clearSelection() {
        document.querySelectorAll('.article-card .card-checkbox').forEach(cb => cb.checked = false);
        document.querySelectorAll('.article-card').forEach(card => card.classList.remove('selected'));
        this.selectedArticles.clear();
        window.dispatchEvent(new CustomEvent('articleSelectionChanged', {
            detail: { selectedCount: 0, selectedIds: [] }
        }));
    }

    /**
     * Create skeleton card HTML for loading state.
     * @returns {string} HTML string for a skeleton card.
     */
    createSkeletonCardHTML() {
        return `
            <div class="card article-card skeleton-card" aria-hidden="true">
                <div class="card-body">
                    <div class="article-card-badges mb-2">
                        <span class="skeleton" style="width: 40px; height: 20px; display: inline-block;"></span>
                        <span class="skeleton" style="width: 50px; height: 20px; display: inline-block;"></span>
                    </div>
                    <div class="skeleton skeleton-title" style="width: 90%; height: 1.2em; margin-bottom: 0.5rem;"></div>
                    <div class="skeleton skeleton-title" style="width: 70%; height: 1.2em; margin-bottom: 0.75rem;"></div>
                    <div class="skeleton skeleton-text" style="width: 60%; height: 0.9em; margin-bottom: 0.5rem;"></div>
                    <div class="skeleton skeleton-text" style="width: 80%; height: 0.85em;"></div>
                </div>
            </div>
        `;
    }

    /**
     * Render skeleton loading cards.
     * @param {HTMLElement} container - The container to render into.
     * @param {number} count - Number of skeleton cards to show.
     */
    renderSkeletonList(container, count = 5) {
        if (!container) return;
        container.innerHTML = Array(count).fill(this.createSkeletonCardHTML()).join('');
    }

    /**
     * Create HTML string for an article card (list view).
     * Optimized for vertical space: shows first author et al., journal, year, OA status, article type.
     * @param {Object} article - The article data object.
     * @returns {Promise<string>} HTML string.
     */
    async createCardHTML(article) {
        const id = article.id || article.doi || Math.random().toString(36).substr(2, 9);
        const title = article.title || 'Untitled';
        const year = article.pubYear || article.year || 'n.d.';
        const journal = article.journalTitle || article.source || '';
        const isOpenAccess = article.isOpenAccess;
        const articleType = article.pubTypeList?.[0] || article.pubType || '';
        const pmcid = article.metrics?.pmcid;
        const citations = article.citations || 0;
        const hasPMCID = pmcid && pmcid !== 'N/A';
        
        // First author last name + et al.
        const authorList = article.authorList || [];
        let authorDisplay = 'Unknown';
        if (authorList.length > 0) {
            const firstAuthor = authorList[0].lastName || authorList[0].fullName?.split(' ').pop() || 'Unknown';
            authorDisplay = authorList.length > 1 ? `${firstAuthor} et al.` : firstAuthor;
        } else if (article.authorString) {
            const firstAuthorMatch = article.authorString.split(',')[0].trim();
            const lastName = firstAuthorMatch.split(' ').pop();
            authorDisplay = article.authorString.includes(',') ? `${lastName} et al.` : lastName;
        }

        const data = {
            id,
            title,
            titleEscaped: title.replace(/"/g, '&quot;'),
            year,
            journal,
            isOpenAccess,
            articleType,
            articleTypeFormatted: this._formatArticleType(articleType),
            hasPMCID,
            citations,
            hasCitations: citations > 0,
            authorDisplay
        };

        return templateEngine.render('TemplateArticleCard', data, 'card');
    }

    // _formatArticleType is defined below with comprehensive type mapping

    /**
     * Create full detail HTML for an article.
     * USER-FIRST layout: prioritizes scannable info & AI features
     * @param {Object} article - The full article data object.
     * @returns {string} HTML string.
     */
    async createDetailHTML(article) {
        const pmid = article.metrics?.pmid || 'N/A';
        const pmcid = article.metrics?.pmcid || 'N/A';
        const doi = article.doi || '';
        const doiUrl = doi ? `https://doi.org/${doi}` : '#';
        const title = article.title || 'Untitled';
        const abstract = article.abstract || NO_ABSTRACT_SENTINEL;
        const isOpenAccess = article.isOpenAccess;
        const pubYear = article.pubYear || article.year || '';
        const articleType = article.pubTypeList?.[0] || article.pubType || '';
        
        const journalInfo = article.journalInfo || {};
        const journal = journalInfo.journal || article.journalTitle || 'N/A';
        
        const keywords = article.keywords || [];
        const pdfUrl = article.pdfUrl || '#';
        
        const authorList = article.authorList || [];
        
        const firstAuthorLastName = authorList.length > 0 
            ? (authorList[0].lastName || 'Unknown')
            : (article.authors?.[0]?.split(' ').pop() || 'Unknown');
        
        const socialPost = this._generateSocialMediaPost(title, firstAuthorLastName, keywords, journal);
        const hasPMCID = pmcid && pmcid !== 'N/A';

        // Build journal line
        const journalName = journal || 'Unknown Journal';
        const journalSearchUrl = journalName && journalName !== 'Unknown Journal' ? `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(journalName)}[Journal]` : null;
        const citationsCount = article.citations || 0;

        // Render components using templates
        const authorBadgesHTML = await this._renderAuthorBadges(authorList);
        const aiBarHTML = await this._renderAIBar(pmid, hasPMCID);
        const socialShareHTML = await this._renderSocialShare(socialPost, doiUrl, title, pmid, firstAuthorLastName);
        const keywordsHTML = this._renderKeywords(keywords, pmid);

        const data = {
            pmid,
            pmcid,
            doi,
            doiUrl,
            title,
            titleEscaped: title.replace(/"/g, '&quot;'),
            titleEncoded: encodeURIComponent(title),
            abstract,
            isOpenAccess,
            pubYear,
            articleType,
            articleTypeFormatted: this._formatArticleType(articleType),
            journalName,
            journalSearchUrl,
            hasPMCID,
            hasPdfUrl: pdfUrl !== '#',
            pdfUrl,
            hasCitations: citationsCount > 0,
            citations: citationsCount,
            authorBadgesHTML,
            aiBarHTML,
            socialShareHTML,
            hasKeywords: keywords.length > 0,
            keywordsHTML,
            shareUrl: doi ? doiUrl : `https://europepmc.org/article/MED/${pmid}`,
            emailBody: encodeURIComponent(`Check out this article: ${title}\n\n${doi ? doiUrl : `https://europepmc.org/article/MED/${pmid}`}`),
            firstAuthorLastName
        };

        return templateEngine.render('TemplateArticleCard', data, 'detail');
    }

    async _renderAuthorBadges(authorList) {
        if (!authorList || authorList.length === 0) {
            return '<span class="text-muted small">Unknown Authors</span>';
        }

        const badgePromises = authorList.map(author => {
            const firstName = author.firstName || '';
            const lastName = author.lastName || '';
            const fullName = (firstName + ' ' + lastName).trim() || 'Unknown';
            
            const data = {
                fullName,
                pubmedSearchUrl: `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(fullName + '[Author]')}`,
                googleScholarUrl: `https://scholar.google.com/scholar?hl=en&q=${encodeURIComponent('"' + fullName + '"')}`,
                europePmcUrl: `https://europepmc.org/search?query=${encodeURIComponent('AUTH:"' + fullName + '"')}`,
                researchGateUrl: `https://www.researchgate.net/search/researcher?q=${encodeURIComponent(fullName)}`,
                linkedinUrl: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(fullName)}`,
                twitterUrl: `https://twitter.com/search?q=${encodeURIComponent(fullName)}`,
                xTwitterIcon: getXTwitterIcon(10)
            };
            
            return templateEngine.render('TemplateArticleCard', data, 'author-chip');
        });

        const badges = await Promise.all(badgePromises);
        return badges.join('');
    }

    async _renderAIBar(pmid, hasPMCID) {
        const aiReady = window.VITAI?.lifecycleManager?.isModelReady || false;
        const aiState = window.VITAI?.lifecycleManager?.state || 'IDLE';
        const aiModelName = window.VITAI?.lifecycleManager?.currentModelConfig?.name || null;
        summaryMethodSelector.setAIAvailable(aiReady);
        
        const statusConfig = this._getAIStatusConfig(aiState, aiModelName);
        const needsModelLoad = aiState === 'IDLE' || aiState === 'INITIALIZED';
        const isLoading = aiState === 'LOADING_MODEL' || aiState === 'INITIALIZING';
        const statusClass = aiReady ? 'status-ready' : isLoading ? 'status-loading' : 'status-idle';

        const data = {
            pmid,
            statusClass,
            statusLabel: statusConfig.label,
            methodSelectorHTML: summaryMethodSelector.renderCompact(`method-selector-${pmid}`),
            needsModelLoad,
            isLoading
        };

        return templateEngine.render('TemplateArticleCard', data, 'ai-bar');
    }

    async _renderSocialShare(socialPost, doiUrl, title, pmid, firstAuthorLastName) {
        const charCount = socialPost.length;
        const charWarningClass = charCount > 280 ? 'text-danger' : charCount > 250 ? 'text-warning' : 'text-success';
        const shareUrl = doiUrl || `https://europepmc.org/article/MED/${pmid}`;
        const encodedText = encodeURIComponent(socialPost);
        const encodedUrl = encodeURIComponent(shareUrl);
        const encodedTitle = encodeURIComponent(title);

        const data = {
            pmid,
            doiUrl,
            titleEscaped: title.replace(/"/g, '&quot;'),
            titleEncoded: encodeURIComponent(title),
            firstAuthorLastName,
            socialPost,
            charCount,
            charWarningClass,
            emailBody: encodeURIComponent(`Check out this article: ${title}\n\n${shareUrl}`),
            twitterShareUrl: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
            linkedinShareUrl: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
            facebookShareUrl: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedText}`,
            redditShareUrl: `https://www.reddit.com/submit?url=${encodedUrl}&title=${encodedTitle}`,
            xTwitterIconWhite: getXTwitterIcon(12, 'white')
        };

        return templateEngine.render('TemplateArticleCard', data, 'social-share');
    }

    _renderKeywords(keywords, pmid) {
        if (!keywords || keywords.length === 0) return '';
        
        const visibleKeywords = keywords.slice(0, 10).map(kw => 
            `<a href="https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(kw)}" target="_blank" rel="noopener" class="keyword-tag" title="Search PubMed for '${kw}'">${kw}</a>`
        ).join('');
        
        let hiddenKeywords = '';
        let toggleBtn = '';
        
        if (keywords.length > 10) {
            hiddenKeywords = `
            <span class="keywords-hidden" id="keywords-hidden-${pmid}" style="display: none;">
                ${keywords.slice(10).map(kw => `<a href="https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(kw)}" target="_blank" rel="noopener" class="keyword-tag" title="Search PubMed for '${kw}'">${kw}</a>`).join('')}
            </span>`;
            
            toggleBtn = `
            <button class="keyword-tag keyword-more" id="keywords-toggle-${pmid}" onclick="window.articleCard.toggleKeywords('${pmid}', ${keywords.length - 10})" title="Show all keywords">
                +${keywords.length - 10} more
            </button>`;
        }
        
        return visibleKeywords + hiddenKeywords + toggleBtn;
    }





    /**
     * Regenerate social media post with a new random template.
     */
    regenerateSocialPost(pmid) {
        const container = document.querySelector(`.social-sharing[data-pmid="${pmid}"]`);
        if (!container) return;
        
        const title = container.dataset.title;
        const doiUrl = container.dataset.doi;
        const firstAuthorLastName = container.dataset.author;
        
        // Generate new post
        const newPost = this._generateSocialMediaPost(title, firstAuthorLastName);
        
        // Update text
        const textEl = document.getElementById(`social-post-text-${pmid}`);
        if (textEl) {
            textEl.textContent = newPost;
        }
        
        // Update character count
        const countEl = document.getElementById(`char-count-${pmid}`);
        if (countEl) {
            countEl.textContent = newPost.length;
            const countWrapper = countEl.parentElement;
            countWrapper.classList.remove('text-danger', 'text-warning', 'text-success');
            if (newPost.length > 280) {
                countWrapper.classList.add('text-danger');
            } else if (newPost.length > 250) {
                countWrapper.classList.add('text-warning');
            } else {
                countWrapper.classList.add('text-success');
            }
        }
        
        // Update share button URLs
        this._updateShareUrls(pmid, newPost, doiUrl, title);
        
        // Show feedback
        window.toastNotification?.show('New post generated!', 'success');
    }

    /**
     * Copy social post to clipboard.
     */
    copySocialPost(pmid) {
        const textEl = document.getElementById(`social-post-text-${pmid}`);
        if (textEl) {
            navigator.clipboard.writeText(textEl.textContent);
            window.toastNotification?.show('Copied to clipboard!', 'success');
        }
    }

    /**
     * Update share button URLs after regenerating post.
     * @private
     */
    _updateShareUrls(pmid, newPost, doiUrl, title) {
        const twitterBtn = document.getElementById(`twitter-btn-${pmid}`);
        const linkedinBtn = document.getElementById(`linkedin-btn-${pmid}`);
        const facebookBtn = document.getElementById(`facebook-btn-${pmid}`);
        const redditBtn = document.getElementById(`reddit-btn-${pmid}`);
        
        if (twitterBtn) twitterBtn.href = this._generateShareUrl('twitter', newPost, doiUrl, title);
        if (linkedinBtn) linkedinBtn.href = this._generateShareUrl('linkedin', newPost, doiUrl, title);
        if (facebookBtn) facebookBtn.href = this._generateShareUrl('facebook', newPost, doiUrl, title);
        if (redditBtn) redditBtn.href = this._generateShareUrl('reddit', newPost, doiUrl, title);
    }



    /**
     * Generate a social media post template.
     * Uses diverse templates with first author last name for engagement.
     * @private
     */
    _generateSocialMediaPost(title, firstAuthorLastName, keywords = [], journal = '') {
        // Strip HTML tags
        const cleanTitle = title.replace(/<[^>]*>/g, '');
        // Shorten title if too long (keep readable on social media)
        const shortTitle = cleanTitle.length > 120 ? cleanTitle.substring(0, 117) + '...' : cleanTitle;
        
        // Generate dynamic hashtags from keywords
        const dynamicHashtags = this._generateHashtagsFromKeywords(keywords, cleanTitle, journal);
        const hashtagString = dynamicHashtags.join(' ');
        
        // Diverse templates with dynamic hashtags
        const templates = [
            // Informative templates
            `📚 New research: "${shortTitle}" by ${firstAuthorLastName} et al. ${hashtagString}`,
            `🔬 Interesting study: "${shortTitle}" by ${firstAuthorLastName} et al. Worth reading! ${hashtagString}`,
            `📖 Latest findings: "${shortTitle}" by ${firstAuthorLastName} et al. ${hashtagString}`,
            `🎯 Key study alert: "${shortTitle}" by ${firstAuthorLastName} et al. ${hashtagString}`,
            `📊 Research spotlight: "${shortTitle}" by ${firstAuthorLastName} et al. ${hashtagString}`,
            
            // Engaging templates
            `What do you think about "${shortTitle}" by ${firstAuthorLastName} et al.? Share your thoughts! ${hashtagString}`,
            `Have you read "${shortTitle}" by ${firstAuthorLastName} et al.? Interesting implications! ${hashtagString}`,
            `Discussing "${shortTitle}" by ${firstAuthorLastName} et al. - what's your take? ${hashtagString}`,
            `Food for thought: "${shortTitle}" by ${firstAuthorLastName} et al. ${hashtagString}`,
            
            // Impact-focused templates
            `🌟 Must-read: "${shortTitle}" by ${firstAuthorLastName} et al. Advancing our understanding! ${hashtagString}`,
            `💡 Innovative research: "${shortTitle}" by ${firstAuthorLastName} et al. ${hashtagString}`,
            `🔑 Key findings from ${firstAuthorLastName} et al.: "${shortTitle}" ${hashtagString}`,
            `📈 Significant contribution: "${shortTitle}" by ${firstAuthorLastName} et al. ${hashtagString}`,
            
            // Short & punchy templates (Twitter-optimized)
            `New from ${firstAuthorLastName} et al.: "${shortTitle}" ${hashtagString}`,
            `Check out: "${shortTitle}" by ${firstAuthorLastName} et al. ${hashtagString}`,
            `📌 "${shortTitle}" - ${firstAuthorLastName} et al. ${hashtagString}`,
            `Worth reading: ${firstAuthorLastName} et al. on "${shortTitle}" ${hashtagString}`,
            
            // Call-to-action templates
            `Read & share: "${shortTitle}" by ${firstAuthorLastName} et al. ${hashtagString}`,
            `Explore the findings: "${shortTitle}" by ${firstAuthorLastName} et al. ${hashtagString}`,
            `Dive into: "${shortTitle}" by ${firstAuthorLastName} et al. ${hashtagString}`,
            
            // Professional templates
            `New publication: "${shortTitle}" by ${firstAuthorLastName} et al. ${hashtagString}`,
            `Research update: "${shortTitle}" from ${firstAuthorLastName} et al. ${hashtagString}`,
            `Just published: "${shortTitle}" by ${firstAuthorLastName} et al. ${hashtagString}`,
            
            // Conversation starters
            `"${shortTitle}" by ${firstAuthorLastName} et al. raises important questions. Thoughts? ${hashtagString}`,
            `Intriguing findings in "${shortTitle}" by ${firstAuthorLastName} et al. Let's discuss! ${hashtagString}`,
            `"${shortTitle}" - great work by ${firstAuthorLastName} et al. What are the implications? ${hashtagString}`,
            
            // Educational focus
            `📝 For your reading list: "${shortTitle}" by ${firstAuthorLastName} et al. ${hashtagString}`,
            `🎓 Learning opportunity: "${shortTitle}" by ${firstAuthorLastName} et al. ${hashtagString}`,
            `Add to your knowledge: "${shortTitle}" by ${firstAuthorLastName} et al. ${hashtagString}`,
            
            // Enthusiasm templates
            `Excited about this research: "${shortTitle}" by ${firstAuthorLastName} et al.! ${hashtagString}`,
            `Great work by ${firstAuthorLastName} et al. on "${shortTitle}"! ${hashtagString}`,
            `Impressive study: "${shortTitle}" by ${firstAuthorLastName} et al. 👏 ${hashtagString}`
        ];
        
        return templates[Math.floor(Math.random() * templates.length)];
    }

    /**
     * Generate dynamic hashtags from article keywords, title, and journal.
     * @private
     * @param {string[]} keywords - Article keywords array
     * @param {string} title - Article title
     * @param {string} journal - Journal name
     * @returns {string[]} Array of hashtags
     */
    _generateHashtagsFromKeywords(keywords = [], title = '', journal = '') {
        const hashtags = new Set();
        
        // Medical field mappings for common terms
        const fieldMappings = {
            // Cardiology
            'heart': '#Cardiology', 'cardiac': '#Cardiology', 'cardiovascular': '#Cardiology',
            'myocardial': '#Cardiology', 'atrial': '#Cardiology', 'ventricular': '#Cardiology',
            'arrhythmia': '#Cardiology', 'hypertension': '#Cardiology', 'coronary': '#Cardiology',
            // Oncology
            'cancer': '#Oncology', 'tumor': '#Oncology', 'tumour': '#Oncology', 'carcinoma': '#Oncology',
            'metastasis': '#Oncology', 'chemotherapy': '#Oncology', 'neoplasm': '#Oncology',
            // Neurology
            'brain': '#Neurology', 'neural': '#Neurology', 'neuron': '#Neurology', 'stroke': '#Neurology',
            'alzheimer': '#Neurology', 'parkinson': '#Neurology', 'dementia': '#Neurology',
            'cognitive': '#Neurology', 'neurological': '#Neurology',
            // Immunology
            'immune': '#Immunology', 'antibody': '#Immunology', 'immunotherapy': '#Immunology',
            'inflammation': '#Immunology', 'cytokine': '#Immunology', 'autoimmune': '#Immunology',
            // Infectious Disease
            'infection': '#InfectiousDisease', 'virus': '#Virology', 'viral': '#Virology',
            'bacteria': '#Microbiology', 'bacterial': '#Microbiology', 'covid': '#COVID19',
            'sars-cov': '#COVID19', 'pandemic': '#PublicHealth', 'vaccine': '#Vaccines',
            // Genetics
            'gene': '#Genetics', 'genetic': '#Genetics', 'genome': '#Genomics', 'dna': '#Genetics',
            'rna': '#Genetics', 'mutation': '#Genetics', 'crispr': '#GeneEditing',
            // Diabetes & Metabolism
            'diabetes': '#Diabetes', 'insulin': '#Diabetes', 'glucose': '#Metabolism',
            'metabolic': '#Metabolism', 'obesity': '#Obesity',
            // Respiratory
            'lung': '#Pulmonology', 'pulmonary': '#Pulmonology', 'respiratory': '#Pulmonology',
            'asthma': '#Pulmonology', 'copd': '#Pulmonology',
            // Surgery
            'surgery': '#Surgery', 'surgical': '#Surgery', 'transplant': '#Transplant',
            // Mental Health
            'depression': '#MentalHealth', 'anxiety': '#MentalHealth', 'psychiatric': '#Psychiatry',
            'mental': '#MentalHealth', 'psychology': '#Psychology',
            // Pediatrics
            'pediatric': '#Pediatrics', 'child': '#Pediatrics', 'neonatal': '#Neonatology',
            // Women's Health
            'pregnancy': '#WomensHealth', 'maternal': '#MaternalHealth', 'obstetric': '#OBGYN',
            // Clinical trials
            'randomized': '#ClinicalTrial', 'trial': '#ClinicalTrial', 'rct': '#ClinicalTrial',
            // AI/ML in medicine
            'machine learning': '#AIinMedicine', 'artificial intelligence': '#AIinMedicine',
            'deep learning': '#AIinMedicine', 'ai': '#AIinMedicine'
        };
        
        // Process keywords into hashtags
        if (keywords && keywords.length > 0) {
            keywords.slice(0, 5).forEach(keyword => {
                // Clean and convert keyword to hashtag
                const cleanKeyword = keyword
                    .replace(/[^a-zA-Z0-9\s]/g, '') // Remove special chars
                    .trim();
                
                if (cleanKeyword.length > 2 && cleanKeyword.length < 30) {
                    // Convert to PascalCase hashtag
                    const hashtag = '#' + cleanKeyword
                        .split(/\s+/)
                        .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
                        .join('');
                    hashtags.add(hashtag);
                }
            });
        }
        
        // Check title and keywords for field-specific hashtags
        const searchText = `${title} ${keywords.join(' ')}`.toLowerCase();
        for (const [term, fieldHashtag] of Object.entries(fieldMappings)) {
            if (searchText.includes(term)) {
                hashtags.add(fieldHashtag);
                break; // Only add one field hashtag to avoid clutter
            }
        }
        
        // Add research community hashtag
        hashtags.add('#MedTwitter');
        
        // Convert to array and limit to 5 hashtags total for readability
        const hashtagArray = Array.from(hashtags).slice(0, 5);
        
        // If no meaningful hashtags were generated, add defaults
        if (hashtagArray.length < 2) {
            hashtagArray.push('#Research', '#OpenScience');
        }
        
        return hashtagArray;
    }

    /**
     * Generate social share URL.
     * @private
     */
    _generateShareUrl(platform, text, url, title) {
        const encodedText = encodeURIComponent(text);
        const encodedUrl = encodeURIComponent(url);
        const encodedTitle = encodeURIComponent(title);
        
        switch (platform) {
            case 'twitter':
                return `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`;
            case 'linkedin':
                return `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`;
            case 'facebook':
                return `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedText}`;
            case 'reddit':
                return `https://www.reddit.com/submit?url=${encodedUrl}&title=${encodedTitle}`;
            default:
                return '#';
        }
    }

    // Section: DYNAMIC LOADING METHODS
    /**
     * Load full text content for an article.
     */
    async loadFullText(pmcid, pmid) {
        const container = document.getElementById(`fulltext-content-${pmid}`);
        if (!container || container.dataset.loaded === 'true') return;
        
        try {
            const xmlDoc = await fullTextService.fetchFullText(pmcid);
            if (xmlDoc) {
                const sections = fullTextService.extractSections(xmlDoc);
                if (sections.length > 0) {
                    container.innerHTML = sections.map(sec => `
                        <div class="fulltext-section mb-4">
                            <h6 class="fw-bold">${sec.title}</h6>
                            <p class="small text-muted">~${sec.wordCount} words</p>
                            <div class="section-content">${sec.content.substring(0, 500)}${sec.content.length > 500 ? '...' : ''}</div>
                        </div>
                    `).join('');
                } else {
                    container.innerHTML = '<p class="text-muted">Full text structure not available.</p>';
                }
            } else {
                container.innerHTML = '<p class="text-muted">Full text not available for this article.</p>';
            }
            container.dataset.loaded = 'true';
        } catch (error) {
            logger.error('Failed to load full text', error);
            container.innerHTML = `
                <div class="error-state d-flex align-items-center gap-2 py-2">
                    <i class="fas fa-exclamation-circle text-danger"></i>
                    <span class="text-danger">Failed to load full text</span>
                    <button class="btn btn-sm btn-outline-danger ms-2" onclick="window.articleCard.retryLoadFullText('${pmcid}', '${pmid}')">
                        <i class="fas fa-redo me-1"></i>Retry
                    </button>
                </div>
            `;
        }
    }

    /**
     * Retry loading full text after error
     * @param {string} pmcid - PMC ID
     * @param {string} pmid - PubMed ID
     */
    retryLoadFullText(pmcid, pmid) {
        const container = document.getElementById(`fulltext-content-${pmid}`);
        if (container) {
            container.dataset.loaded = 'false';
            container.innerHTML = '<div class="loading-placeholder"><i class="fas fa-spinner fa-spin"></i>Loading full text...</div>';
            this.loadFullText(pmcid, pmid);
        }
    }

    /**
     * Load conclusions for an article.
     */
    async loadConclusions(pmcid, pmid) {
        const container = document.getElementById(`conclusions-content-${pmid}`);
        if (!container || container.dataset.loaded === 'true') return;
        
        try {
            const xmlDoc = await fullTextService.fetchFullText(pmcid);
            if (xmlDoc) {
                const conclusions = fullTextService.extractConclusions(xmlDoc);
                if (conclusions) {
                    container.innerHTML = `<div class="conclusions-content">${conclusions}</div>`;
                } else {
                    container.innerHTML = '<p class="text-muted">No conclusions section found in this article.</p>';
                }
            } else {
                container.innerHTML = '<p class="text-muted">Conclusions not available for this article.</p>';
            }
            container.dataset.loaded = 'true';
        } catch (error) {
            logger.error('Failed to load conclusions', error);
            container.innerHTML = `
                <div class="error-state d-flex align-items-center gap-2 py-2">
                    <i class="fas fa-exclamation-circle text-danger"></i>
                    <span class="text-danger">Failed to load conclusions</span>
                    <button class="btn btn-sm btn-outline-danger ms-2" onclick="window.articleCard.retryLoadConclusions('${pmcid}', '${pmid}')">
                        <i class="fas fa-redo me-1"></i>Retry
                    </button>
                </div>
            `;
        }
    }

    /**
     * Retry loading conclusions after error
     * @param {string} pmcid - PMC ID
     * @param {string} pmid - PubMed ID
     */
    retryLoadConclusions(pmcid, pmid) {
        const container = document.getElementById(`conclusions-content-${pmid}`);
        if (container) {
            container.dataset.loaded = 'false';
            container.innerHTML = '<div class="loading-placeholder"><i class="fas fa-spinner fa-spin"></i>Loading conclusions...</div>';
            this.loadConclusions(pmcid, pmid);
        }
    }

    /**
     * Load citations for an article.
     */
    async loadCitations(pmid) {
        const container = document.getElementById(`citations-content-${pmid}`);
        if (!container || container.dataset.loaded === 'true') return;
        
        try {
            const data = await citationsService.fetchCitations(pmid);
            container.innerHTML = citationsService.generateCitationsHTML(data.citations, data.totalCount);
            container.dataset.loaded = 'true';
        } catch (error) {
            logger.error('Failed to load citations', error);
            container.innerHTML = `
                <div class="error-state d-flex align-items-center gap-2 py-2">
                    <i class="fas fa-exclamation-circle text-danger"></i>
                    <span class="text-danger">Failed to load citations</span>
                    <button class="btn btn-sm btn-outline-danger ms-2" onclick="window.articleCard.retryLoadCitations('${pmid}')">
                        <i class="fas fa-redo me-1"></i>Retry
                    </button>
                </div>
            `;
        }
    }

    /**
     * Retry loading citations after error
     * @param {string} pmid - PubMed ID
     */
    retryLoadCitations(pmid) {
        const container = document.getElementById(`citations-content-${pmid}`);
        if (container) {
            container.dataset.loaded = 'false';
            container.innerHTML = '<div class="loading-placeholder"><i class="fas fa-spinner fa-spin"></i>Loading citations...</div>';
            this.loadCitations(pmid);
        }
    }

    /**
     * Toggle keywords visibility (show/hide additional keywords)
     * @param {string} pmid - Article PMID
     * @param {number} hiddenCount - Number of hidden keywords
     */
    toggleKeywords(pmid, hiddenCount) {
        const hiddenSpan = document.getElementById(`keywords-hidden-${pmid}`);
        const toggleBtn = document.getElementById(`keywords-toggle-${pmid}`);
        
        if (!hiddenSpan || !toggleBtn) return;
        
        const isHidden = hiddenSpan.style.display === 'none';
        
        if (isHidden) {
            hiddenSpan.style.display = 'inline';
            toggleBtn.textContent = 'Show less';
            toggleBtn.title = 'Hide additional keywords';
        } else {
            hiddenSpan.style.display = 'none';
            toggleBtn.textContent = `+${hiddenCount} more`;
            toggleBtn.title = 'Show all keywords';
        }
    }

    // Section: AI SUMMARY METHODS
    /**
     * Summarize the article abstract using the selected method.
     * Supports multiple summarization strategies with transparent labeling.
     */
    async summarizeAbstract(pmid) {
        const resultContainer = document.getElementById(`ai-summary-result-${pmid}`);
        const summarizeBtn = document.getElementById(`summarize-btn-${pmid}`);
        const methodSelector = document.getElementById(`method-selector-${pmid}`);
        const statusBar = document.getElementById(`ai-status-${pmid}`);
        
        if (!resultContainer || !summarizeBtn) return;
        
        // Get the article
        const article = this.currentArticle;
        if (!article) {
            this._showSummaryResult(pmid, 'Article data not available.', 'error', null);
            return;
        }
        
        // Check for abstract.
        // SAFETY: Medical research tool. We DO NOT silently fall back to other
        // text sources (full-text body, title, etc.) when the abstract is
        // missing — a summarizer fed a methods/results section instead of an
        // abstract may misrepresent the study. Surface an honest, actionable
        // panel and let the clinician read the source material directly.
        if (!article.abstract || article.abstract === NO_ABSTRACT_SENTINEL) {
            this._showNoAbstractPanel(pmid, article);
            return;
        }
        
        // Get selected method
        const selectedMethod = summaryMethodSelector.getEffectiveMethod();
        const methodInfo = window.VITAI?.summaryMethodRegistry?.get(selectedMethod);
        logger.debug('ArticleCard: Using summary method:', selectedMethod);
        
        // === ENTER GENERATING STATE ===
        summarizeBtn.disabled = true;
        summarizeBtn.innerHTML = '<i class="fas fa-spinner fa-spin me-1"></i>Generating...';
        if (methodSelector) methodSelector.disabled = true;
        
        // Update status bar to show generating state
        this._updateStatusBar(pmid, 'generating', methodInfo?.name || selectedMethod);
        
        resultContainer.innerHTML = `
            <div class="text-center py-4 generating-feedback">
                <div class="spinner-border spinner-border-sm text-primary mb-2" role="status">
                    <span class="visually-hidden">Loading...</span>
                </div>
                <p class="text-muted mb-0 small">Using <strong>${methodInfo?.name || selectedMethod}</strong>...</p>
            </div>
        `;
        
        let usedMethod = selectedMethod;
        let summary = '';
        const timestamp = Date.now();
        
        try {
            const lifecycleManager = window.VITAI?.lifecycleManager;
            
            switch (selectedMethod) {
                case 'template-structured':
                    // Use TemplateExtractor for zero-hallucination structured extraction
                    const extraction = templateExtractor.extract(article.abstract);
                    summary = templateExtractor.renderSimpleHTML(extraction);
                    usedMethod = 'template-structured';
                    break;
                    
                case 'extractive-fallback':
                    // Simple extractive summary - first 3 key sentences
                    const sentences = article.abstract.split(/[.!?]+/).filter(s => s.trim().length > 20);
                    summary = sentences.slice(0, 3).map(s => s.trim()).join('. ');
                    if (summary && !summary.endsWith('.')) summary += '.';
                    usedMethod = 'extractive-fallback';
                    break;
                    
                case 'bart-abstractive':
                    if (!lifecycleManager?.isModelReady || !lifecycleManager.isSummarizationModel) {
                        // Fall back to template if BART not available
                        logger.warn('ArticleCard: BART not available, falling back to template');
                        this._updateStatusBar(pmid, 'fallback', 'Structured Extract');
                        const fallbackExtraction = templateExtractor.extract(article.abstract);
                        summary = templateExtractor.renderSimpleHTML(fallbackExtraction);
                        usedMethod = 'template-structured';
                    } else {
                        // Use BART model
                        const bartResult = await lifecycleManager.generate(article.abstract, {
                            maxLength: 150,
                            minLength: 30,
                            context: {
                                title: article.title,
                                authors: article.authorString || article.authors?.join?.(', '),
                                journal: article.journalTitle || article.source,
                                year: article.pubYear || article.year
                            }
                        });
                        summary = typeof bartResult === 'string' ? bartResult : (bartResult?.output || bartResult?.text || '');
                        summary = summary?.trim();
                        usedMethod = 'bart-abstractive';
                    }
                    break;
                    
                case 'llm-generative':
                    if (!lifecycleManager?.isModelReady || lifecycleManager.isSummarizationModel) {
                        // Fall back to template if LLM not available (or if BART is loaded instead)
                        logger.warn('ArticleCard: LLM not available, falling back to template');
                        this._updateStatusBar(pmid, 'fallback', 'Structured Extract');
                        const fallbackExtraction = templateExtractor.extract(article.abstract);
                        summary = templateExtractor.renderSimpleHTML(fallbackExtraction);
                        usedMethod = 'template-structured';
                    } else {
                        // Use LLM model
                        const inputText = `Summarize the following research abstract in 2-3 sentences, focusing on the main objective, methods, and key findings:

${article.abstract}

Summary:`;
                        const llmResult = await lifecycleManager.generate(inputText, {
                            maxTokens: 200,
                            temperature: 0.1,
                            doSample: false,
                            repetitionPenalty: 1.2
                        });
                        summary = typeof llmResult === 'string' ? llmResult : (llmResult?.output || llmResult?.text || '');
                        summary = summary?.trim();
                        usedMethod = 'llm-generative';
                    }
                    break;
                    
                default:
                    // Auto mode - try best available
                    if (lifecycleManager?.isModelReady) {
                        if (lifecycleManager.isSummarizationModel) {
                            // BART available
                            this._updateStatusBar(pmid, 'generating', 'BART Summary');
                            const autoResult = await lifecycleManager.generate(article.abstract, {
                                maxLength: 150,
                                minLength: 30
                            });
                            summary = typeof autoResult === 'string' ? autoResult : (autoResult?.output || autoResult?.text || '');
                            summary = summary?.trim();
                            usedMethod = 'bart-abstractive';
                        } else {
                            // LLM available
                            this._updateStatusBar(pmid, 'generating', 'AI Generated');
                            const autoInput = `Summarize this abstract in 2-3 sentences:\n\n${article.abstract}\n\nSummary:`;
                            const autoResult = await lifecycleManager.generate(autoInput, { maxTokens: 200, temperature: 0.1 });
                            summary = typeof autoResult === 'string' ? autoResult : (autoResult?.output || autoResult?.text || '');
                            summary = summary?.trim();
                            usedMethod = 'llm-generative';
                        }
                    } else {
                        // No AI - use template extractor
                        const autoExtraction = templateExtractor.extract(article.abstract);
                        summary = templateExtractor.renderSimpleHTML(autoExtraction);
                        usedMethod = 'template-structured';
                    }
            }
            
            // Validate summary
            if (!summary || summary.length < 20) {
                throw new Error('Summary generation returned empty or too short result');
            }
            
            // Validate output safety for AI-generated summaries
            let safetyNotice = '';
            if (usedMethod === 'bart-abstractive' || usedMethod === 'llm-generative') {
                const validation = safeguards.validateOutput(summary);
                if (validation.severity === 'critical' || validation.severity === 'high') {
                    logger.warn('ArticleCard: AI output blocked due to safety concerns', { warnings: validation.warnings });
                    throw new Error('Summary failed safety validation');
                } else if (validation.warnings.length > 0) {
                    safetyNotice = safeguards.formatWarningsHTML(validation.warnings);
                }
                // Add medical disclaimer to AI-generated content
                safetyNotice += safeguards.formatDisclaimerHTML();
            }
            
            this._showSummaryResult(pmid, summary + safetyNotice, 'success', usedMethod, timestamp);
            
        } catch (error) {
            logger.error('AI summarization failed', error);
            
            // Update status to show fallback
            this._updateStatusBar(pmid, 'fallback', 'Structured Extract');
            
            // Fallback to template extractor if AI fails
            try {
                const fallbackExtraction = templateExtractor.extract(article.abstract);
                summary = templateExtractor.renderSimpleHTML(fallbackExtraction);
                usedMethod = 'template-structured';
                this._showSummaryResult(pmid, summary, 'warning', usedMethod, timestamp);
            } catch (fallbackError) {
                // Ultimate fallback - simple extractive
                const sentences = article.abstract.split(/[.!?]+/).filter(s => s.trim().length > 20);
                const fallback = sentences.slice(0, 3).map(s => s.trim()).join('. ');
                usedMethod = 'extractive-fallback';
                
                if (fallback) {
                    this._showSummaryResult(pmid, fallback + '.', 'warning', usedMethod, timestamp);
                } else {
                    this._showSummaryResult(pmid, 'Unable to generate summary. Please try again.', 'error', null);
                }
            }
        }
        
        // === EXIT GENERATING STATE ===
        summarizeBtn.disabled = false;
        summarizeBtn.innerHTML = '<i class="fas fa-magic me-1"></i>Generate Summary';
        if (methodSelector) methodSelector.disabled = false;
        
        // Restore status bar to reflect actual AI state
        const aiState = window.VITAI?.lifecycleManager?.state || 'IDLE';
        const aiModelName = window.VITAI?.lifecycleManager?.currentModelConfig?.name || null;
        this._updateStatusBar(pmid, aiState, aiModelName);
    }

    /**
     * Update the status bar with current state
     * @private
     * @param {string} pmid - Article PMID
     * @param {string} state - State: 'generating', 'fallback', or LifecycleManager state
     * @param {string|null} info - Additional info (method name or model name)
     */
    _updateStatusBar(pmid, state, info = null) {
        const statusBar = document.getElementById(`ai-status-${pmid}`);
        if (!statusBar) return;
        
        let config;
        
        if (state === 'generating') {
            config = {
                dotClass: 'bg-primary pulse-dot',
                textClass: 'text-primary',
                label: `Generating${info ? `: ${info}` : '...'}`
            };
        } else if (state === 'fallback') {
            config = {
                dotClass: 'bg-warning',
                textClass: 'text-warning',
                label: `Fallback${info ? `: ${info}` : ''}`
            };
        } else {
            // Use standard AI status config
            config = this._getAIStatusConfig(state, info);
        }
        
        const dotEl = statusBar.querySelector('.status-dot');
        const textEl = statusBar.querySelector('.status-label');
        
        if (dotEl) {
            dotEl.className = `status-dot ${config.dotClass}`;
        }
        if (textEl) {
            textEl.className = `status-label ${config.textClass}`;
            textEl.textContent = config.label;
        }
    }

    /**
     * Render an honest, actionable panel when the article has no abstract.
     * Critically: this method NEVER triggers a summarisation against any other
     * text source (full-text body, title, etc.). For a medical research tool,
     * silently substituting one source for another could misrepresent the
     * study. Instead we point the user at the primary sources so they can
     * read the material themselves.
     *
     * @private
     * @param {string} pmid - Article identifier used for DOM ids.
     * @param {Object} article - Normalised article record.
     */
    _showNoAbstractPanel(pmid, article) {
        const container = document.getElementById(`ai-summary-result-${pmid}`);
        if (!container) return;

        // Identifiers may live either at the top level (legacy) or under
        // `metrics` (EuropePMC normalised shape). Prefer the explicit fields
        // and only construct an external link when we have a real ID.
        const realPmid = article?.pmid || article?.metrics?.pmid || null;
        const realPmcid = article?.pmcid || article?.metrics?.pmcid || null;
        const hasFullText = !!realPmcid;
        const pubmedHref = realPmid
            ? `https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(realPmid)}/`
            : null;
        const doiHref = article?.doi
            ? `https://doi.org/${encodeURIComponent(article.doi)}`
            : null;

        const fullTextBtn = hasFullText
            ? `<button type="button" class="btn btn-sm btn-outline-primary me-2"
                       onclick="document.getElementById('fulltext-expand-${pmid}')?.querySelector('summary')?.click()">
                   <i class="fas fa-book-open me-1"></i>Open Full Article Text
               </button>`
            : '';
        const pubmedBtn = pubmedHref
            ? `<a class="btn btn-sm btn-outline-secondary me-2" target="_blank" rel="noopener noreferrer" href="${pubmedHref}">
                   <i class="fas fa-external-link-alt me-1"></i>View on PubMed
               </a>`
            : '';
        const doiBtn = doiHref
            ? `<a class="btn btn-sm btn-outline-secondary" target="_blank" rel="noopener noreferrer" href="${doiHref}">
                   <i class="fas fa-link me-1"></i>Open DOI
               </a>`
            : '';

        container.innerHTML = `
            <div class="alert alert-warning mb-0" role="status">
                <div class="d-flex align-items-start">
                    <i class="fas fa-exclamation-triangle me-2 mt-1"></i>
                    <div class="flex-grow-1">
                        <strong class="d-block mb-1">No abstract available for this article.</strong>
                        <p class="mb-2 small">
                            Summarisation is disabled for this record to avoid generating
                            content from sources that were not authored as a structured
                            summary (e.g. methods or results sections). Please consult the
                            primary material directly.
                        </p>
                        <div class="d-flex flex-wrap gap-1">
                            ${fullTextBtn}${pubmedBtn}${doiBtn}
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Display summary result in the container with a clean, minimal badge.
     * Also persists the summary to SummaryStore for export.
     * @private
     */
    _showSummaryResult(pmid, content, type = 'success', methodId = null, timestamp = null) {
        const container = document.getElementById(`ai-summary-result-${pmid}`);
        if (!container) return;
        
        // Store summary for export (only on success or warning - not errors)
        if (type !== 'error' && methodId && content) {
            const methodInfo = window.VITAI?.summaryMethodRegistry?.get(methodId);
            // Capture WHY this method was chosen at generation time so cached
            // renders can also display the selection rationale (C8). Falls
            // back to null when the selector has no recorded resolution.
            const resolutionReason = (() => {
                try { return summaryMethodSelector.getResolutionReason(); }
                catch { return null; }
            })();
            const summaryData = {
                text: content,
                method: methodId,
                methodLabel: methodInfo?.name || methodId,
                resolutionReason,
                timestamp: timestamp ? new Date(timestamp).toISOString() : new Date().toISOString(),
                modelName: window.VITAI?.lifecycleManager?.currentModelConfig?.name || null,
                type: type, // 'success' or 'warning' (fallback)
                // Provenance: every summary stored by this method is derived from
                // the article abstract. Recorded explicitly so downstream
                // consumers (export, audit, UI) cannot mistake it for a
                // summary of the full article body.
                source: 'abstract'
            };
            
            // Store in SummaryStore (persistent)
            if (window.summaryStore) {
                window.summaryStore.store(pmid, summaryData);
            }
            
            // Also store in ExportRegistry (session)
            if (window.exportRegistry) {
                window.exportRegistry.storeSummary(pmid, summaryData);
            }
            
            // Update repository article with summary
            if (window.repository) {
                window.repository.updateSummary(pmid, summaryData);
            }
            
            logger.debug(`ArticleCard: Stored summary for ${pmid} using method ${methodId}`);
        }
        
        // Simple badge for method (compact)
        let methodBadge = '';
        if (methodId) {
            // Resolution reason: prefer persisted value (for cached summaries),
            // otherwise consult the live selector (for the freshly-generated
            // summary path). Either way the tooltip transparently explains
            // why this method was chosen — critical for clinical trust.
            let resolutionReason = null;
            try {
                resolutionReason = summaryMethodSelector.getResolutionReason();
            } catch { /* selector optional */ }
            methodBadge = summaryMethodBadge.render(methodId, { 
                timestamp, 
                showDescription: false,
                compact: true,
                resolutionReason
            });
        }
        
        // Warning indicator for fallback methods
        let warningNote = '';
        if (type === 'warning') {
            warningNote = '<small class="text-warning d-block mb-2"><i class="fas fa-exclamation-triangle me-1"></i>AI unavailable - using fallback method</small>';
        }

        // Provenance label \u2014 always declare what the summary was derived from.
        // Currently only abstract-sourced summaries are produced; full-text
        // summarisation, if/when introduced, must use a distinct label and a
        // distinct render path (do not reuse this method).
        const provenanceLabel = methodId
            ? '<small class="text-muted d-block mb-2"><i class="fas fa-quote-left me-1"></i>Source: abstract</small>'
            : '';

        container.innerHTML = `
            <div class="mb-2">${methodBadge}</div>
            ${provenanceLabel}
            ${warningNote}
            <div class="summary-content">
                ${content}
            </div>
        `;
    }

    // Section: RENDERING METHODS
    /**
     * Render a list of articles into a container.
     * @param {HTMLElement} container 
     * @param {Array} articles 
     * @param {Array} displayOptions - Optional array of field names to display
     */
    async renderList(container, articles, displayOptions = []) {
        if (!container) return;
        
        // Store display options for later use (e.g., in detail view)
        this.displayOptions = displayOptions;
        
        if (!articles || articles.length === 0) {
            container.innerHTML = `
                <div class="text-center text-muted py-5">
                    <i class="fas fa-search fa-3x mb-3 opacity-25"></i>
                    <p>No articles found.</p>
                </div>
            `;
            return;
        }

        const cardPromises = articles.map(a => this.createCardHTML(a));
        const cards = await Promise.all(cardPromises);
        container.innerHTML = cards.join('');

        // Post-render: Preload badge scripts
        badgeRegistry.preloadScripts();
    }

    /**
     * Handle keyboard navigation on article cards (Enter/Space to activate).
     * @param {KeyboardEvent} event - The keyboard event.
     * @param {string} id - The article ID.
     */
    _handleCardKeydown(event, id) {
        // Activate on Enter or Space key
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            this.handleCardClick(id);
        }
    }

    /**
     * Handle click on an article card.
     * @param {string} id - The article ID.
     */
    async handleCardClick(id) {
        logger.info(`Article clicked: ${id}`);
        
        // Retrieve full article from repository
        const article = repository.getById(id);
        
        if (!article) {
            logger.error(`Article not found in repository: ${id}`);
            return;
        }
        
        // Store current article for AI wizard
        this.currentArticle = article;
        
        // Render the detail view
        const contentContainer = document.getElementById('vitai-content');
        const emptyState = document.getElementById('vitai-empty-state');
        
        if (contentContainer) {
            contentContainer.innerHTML = await this.createDetailHTML(article);
            contentContainer.classList.remove('d-none');
            if (emptyState) emptyState.classList.add('d-none');
            
            // Reinitialize Bootstrap Collapse components for dynamically added accordions
            this._initBootstrapCollapse(contentContainer);
            
            // Inject badges for detail view with both DOI and PMID
            const pmid = article.metrics?.pmid || article.id;
            const badgeContainer = document.getElementById(`detail-badges-${pmid}`);
            if (badgeContainer) {
                // Pass both DOI and PMID for comprehensive badge support
                badgeRegistry.renderAll(badgeContainer, article.doi, { pmid });
            }
        }
        
        // Handle navigation based on environment
        // ATRIOM OS: Open detail window and update status bar
        if (window.VITAI_OS?.openWindow) {
            window.VITAI_OS.openWindow('detail');
            // C5 FIX — Focus mode: minimize peer windows except the source
            // windows for the clicked article (search + articles list). Non-destructive,
            // idempotent. User can restore any minimized window from the dock.
            if (window.VITAI_OS.focusMode) {
                window.VITAI_OS.focusMode('detail', { companions: ['search', 'articles'] });
            }
            // Update status bar with article info
            const detailStatus = document.getElementById('detail-status-text');
            if (detailStatus) {
                const shortTitle = (article.title || 'Untitled').slice(0, 30) + (article.title?.length > 30 ? '...' : '');
                detailStatus.textContent = shortTitle;
            }
        }
        // Compatibility support: Bootstrap navigation
        else if (window.navigationController?.showArticleDetail) {
            window.navigationController.showArticleDetail();
        }
        
        // Update selected state on cards
        document.querySelectorAll('.article-card').forEach(card => {
            card.classList.toggle('selected', card.dataset.id === id);
        });
        
        // Move focus to back button for accessibility (screen reader users)
        setTimeout(() => {
            const pmid = article.metrics?.pmid || id;
            const backBtn = document.getElementById(`detail-back-btn-${pmid}`);
            if (backBtn) backBtn.focus();
        }, 100);
        
        // Dispatch event for other components
        window.dispatchEvent(new CustomEvent('article-selected', { detail: { id, article } }));
    }

    /**
     * Copy the link to the currently displayed article to clipboard.
     * Prioritizes DOI link, falls back to PubMed URL.
     * @param {HTMLElement} btnElement - Optional. The button clicked to trigger the copy.
     * @returns {Promise<boolean>} True if copy succeeded
     */
    async copyCurrentArticleLink(btnElement = null) {
        const article = this.currentArticle;
        if (!article) {
            logger.warn('ArticleCard: No article currently selected');
            window.toastController?.show('No article selected', 'warning');
            return false;
        }

        // Determine the best link to copy (DOI preferred, then PubMed)
        let linkToCopy = '';
        let linkType = '';
        
        if (article.doi) {
            linkToCopy = `https://doi.org/${article.doi}`;
            linkType = 'DOI';
        } else if (article.metrics?.pmid || article.id) {
            const pmid = article.metrics?.pmid || article.id;
            linkToCopy = `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`;
            linkType = 'PubMed';
        } else {
            logger.warn('ArticleCard: No DOI or PMID available for article');
            window.toastController?.show('No link available for this article', 'warning');
            return false;
        }

        try {
            await navigator.clipboard.writeText(linkToCopy);
            logger.debug(`ArticleCard: Copied ${linkType} link to clipboard:`, linkToCopy);
            window.toastController?.show(`${linkType} link copied to clipboard`, 'success');
            
            // Visual feedback on the button
            if (btnElement) {
                const icon = btnElement.querySelector('i');
                if (icon) {
                    const originalClass = icon.className;
                    icon.className = 'fas fa-check text-success';
                    setTimeout(() => icon.className = originalClass, 2000);
                }
            }

            return true;
        } catch (err) {
            logger.error('ArticleCard: Failed to copy link:', err);
            window.toastController?.show('Failed to copy link', 'error');
            return false;
        }
    }

    /**
     * Initialize Bootstrap Collapse components after dynamic HTML insertion.
     * NOTE: Bootstrap 5's data-api handles dynamic content automatically via event delegation.
     * We no longer create Collapse instances manually as that can interfere with data-api behavior.
     * @private
     */
    _initBootstrapCollapse(container) {
        if (typeof bootstrap === 'undefined') {
            logger.warn('Bootstrap not available - accordions may not work');
            return;
        }
        
        // Bootstrap 5 data-api uses event delegation on document,
        // so dynamically added elements with data-bs-toggle="collapse" work automatically.
        // No manual initialization needed - just verify Bootstrap is loaded.
        logger.debug('Bootstrap available - accordions will use data-api');
    }

    /**
     * Format article type for display
     * @private
     * @param {string} type - Raw article type from API
     * @returns {string} Formatted type
     */
    _formatArticleType(type) {
        if (!type) return '';
        
        const typeMap = {
            'research-article': 'Research Article',
            'review-article': 'Review',
            'review': 'Review',
            'case-report': 'Case Report',
            'case report': 'Case Report',
            'clinical-trial': 'Clinical Trial',
            'clinical trial': 'Clinical Trial',
            'meta-analysis': 'Meta-Analysis',
            'systematic-review': 'Systematic Review',
            'systematic review': 'Systematic Review',
            'randomized-controlled-trial': 'RCT',
            'editorial': 'Editorial',
            'letter': 'Letter',
            'comment': 'Comment',
            'commentary': 'Commentary',
            'news': 'News',
            'book': 'Book Chapter',
            'dissertation': 'Dissertation',
            'preprint': 'Preprint',
            'journal-article': 'Journal Article'
        };
        
        const normalized = type.toLowerCase().replace(/_/g, '-');
        return typeMap[normalized] || type.charAt(0).toUpperCase() + type.slice(1).replace(/[-_]/g, ' ');
    }

    /**
     * Get AI status configuration for display
     * @private
     * @param {string} state - LifecycleManager state
     * @param {string|null} modelName - Current model name if loaded
     * @returns {Object} Status config with dotClass, textClass, label
     */
    _getAIStatusConfig(state, modelName) {
        const configs = {
            'READY': {
                dotClass: 'bg-success',
                textClass: 'text-success',
                label: `AI Ready${modelName ? `: ${modelName}` : ''}`
            },
            'LOADING_MODEL': {
                dotClass: 'bg-warning pulse-dot',
                textClass: 'text-warning',
                label: 'Loading AI Model...'
            },
            'INITIALIZING': {
                dotClass: 'bg-info pulse-dot',
                textClass: 'text-info',
                label: 'Initializing AI...'
            },
            'INITIALIZED': {
                dotClass: 'bg-secondary',
                textClass: 'text-secondary',
                label: 'AI Initialized (No Model)'
            },
            'ERROR': {
                dotClass: 'bg-danger',
                textClass: 'text-danger',
                label: 'AI Error'
            },
            'BUSY': {
                dotClass: 'bg-warning pulse-dot',
                textClass: 'text-warning',
                label: 'AI Busy...'
            },
            'IDLE': {
                dotClass: 'bg-secondary',
                textClass: 'text-muted',
                label: 'AI Not Started'
            }
        };
        
        return configs[state] || configs['IDLE'];
    }

    /**
     * Open AI settings panel in Codex
     * @private
     */
    _openAISettings() {
        // Find and expand the AI Config collapse
        const aiConfigCollapse = document.getElementById('aiConfigCollapse');
        if (aiConfigCollapse) {
            // Use Bootstrap's Collapse API if available
            if (typeof bootstrap !== 'undefined' && bootstrap.Collapse) {
                const bsCollapse = bootstrap.Collapse.getOrCreateInstance(aiConfigCollapse);
                bsCollapse.show();
            } else {
                aiConfigCollapse.classList.add('show');
            }
            
            // Scroll the panel to show it
            const searchPanel = document.getElementById('panel-search');
            const codexStream = searchPanel?.querySelector('.codex-stream');
            if (codexStream && aiConfigCollapse) {
                setTimeout(() => {
                    aiConfigCollapse.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 300);
            }
            
            window.toastNotification?.show('AI Settings opened in Codex panel', 'info');
        } else {
            window.toastNotification?.show('AI Settings panel not found', 'warning');
        }
    }

    /**
     * Update AI status indicators when AI state changes
     * Called via vitai:aiStatusChanged event
     * @param {CustomEvent} event - The status change event
     */
    _handleAIStatusChange(event) {
        const { state, isReady, modelName } = event.detail;
        
        // Update all status bars
        document.querySelectorAll('[id^="ai-status-"]').forEach(statusBar => {
            const statusConfig = this._getAIStatusConfig(state, modelName);
            const dotEl = statusBar.querySelector('.status-dot');
            const textEl = statusBar.querySelector('.status-label');
            
            if (dotEl) {
                dotEl.className = `status-dot ${statusConfig.dotClass}`;
            }
            if (textEl) {
                textEl.className = `status-label ${statusConfig.textClass}`;
                textEl.textContent = statusConfig.label;
            }
        });
        
        // Update method selectors
        window.VITAI?.summaryMethodSelector?.setAIAvailable(isReady);
    }
}

// Singleton instance
export const articleCard = new ArticleCard();
window.articleCard = articleCard;

// Listen for AI status changes to update UI reactively
document.addEventListener('vitai:aiStatusChanged', (event) => {
    articleCard._handleAIStatusChange(event);
});
