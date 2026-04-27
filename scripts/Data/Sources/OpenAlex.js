/**
 * @file OpenAlex.js
 * @description OpenAlex data source adapter for open scholarly metadata.
 * @module Data/Acquisition/Sources/OpenAlex
 */

import BaseSource from './BaseSource.js';
import logger from '../../Technology/Logger.js';

class OpenAlex extends BaseSource {
    constructor() {
        super('OpenAlex');
        this.baseUrl = 'https://api.openalex.org/works';
    }

    /**
     * Fetch articles from OpenAlex.
     * @param {string} query - The search query.
     * @param {Object} options - Search options (limit, page).
     * @returns {Promise<Object>} Object with results array and totalHits.
     */
    async fetch(query, options = {}) {
        const { limit = 10, page = 1 } = options;

        try {
            let url = `${this.baseUrl}?page=${page}&per-page=${limit}`;
            
            if (query) {
                url += `&search=${encodeURIComponent(query)}`;
            }
            
            // Add filters if provided
            const filters = this._buildFilters(options);
            if (filters) {
                url += `&filter=${filters}`;
            }

            logger.info(`OpenAlex: Fetching "${query}"`);

            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error(`OpenAlex API error: ${response.status}`);
            }
            
            const data = await response.json();
            
            const results = data.results.map(item => this.normalize(item));
            const totalHits = data.meta?.count || 0;

            logger.info(`OpenAlex: Found ${totalHits} total, returning ${results.length}`);
            return { results, totalHits };

        } catch (error) {
            logger.error('OpenAlex: Fetch error', error);
            throw error;
        }
    }

    /**
     * Build OpenAlex filter string from options.
     * @param {Object} options - Filter options.
     * @returns {string} OpenAlex filter string.
     */
    _buildFilters(options) {
        const filters = [];
        
        if (options.year) {
            filters.push(`publication_year:${options.year}`);
        }
        
        if (options.journal) {
            filters.push(`primary_location.source.display_name:${options.journal}`);
        }
        
        if (options.isOpenAccess !== undefined) {
            filters.push(`open_access.is_oa:${options.isOpenAccess}`);
        }

        return filters.join(',');
    }

    /**
     * Reconstruct abstract from OpenAlex inverted index format.
     * @param {Object} invertedIndex - Abstract inverted index.
     * @returns {string} Reconstructed abstract text.
     */
    _reconstructAbstract(invertedIndex) {
        if (!invertedIndex) return '';
        
        try {
            const positions = Object.values(invertedIndex).flat();
            if (positions.length === 0) return '';
            
            const maxPos = Math.max(...positions);
            const words = new Array(maxPos + 1).fill('');
            
            for (const [word, positions] of Object.entries(invertedIndex)) {
                positions.forEach(pos => {
                    words[pos] = word;
                });
            }
            
            return words.join(' ').trim();
        } catch (error) {
            logger.warn('OpenAlex: Failed to reconstruct abstract', error);
            return '';
        }
    }

    /**
     * Normalize OpenAlex work to standard schema.
     * @param {Object} item - Raw OpenAlex work data.
     * @returns {Object} Normalized article object.
     */
    normalize(item) {
        const authors = item.authorships?.map(a => {
            const nameParts = (a.author?.display_name || '').split(' ');
            return {
                firstName: nameParts[0] || '',
                lastName: nameParts.slice(1).join(' ') || '',
                fullName: a.author?.display_name || ''
            };
        }) || [];

        const abstractText = this._reconstructAbstract(item.abstract_inverted_index);

        return {
            source: 'OpenAlex',
            id: item.id || '',
            title: item.title || 'Untitled',
            abstractText: abstractText,
            authors: authors,
            journal: item.primary_location?.source?.display_name || '',
            publicationDate: item.publication_date || '',
            doi: item.doi?.replace('https://doi.org/', '') || null,
            pmid: item.ids?.pmid?.replace('https://pubmed.ncbi.nlm.nih.gov/', '') || null,
            url: item.doi || item.id || '',
            isOpenAccess: item.open_access?.is_oa || false,
            citationCount: item.cited_by_count || 0
        };
    }
}

export default OpenAlex;
