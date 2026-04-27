/**
 * @file QueryEngine.js
 * @description Handles filtering, searching, and sorting of data.
 * Provides a flexible query interface for the Repository.
 * @module Data/Storage/QueryEngine
 */

class QueryEngine {
    /**
     * Filter articles based on criteria.
     * @param {Array} articles - The dataset.
     * @param {Object} criteria - Filter criteria (e.g., { year: 2023, source: 'EuropePMC' }).
     * @returns {Array} Filtered articles.
     */
    filter(articles, criteria = {}) {
        return articles.filter(article => {
            for (const [key, value] of Object.entries(criteria)) {
                // Handle special cases or complex logic here
                if (key === 'keywords') {
                    // Simple keyword match in title or abstract
                    const keyword = value.toLowerCase();
                    const text = (article.title + ' ' + article.abstract).toLowerCase();
                    if (!text.includes(keyword)) return false;
                } else if (key === 'minYear') {
                    if (article.year < value) return false;
                } else if (article[key] !== value) {
                    // Exact match for other fields
                    return false;
                }
            }
            return true;
        });
    }

    /**
     * Search articles using a text query.
     * @param {Array} articles - The dataset.
     * @param {string} query - The search string.
     * @returns {Array} Matching articles sorted by relevance.
     */
    search(articles, query) {
        if (!query) return articles;
        
        const terms = query.toLowerCase().split(/\s+/);
        
        return articles.filter(article => {
            const text = (article.title + ' ' + article.abstract + ' ' + article.authors.join(' ')).toLowerCase();
            // AND logic: all terms must be present
            return terms.every(term => text.includes(term));
        });
    }

    /**
     * Sort articles.
     * @param {Array} articles 
     * @param {string} field - Field to sort by.
     * @param {boolean} ascending 
     */
    sort(articles, field = 'year', ascending = false) {
        return [...articles].sort((a, b) => {
            const valA = a[field];
            const valB = b[field];
            
            if (valA < valB) return ascending ? -1 : 1;
            if (valA > valB) return ascending ? 1 : -1;
            return 0;
        });
    }
}

// Export as Singleton
const queryEngine = new QueryEngine();
window.queryEngine = queryEngine;
export default queryEngine;
