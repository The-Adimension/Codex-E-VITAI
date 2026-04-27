/**
 * @file CitationsService.js
 * @description Service for fetching citation data from EuropePMC.
 * @module Data/Acquisition/CitationsService
 */

import logger from '../Technology/Logger.js';

class CitationsService {
    constructor() {
        this.cache = new Map();
        this.baseUrl = 'https://www.ebi.ac.uk/europepmc/webservices/rest';
    }

    /**
     * Fetch citations for an article.
     * @param {string} pmid - The PubMed ID
     * @param {number} pageSize - Number of citations to fetch (default 10)
     * @returns {Promise<Object>} Citation data object
     */
    async fetchCitations(pmid, pageSize = 10) {
        if (!pmid || pmid === 'N/A') {
            logger.warn('CitationsService: No PMID provided');
            return { citations: [], totalCount: 0 };
        }

        const cacheKey = `${pmid}-${pageSize}`;
        if (this.cache.has(cacheKey)) {
            return this.cache.get(cacheKey);
        }

        // EuropePMC citations endpoint
        const url = `${this.baseUrl}/MED/${pmid}/citations?format=json&pageSize=${pageSize}`;

        try {
            logger.info(`CitationsService: Fetching citations for PMID ${pmid}...`);
            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const data = await response.json();
            
            const result = {
                citations: data.citationList?.citation || [],
                totalCount: data.hitCount || 0,
                source: pmid
            };

            this.cache.set(cacheKey, result);
            logger.info(`CitationsService: Found ${result.totalCount} citations for ${pmid}`);
            
            return result;

        } catch (error) {
            logger.error(`CitationsService: Failed to fetch citations for ${pmid}`, error);
            return { citations: [], totalCount: 0 };
        }
    }

    /**
     * Format citation for display.
     * @param {Object} citation - Citation object from API
     * @returns {Object} Formatted citation
     */
    formatCitation(citation) {
        return {
            title: citation.title || 'Untitled',
            authors: citation.authorString || 'Unknown authors',
            journal: citation.journalAbbreviation || citation.journalTitle || '',
            year: citation.pubYear || '',
            doi: citation.doi || null,
            pmid: citation.pmid || null,
            url: citation.doi 
                ? `https://doi.org/${citation.doi}` 
                : citation.pmid 
                    ? `https://pubmed.ncbi.nlm.nih.gov/${citation.pmid}/`
                    : null
        };
    }

    /**
     * Generate HTML for a list of citations.
     * @param {Array} citations - Array of citation objects
     * @param {number} totalCount - Total citation count
     * @returns {string} HTML string
     */
    generateCitationsHTML(citations, totalCount) {
        if (!citations || citations.length === 0) {
            return '<p class="text-muted">No citations found.</p>';
        }

        let html = `
            <div class="citations-summary mb-3">
                <span class="badge bg-primary me-2">${totalCount}</span>
                <span>Total Citations</span>
            </div>
            <div class="citations-list">
        `;

        citations.slice(0, 10).forEach((citation, index) => {
            const formatted = this.formatCitation(citation);
            html += `
                <div class="citation-item mb-3 pb-3 border-bottom">
                    <div class="citation-number text-muted small">${index + 1}.</div>
                    <div class="citation-content">
                        <a href="${formatted.url || '#'}" target="_blank" rel="noopener" class="citation-title fw-semibold text-decoration-none">
                            ${formatted.title}
                        </a>
                        <div class="citation-authors text-muted small mt-1">
                            ${formatted.authors}
                        </div>
                        <div class="citation-journal small">
                            <em>${formatted.journal}</em> ${formatted.year ? `(${formatted.year})` : ''}
                        </div>
                    </div>
                </div>
            `;
        });

        html += '</div>';

        if (totalCount > 10) {
            html += `
                <div class="text-center mt-3">
                    <a href="https://europepmc.org/article/MED/${citations[0]?.pmid || ''}" 
                       target="_blank" rel="noopener" 
                       class="btn btn-outline-primary btn-sm">
                        View all ${totalCount} citations on EuropePMC
                    </a>
                </div>
            `;
        }

        return html;
    }

    /**
     * Clear the cache.
     */
    clearCache() {
        this.cache.clear();
        logger.info('CitationsService: Cache cleared');
    }
}

const citationsService = new CitationsService();
export default citationsService;

