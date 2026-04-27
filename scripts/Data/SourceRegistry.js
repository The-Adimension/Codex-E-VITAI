/**
 * @file SourceRegistry.js
 * @description Manages available data sources and aggregates search results.
 * @module Data/Acquisition/SourceRegistry
 */

import logger from '../Technology/Logger.js';
import EuropePMC from './Sources/EuropePMC.js';
import ArXiv from './Sources/ArXiv.js';
import PubMed from './Sources/PubMed.js';
import OpenAlex from './Sources/OpenAlex.js';

class SourceRegistry {
    constructor() {
        this.sources = new Map();
        this._registerDefaults();
    }

    _registerDefaults() {
        // Register EuropePMC as the primary and only enabled source
        // (matching the original monolithic implementation)
        this.register(new EuropePMC());
        
        // C4: ArXiv now uses HTTPS (mixed-content fixed in Sources/ArXiv.js).
        // However, the arXiv API does NOT emit CORS headers, so direct browser
        // fetches are blocked. Keep DISABLED by default to avoid silently
        // returning empty results — a medical-research app must not imply that
        // arXiv was searched when the request was actually CORS-blocked.
        // Re-enable only when a CORS-permissive proxy or server-side fetch is
        // available. Verified empirically 2026-04-26 against
        // https://export.arxiv.org/api/query (no Access-Control-Allow-Origin).
        const arxiv = new ArXiv();
        arxiv.isEnabled = false;
        this.register(arxiv);
        
        const pubmed = new PubMed();
        pubmed.isEnabled = true;
        this.register(pubmed);
        
        const openalex = new OpenAlex();
        openalex.isEnabled = true;
        this.register(openalex);
    }

    /**
     * Register a new data source.
     * @param {Object} sourceInstance - Instance of a class extending BaseSource.
     */
    register(sourceInstance) {
        if (this.sources.has(sourceInstance.name)) {
            logger.warn(`SourceRegistry: Overwriting source '${sourceInstance.name}'`);
        }
        this.sources.set(sourceInstance.name, sourceInstance);
        logger.info(`SourceRegistry: Registered '${sourceInstance.name}'`);
    }

    /**
     * Fetch data from all enabled sources.
     * @param {string} query - The search query.
     * @param {Object} options - Search options.
     * @returns {Promise<Object>} Object with results array and totalHits.
     */
    async fetchAll(query, options = {}) {
        const promises = [];
        
        for (const source of this.sources.values()) {
            if (source.isEnabled) {
                promises.push(
                    source.fetch(query, options)
                        .catch(err => {
                            logger.error(`SourceRegistry: Error in ${source.name}`, err);
                            return { results: [], totalHits: 0 }; // Return empty on failure
                        })
                );
            }
        }

        const responses = await Promise.all(promises);
        
        // Aggregate results and total hits
        let allResults = [];
        let totalHits = 0;
        
        for (const response of responses) {
            // Compatibility support: Support both old format (array) and new format (object with results)
            if (Array.isArray(response)) {
                allResults = allResults.concat(response);
            } else if (response && response.results) {
                allResults = allResults.concat(response.results);
                totalHits += response.totalHits || 0;
            }
        }
        
        return { results: allResults, totalHits };
    }

    /**
     * Get a specific source.
     * @param {string} name 
     */
    getSource(name) {
        return this.sources.get(name);
    }
}

// Export as Singleton
const sourceRegistry = new SourceRegistry();
window.sourceRegistry = sourceRegistry;
export default sourceRegistry;
