/**
 * @file EuropePMC.js
 * @description Adapter for the Europe PMC REST API.
 * Fetches biomedical literature with pagination support.
 * @module Data/Acquisition/Sources/EuropePMC
 */

import BaseSource from './BaseSource.js';
import logger from '../../Technology/Logger.js';
import { NO_ABSTRACT_SENTINEL } from '../Schema.js';

class EuropePMC extends BaseSource {
    constructor() {
        super('EuropePMC');
        this.baseUrl = 'https://www.ebi.ac.uk/europepmc/webservices/rest/search';
        this.maxPageSize = 1000; // EuropePMC max results per request (API allows up to 1000)
    }

    /**
     * Fetch articles with pagination support
     * @param {string} query - Search query
     * @param {Object} options - Search options
     * @param {number} options.limit - Number of results to fetch
     * @param {number} options.offset - Starting offset for pagination
     * @returns {Promise<Object>} Results with totalHits
     */
    async fetch(query, options = {}) {
        if (!this.isEnabled) return { results: [], totalHits: 0 };

        const limit = Math.min(options.limit || 25, this.maxPageSize);
        const offset = options.offset || 0;
        const cursorMark = options.cursorMark || '*';
        
        // EuropePMC uses cursorMark for deep pagination, but also supports page-based
        // For simplicity, we use page calculation
        const page = Math.floor(offset / limit) + 1;
        
        const url = `${this.baseUrl}?query=${encodeURIComponent(query)}&format=json&pageSize=${limit}&page=${page}&resultType=core`;

        try {
            logger.info(`EuropePMC: Fetching "${query}" (page ${page}, limit ${limit})...`);
            const response = await fetch(url);
            
            if (!response.ok) {
                if (response.status === 429) {
                    throw new Error('RATE_LIMIT_EXCEEDED');
                }
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const data = await response.json();
            
            if (!data.resultList || !data.resultList.result) {
                logger.warn('EuropePMC: No results found or invalid format.');
                return { results: [], totalHits: 0 };
            }

            const results = data.resultList.result.map(item => this.normalize(item));
            const totalHits = data.hitCount || results.length;
            
            return { 
                results, 
                totalHits,
                nextCursorMark: data.nextCursorMark,
                currentPage: page
            };

        } catch (error) {
            logger.error('EuropePMC: Fetch failed', error);
            throw error; // Re-throw to allow retry logic in cache layer
        }
    }

    normalize(item) {
        // Extract authors with full details (firstName, lastName)
        const authorList = item.authorList && item.authorList.author 
            ? item.authorList.author 
            : [];
        
        // Extract journal info
        const journalInfo = item.journalInfo || {};
        const journal = journalInfo.journal || {};
        
        // Extract keywords
        const keywords = item.keywordList && item.keywordList.keyword 
            ? item.keywordList.keyword 
            : [];
        
        // Extract full text URLs
        const fullTextUrls = item.fullTextUrlList && item.fullTextUrlList.fullTextUrl 
            ? item.fullTextUrlList.fullTextUrl 
            : [];
        
        // Find PDF URL
        const pdfLink = fullTextUrls.find(link => link.documentStyle === 'pdf');
        const pdfUrl = pdfLink ? pdfLink.url : null;
        
        return {
            id: item.id,
            source: 'EuropePMC',
            title: item.title,
            // Simple authors array for list view
            authors: item.authorString ? item.authorString.split(', ') : [],
            authorString: item.authorString || '',
            // Full author details for detail view
            authorList: authorList,
            year: item.pubYear ? parseInt(item.pubYear) : null,
            pubYear: item.pubYear,
            // Journal info
            journalTitle: journal.title || item.journalTitle || '',
            journalInfo: {
                journal: journal.title || '',
                issue: journalInfo.issue || 'N/A',
                volume: journalInfo.volume || 'N/A',
                printPublicationDate: journalInfo.printPublicationDate || 'N/A'
            },
            date: item.firstPublicationDate || null,
            doi: item.doi,
            abstract: item.abstractText || NO_ABSTRACT_SENTINEL,
            keywords: keywords,
            url: `https://europepmc.org/article/${item.source}/${item.id}`,
            pdfUrl: pdfUrl,
            fullTextUrls: fullTextUrls,
            citations: item.citedByCount || 0,
            isOpenAccess: item.isOpenAccess === 'Y',
            metrics: {
                pmid: item.pmid,
                pmcid: item.pmcid
            }
        };
    }
}

export default EuropePMC;
