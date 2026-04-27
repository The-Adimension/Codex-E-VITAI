/**
 * @file ContentAnalyzer.js
 * @description Performs statistical analysis on text content.
 * Calculates reading time, word count, and extracts keywords.
 * @module Informatics/Analysis/ContentAnalyzer
 */

import logger from '../Technology/Logger.js';

class ContentAnalyzer {
    /**
     * Analyze text content.
     * @param {string} text - The text to analyze.
     * @returns {Object} Analysis results.
     */
    analyze(text) {
        if (!text) return { wordCount: 0, readingTime: 0, keywords: [] };

        const cleanText = text.trim();
        const words = cleanText.split(/\s+/);
        const wordCount = words.length;
        
        // Average reading speed: 200 words per minute
        const readingTimeMinutes = Math.ceil(wordCount / 200);

        return {
            wordCount,
            readingTime: `${readingTimeMinutes} min read`,
            keywords: this._extractKeywords(words)
        };
    }

    /**
     * Simple frequency-based keyword extraction.
     * @private
     */
    _extractKeywords(words) {
        const stopWords = new Set(['the', 'and', 'is', 'in', 'to', 'of', 'a', 'for', 'on', 'with', 'as', 'by', 'at', 'an', 'be', 'this', 'that', 'from', 'or', 'are']);
        const frequency = {};

        words.forEach(word => {
            const w = word.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (w.length > 3 && !stopWords.has(w)) {
                frequency[w] = (frequency[w] || 0) + 1;
            }
        });

        return Object.entries(frequency)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(entry => entry[0]);
    }
}

// Export as Singleton
const contentAnalyzer = new ContentAnalyzer();
window.contentAnalyzer = contentAnalyzer;
export default contentAnalyzer;
