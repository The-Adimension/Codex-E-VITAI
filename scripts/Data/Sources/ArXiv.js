/**
 * @file ArXiv.js
 * @description Adapter for the ArXiv API.
 * Fetches physics, math, and CS literature.
 * @module Data/Acquisition/Sources/ArXiv
 */

import BaseSource from './BaseSource.js';
import logger from '../../Technology/Logger.js';

class ArXiv extends BaseSource {
    constructor() {
        super('ArXiv');
        // C4: must be HTTPS — modern browsers refuse mixed-content fetches from
        // a HTTPS-served page; arXiv supports HTTPS natively.
        this.baseUrl = 'https://export.arxiv.org/api/query';
    }

    async fetch(query, options = {}) {
        if (!this.isEnabled) return { results: [], totalHits: 0 };

        const limit = options.limit || 25;
        // ArXiv API requires specific query format. We'll assume simple keyword search for now.
        const url = `${this.baseUrl}?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${limit}`;

        try {
            logger.info(`ArXiv: Fetching "${query}"...`);
            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const xmlText = await response.text();
            const parser = new DOMParser();
            const xmlDoc = parser.parseFromString(xmlText, "text/xml");
            
            const entries = Array.from(xmlDoc.getElementsByTagName('entry'));
            
            // ArXiv provides totalResults in opensearch:totalResults
            const totalResultsEl = xmlDoc.getElementsByTagName('opensearch:totalResults')[0];
            const totalHits = totalResultsEl ? parseInt(totalResultsEl.textContent) : entries.length;
            
            const results = entries.map(entry => this.normalize(entry));
            
            return { results, totalHits };

        } catch (error) {
            logger.error('ArXiv: Fetch failed', error);
            return { results: [], totalHits: 0 };
        }
    }

    normalize(entry) {
        // Helper to safely get text content
        const get = (tag) => {
            const el = entry.getElementsByTagName(tag)[0];
            return el ? el.textContent.trim() : '';
        };

        const idUrl = get('id');
        const id = idUrl.split('/abs/')[1] || idUrl; // Extract ID from URL

        // Authors are multiple <author><name>...</name></author> tags
        const authors = Array.from(entry.getElementsByTagName('author'))
            .map(a => a.getElementsByTagName('name')[0]?.textContent.trim())
            .filter(n => n);

        const published = get('published');
        const year = published ? new Date(published).getFullYear() : null;

        // ArXiv abstract often has newlines we want to clean up
        const abstract = get('summary').replace(/\s+/g, ' ').trim();

        return {
            id: id,
            source: 'ArXiv',
            title: get('title').replace(/\s+/g, ' ').trim(),
            authors: authors,
            year: year,
            date: published,
            doi: get('arxiv:doi'), // Sometimes present
            abstract: abstract,
            url: idUrl,
            citations: 0, // ArXiv API doesn't provide citation counts
            metrics: {}
        };
    }
}

export default ArXiv;
