/**
 * @file CitationEngine.js
 * @description Generates citation strings in various formats (APA, MLA, BibTeX).
 * @module Informatics/CitationEngine
 */

import logger from '../Technology/Logger.js';

class CitationEngine {
    /**
     * Generate a citation for an article.
     * @param {Object} article - The article object.
     * @param {string} format - 'apa', 'mla', 'bibtex'.
     * @returns {string} The formatted citation.
     */
    generate(article, format = 'apa') {
        if (!article) return '';

        switch (format.toLowerCase()) {
            case 'apa':
                return this._toAPA(article);
            case 'mla':
                return this._toMLA(article);
            case 'bibtex':
                return this._toBibTeX(article);
            default:
                logger.warn(`CitationEngine: Unknown format '${format}', defaulting to APA.`);
                return this._toAPA(article);
        }
    }

    _toAPA(article) {
        // Author, A. A. (Year). Title of article. Source. DOI/URL
        const authors = this._formatAuthorsAPA(article.authors);
        const year = article.year ? `(${article.year})` : '(n.d.)';
        const title = article.title;
        const source = article.source;
        const doi = article.doi ? `https://doi.org/${article.doi}` : article.url;

        return `${authors} ${year}. ${title}. ${source}. ${doi}`;
    }

    _toMLA(article) {
        // Author. "Title of Article." Source, Year, URL.
        const authors = this._formatAuthorsMLA(article.authors);
        const title = `"${article.title}."`;
        const source = article.source;
        const year = article.year ? `${article.year},` : '';
        const url = article.url;

        return `${authors} ${title} ${source}, ${year} ${url}.`;
    }

    _toBibTeX(article) {
        const id = article.id.replace(/[^a-zA-Z0-9]/g, '');
        const authors = article.authors.join(' and ');
        
        return `@article{${id},
  author = {${authors}},
  title = {${article.title}},
  journal = {${article.source}},
  year = {${article.year || ''}},
  doi = {${article.doi || ''}},
  url = {${article.url || ''}}
}`;
    }

    _formatAuthorsAPA(authors) {
        if (!authors || authors.length === 0) return 'Unknown Author.';
        if (authors.length > 20) return `${authors[0]} et al.`;
        return authors.join(', ') + '.';
    }

    _formatAuthorsMLA(authors) {
        if (!authors || authors.length === 0) return 'Unknown Author.';
        if (authors.length > 2) return `${authors[0]}, et al.`;
        return authors.join(', ') + '.';
    }
}

// Export as Singleton
const citationEngine = new CitationEngine();
window.citationEngine = citationEngine;
export default citationEngine;
