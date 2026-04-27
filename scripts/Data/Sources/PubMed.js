/**
 * @file PubMed.js
 * @description PubMed data source adapter using NCBI E-utilities API.
 * @module Data/Acquisition/Sources/PubMed
 */

import BaseSource from './BaseSource.js';
import logger from '../../Technology/Logger.js';

class PubMed extends BaseSource {
    constructor() {
        super('PubMed');
        this.baseUrl = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils';
        this.apiKey = null; // User can provide API key for higher rate limits
    }

    /**
     * Fetch articles from PubMed using E-utilities.
     * @param {string} query - The search query.
     * @param {Object} options - Search options (limit, page).
     * @returns {Promise<Object>} Object with results array and totalHits.
     */
    async fetch(query, options = {}) {
        const { limit = 10, page = 1 } = options;
        const searchQuery = this._buildQuery(query, options);

        try {
            logger.info(`PubMed: Searching for "${searchQuery}"`);

            // ESearch - get article IDs
            const searchUrl = `${this.baseUrl}/esearch.fcgi?db=pubmed&term=${encodeURIComponent(searchQuery)}&retmode=json&retmax=${limit}&retstart=${(page - 1) * limit}`;
            const searchRes = await fetch(searchUrl);
            
            if (!searchRes.ok) {
                throw new Error(`PubMed search failed: ${searchRes.status}`);
            }
            
            const searchData = await searchRes.json();
            const ids = searchData.esearchresult?.idlist || [];
            const totalHits = parseInt(searchData.esearchresult?.count || '0');

            if (ids.length === 0) {
                logger.info('PubMed: No results found');
                return { results: [], totalHits: 0 };
            }

            // ESummary - get article details
            const summaryUrl = `${this.baseUrl}/esummary.fcgi?db=pubmed&id=${ids.join(',')}&retmode=json`;
            const summaryRes = await fetch(summaryUrl);
            
            if (!summaryRes.ok) {
                throw new Error(`PubMed summary failed: ${summaryRes.status}`);
            }
            
            const summaryData = await summaryRes.json();
            
            const results = ids
                .filter(id => summaryData.result[id])
                .map(id => this.normalize(summaryData.result[id]));

            logger.info(`PubMed: Found ${totalHits} total, returning ${results.length}`);
            return { results, totalHits };

        } catch (error) {
            logger.error('PubMed: Fetch error', error);
            throw error;
        }
    }

    /**
     * Build a PubMed query string from search parameters.
     * @param {string} query - Base query text.
     * @param {Object} options - Additional filters.
     * @returns {string} PubMed query string.
     */
    _buildQuery(query, options = {}) {
        const parts = [];
        
        if (query) {
            parts.push(`${query}[Title/Abstract]`);
        }
        
        if (options.journals && options.journals.length > 0) {
            parts.push(`(${options.journals.map(j => `"${j}"[Journal]`).join(' OR ')})`);
        }
        
        if (options.authors && options.authors.length > 0) {
            parts.push(`(${options.authors.map(a => `${a}[Author]`).join(' OR ')})`);
        }
        
        if (options.dateFrom || options.dateTo) {
            const from = options.dateFrom ? options.dateFrom.replace(/-/g, '/') : '1900/01/01';
            const to = options.dateTo ? options.dateTo.replace(/-/g, '/') : '3000/12/31';
            parts.push(`"${from}"[Date - Publication] : "${to}"[Date - Publication]`);
        }

        return parts.length > 0 ? parts.join(' AND ') : 'science[Title/Abstract]';
    }

    /**
     * Normalize PubMed article to standard schema.
     * @param {Object} item - Raw PubMed article data.
     * @returns {Object} Normalized article object.
     */
    normalize(item) {
        const authors = item.authors?.map(a => {
            const nameParts = a.name.split(' ');
            return {
                firstName: nameParts.slice(1).join(' ') || '',
                lastName: nameParts[0] || '',
                fullName: a.name
            };
        }) || [];

        return {
            source: 'PubMed',
            id: `pmid:${item.uid}`,
            title: item.title || 'Untitled',
            abstractText: '', // ESummary doesn't include abstract - would need EFetch
            authors: authors,
            journal: item.fulljournalname || item.source || '',
            publicationDate: item.pubdate || '',
            doi: item.elocationid?.replace('doi: ', '') || null,
            pmid: item.uid,
            url: `https://pubmed.ncbi.nlm.nih.gov/${item.uid}/`,
            isOpenAccess: null // Not reliably available from ESummary
        };
    }
}

export default PubMed;
