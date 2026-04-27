/**
 * @file ExportRegistry.js
 * @description Comprehensive export management with support for JSON, CSV, and PDF formats.
 * Handles full system exports with AI summaries, timestamps, and complete data provenance.
 * @module Data/Serialization/ExportRegistry
 * 
 * DEITY Framework: Data > Serialization
 */

import logger from '../Technology/Logger.js';
import JSONSerializer from './Formats/JSONSerializer.js?v=c1prov3';
import CSVSerializer from './Formats/CSVSerializer.js';
import PDFSerializer from './Formats/PDFSerializer.js';
import fileSaver from '../Technology/FileSaver.js';
import repository from './Repository.js';

class ExportRegistry {
    constructor() {
        this.serializers = new Map();
        this.summaryStore = new Map(); // Store AI summaries by article ID
        this._registerDefaults();
    }

    _registerDefaults() {
        this.register('json', new JSONSerializer());
        this.register('csv', new CSVSerializer());
        this.register('pdf', new PDFSerializer());
    }

    register(format, serializer) {
        this.serializers.set(format.toLowerCase(), serializer);
        logger.info(`ExportRegistry: Registered ${format} serializer`);
    }

    /**
     * Store an AI summary for an article
     * @param {string} articleId - Article ID (PMID, DOI, or internal ID)
     * @param {Object} summaryData - Summary data object
     */
    storeSummary(articleId, summaryData) {
        if (!articleId || !summaryData) return;
        
        const summaryEntry = {
            text: summaryData.text || summaryData.summary || '',
            method: summaryData.method || summaryData.methodId || 'unknown',
            methodLabel: summaryData.methodLabel || summaryData.methodName || null,
            timestamp: summaryData.timestamp || new Date().toISOString(),
            modelName: summaryData.modelName || null,
            // Provenance: which part of the article the summary was derived
            // from ('abstract' | 'full-text'). Required for medical-research
            // export integrity — must never be silently dropped.
            source: summaryData.source || 'abstract'
        };
        
        this.summaryStore.set(String(articleId), summaryEntry);
        logger.debug(`ExportRegistry: Stored summary for article ${articleId}`);
    }

    /**
     * Get stored summary for an article
     * @param {string} articleId - Article ID
     * @returns {Object|null} Summary data or null
     */
    getSummary(articleId) {
        return this.summaryStore.get(String(articleId)) || null;
    }

    /**
     * Inject stored summaries into articles
     * @param {Array} articles - Articles array
     * @returns {Array} Articles with AI summaries injected
     */
    injectSummaries(articles) {
        return articles.map(article => {
            const id = article.id || article.metrics?.pmid || article.doi;
            const summary = this.getSummary(id);
            
            if (summary && !article.aiSummary) {
                return { ...article, aiSummary: summary };
            }
            return article;
        });
    }

    /**
     * Export data to a file
     * @param {Array|Object} data - The data to export
     * @param {string} format - 'json', 'csv', or 'pdf'
     * @param {string} filename - Base filename (without extension)
     * @param {Object} options - Export options
     */
    exportData(data, format, filename = 'vitai_export', options = {}) {
        const serializer = this.serializers.get(format.toLowerCase());
        
        if (!serializer) {
            logger.error(`ExportRegistry: Unknown format '${format}'`);
            throw new Error(`Unknown export format: ${format}`);
        }

        try {
            // Inject AI summaries if not already present
            const items = Array.isArray(data) ? data : [data];
            const enrichedData = this.injectSummaries(items);

            // Handle PDF specially (opens print dialog)
            if (format.toLowerCase() === 'pdf') {
                serializer.exportToPDF(enrichedData, options);
                logger.info(`ExportRegistry: Opened PDF export for ${filename}`);
                return;
            }

            // Standard file export
            const content = serializer.serialize(enrichedData, options);
            const fullFilename = `${filename}.${serializer.extension}`;
            fileSaver.saveText(content, fullFilename, serializer.mimeType);
            logger.info(`ExportRegistry: Exported ${fullFilename} (${items.length} items)`);
            
        } catch (error) {
            logger.error('ExportRegistry: Export failed', error);
            throw error;
        }
    }

    /**
     * Full system export - exports ALL data in repository with all summaries
     * @param {string} format - Export format
     * @param {Object} options - Export options
     */
    exportAll(format = 'json', options = {}) {
        const articles = repository.getAll();
        const enrichedArticles = this.injectSummaries(articles);
        
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const filename = options.filename || `vitai_full_export_${timestamp}`;
        
        this.exportData(enrichedArticles, format, filename, {
            ...options,
            includeRawData: true,
            includeAI: true,
            includeTimestamps: true,
            includeMetadata: true,
            includeStatistics: true
        });
        
        logger.info(`ExportRegistry: Full system export completed (${articles.length} articles)`);
    }

    /**
     * Export selected articles
     * @param {Array<string>} articleIds - Array of article IDs to export
     * @param {string} format - Export format
     * @param {Object} options - Export options
     */
    exportSelected(articleIds, format = 'json', options = {}) {
        const articles = articleIds
            .map(id => repository.getById(id))
            .filter(Boolean);
        
        if (articles.length === 0) {
            logger.warn('ExportRegistry: No articles found for selected IDs');
            return;
        }
        
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const filename = options.filename || `vitai_selected_${timestamp}`;
        
        this.exportData(articles, format, filename, options);
    }

    /**
     * Export search results with context
     * @param {Array} articles - Search result articles
     * @param {string} query - Search query used
     * @param {Object} filters - Applied filters
     * @param {string} format - Export format
     * @param {Object} options - Additional options
     */
    exportSearchResults(articles, query, filters = {}, format = 'json', options = {}) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const safeQuery = query.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 30);
        const filename = options.filename || `vitai_search_${safeQuery}_${timestamp}`;
        
        this.exportData(articles, format, filename, {
            ...options,
            searchQuery: query,
            searchFilters: filters
        });
    }

    /**
     * Get available export formats with descriptions
     * @returns {Array} Format information
     */
    getAvailableFormats() {
        return [
            {
                id: 'json',
                name: 'JSON',
                extension: 'json',
                description: 'Full structured data with metadata and statistics',
                icon: 'fas fa-code'
            },
            {
                id: 'csv',
                name: 'CSV',
                extension: 'csv',
                description: 'Spreadsheet-compatible format with all fields',
                icon: 'fas fa-file-csv'
            },
            {
                id: 'pdf',
                name: 'PDF',
                extension: 'pdf',
                description: 'Print-ready document with formatted articles',
                icon: 'fas fa-file-pdf'
            }
        ];
    }

    /**
     * Get CSV column options for UI configuration
     * @returns {Object} Column configuration
     */
    getCSVColumnOptions() {
        const csvSerializer = this.serializers.get('csv');
        if (csvSerializer && typeof csvSerializer.getColumnsByCategory === 'function') {
            return csvSerializer.getColumnsByCategory();
        }
        return {};
    }

    /**
     * Clear all stored summaries
     */
    clearSummaries() {
        this.summaryStore.clear();
        logger.info('ExportRegistry: Cleared all stored summaries');
    }

    /**
     * Get export statistics
     * @returns {Object} Export stats
     */
    getStats() {
        return {
            storedSummaries: this.summaryStore.size,
            availableFormats: this.serializers.size,
            repositoryArticles: repository.getAll().length
        };
    }
}

// Export as Singleton
const exportRegistry = new ExportRegistry();
window.exportRegistry = exportRegistry;
export default exportRegistry;
