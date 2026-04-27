/**
 * @file FullTextService.js
 * @description Service for fetching and parsing full-text XML from EuropePMC.
 * Extracts structured content including conclusions, sections, and figures.
 * @module Data/Acquisition/FullTextService
 */

import logger from '../Technology/Logger.js';

class FullTextService {
    constructor() {
        this.cache = new Map();
        this.baseUrl = 'https://www.ebi.ac.uk/europepmc/webservices/rest';
    }

    /**
     * Fetch full-text XML for an article.
     * @param {string} pmcid - The PMC ID (e.g., 'PMC1234567')
     * @returns {Promise<Document|null>} Parsed XML document or null
     */
    async fetchFullText(pmcid) {
        if (!pmcid || pmcid === 'N/A') {
            logger.warn('FullTextService: No PMCID provided');
            return null;
        }

        // Check cache
        if (this.cache.has(pmcid)) {
            logger.debug(`FullTextService: Returning cached XML for ${pmcid}`);
            return this.cache.get(pmcid);
        }

        const url = `${this.baseUrl}/${pmcid}/fullTextXML`;

        try {
            logger.info(`FullTextService: Fetching XML for ${pmcid}...`);
            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const xmlText = await response.text();
            const parser = new DOMParser();
            const xmlDoc = parser.parseFromString(xmlText, 'application/xml');

            // Check for parse errors
            const parseError = xmlDoc.querySelector('parsererror');
            if (parseError) {
                throw new Error('XML parse error');
            }

            // Cache the result
            this.cache.set(pmcid, xmlDoc);
            logger.info(`FullTextService: Successfully fetched XML for ${pmcid}`);
            
            return xmlDoc;

        } catch (error) {
            logger.error(`FullTextService: Failed to fetch XML for ${pmcid}`, error);
            return null;
        }
    }

    /**
     * Extract conclusions from a full-text XML document.
     * @param {Document} xmlDoc - Parsed XML document
     * @returns {string|null} HTML string of conclusions or null
     */
    extractConclusions(xmlDoc) {
        if (!xmlDoc) return null;

        // Try different section title patterns for conclusions
        const conclusionPatterns = [
            'conclusion', 'conclusions', 'concluding remarks',
            'summary', 'final remarks', 'discussion and conclusions'
        ];

        // Look for sec elements with title matching conclusion patterns
        const sections = xmlDoc.querySelectorAll('sec');
        
        for (const section of sections) {
            const title = section.querySelector('title');
            if (title) {
                const titleText = title.textContent.toLowerCase().trim();
                if (conclusionPatterns.some(p => titleText.includes(p))) {
                    return this._sectionToHTML(section);
                }
            }
        }

        // Fallback: look for a sec with sec-type="conclusions"
        const conclusionSec = xmlDoc.querySelector('sec[sec-type="conclusions"]');
        if (conclusionSec) {
            return this._sectionToHTML(conclusionSec);
        }

        return null;
    }

    /**
     * Extract all section structure from XML for AI wizard.
     * @param {Document} xmlDoc - Parsed XML document
     * @returns {Array} Array of section objects {id, title, content, wordCount}
     */
    extractSections(xmlDoc) {
        if (!xmlDoc) return [];

        const sections = [];
        const secs = xmlDoc.querySelectorAll('body > sec, article > body > sec');

        secs.forEach((sec, index) => {
            const title = sec.querySelector(':scope > title');
            const titleText = title ? title.textContent.trim() : `Section ${index + 1}`;
            const content = this._sectionToText(sec);
            
            sections.push({
                id: `sec-${index}`,
                title: titleText,
                content: content,
                wordCount: content.split(/\s+/).length
            });
        });

        return sections;
    }

    /**
     * Extract abstract from XML.
     * @param {Document} xmlDoc 
     * @returns {string|null}
     */
    extractAbstract(xmlDoc) {
        if (!xmlDoc) return null;
        
        const abstract = xmlDoc.querySelector('abstract');
        if (abstract) {
            return this._sectionToText(abstract);
        }
        return null;
    }

    /**
     * Convert XML section to HTML string.
     * @private
     */
    _sectionToHTML(section) {
        if (!section) return '';

        let html = '';
        const paragraphs = section.querySelectorAll('p');
        
        paragraphs.forEach(p => {
            const text = this._sanitizeText(p.textContent);
            html += `<p>${text}</p>`;
        });

        return html || this._sanitizeText(section.textContent);
    }

    /**
     * Convert XML section to plain text.
     * @private
     */
    _sectionToText(section) {
        if (!section) return '';
        return this._sanitizeText(section.textContent);
    }

    /**
     * Sanitize text content.
     * @private
     */
    _sanitizeText(text) {
        return text
            .replace(/\s+/g, ' ')
            .trim();
    }

    /**
     * Clear the cache.
     */
    clearCache() {
        this.cache.clear();
        logger.info('FullTextService: Cache cleared');
    }
}

const fullTextService = new FullTextService();
export default fullTextService;

