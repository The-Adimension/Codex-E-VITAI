/**
 * @file CSVSerializer.js
 * @description Comprehensive CSV serializer for full data export.
 * Includes ALL data forms: source data, engineered data, AI summaries, and timestamps.
 * @module Data/Serialization/Formats/CSVSerializer
 * 
 * DEITY Framework: Data > Serialization
 */

import BaseSerializer from './BaseSerializer.js';

class CSVSerializer extends BaseSerializer {
    constructor() {
        super('csv', 'text/csv');
        
        /**
         * Complete column definitions with metadata
         * Each column has: key, label, category, extractor function
         */
        this.columnDefinitions = [
            // === IDENTIFIERS ===
            { key: 'id', label: 'ID', category: 'identifiers' },
            { key: 'pmid', label: 'PMID', category: 'identifiers', extract: (a) => a.metrics?.pmid || a.pmid || '' },
            { key: 'pmcid', label: 'PMCID', category: 'identifiers', extract: (a) => a.metrics?.pmcid || a.pmcid || '' },
            { key: 'doi', label: 'DOI', category: 'identifiers' },
            
            // === CORE METADATA ===
            { key: 'title', label: 'Title', category: 'core' },
            { key: 'authorString', label: 'Authors', category: 'core', extract: (a) => a.authorString || a.authors?.join('; ') || '' },
            { key: 'authorCount', label: 'Author Count', category: 'core', extract: (a) => a.authorList?.length || a.authors?.length || 0 },
            { key: 'firstAuthor', label: 'First Author', category: 'core', extract: (a) => {
                if (a.authorList?.[0]) {
                    return a.authorList[0].fullName || `${a.authorList[0].firstName || ''} ${a.authorList[0].lastName || ''}`.trim();
                }
                return a.authors?.[0] || '';
            }},
            { key: 'firstAuthorAffiliation', label: 'First Author Affiliation', category: 'core', extract: (a) => a.authorList?.[0]?.affiliation || '' },
            
            // === PUBLICATION INFO ===
            { key: 'year', label: 'Year', category: 'publication', extract: (a) => a.pubYear || a.year || '' },
            { key: 'pubDate', label: 'Publication Date', category: 'publication', extract: (a) => a.journalInfo?.printPublicationDate || a.date || '' },
            { key: 'journal', label: 'Journal', category: 'publication', extract: (a) => a.journalTitle || a.journalInfo?.journal || '' },
            { key: 'journalISSN', label: 'Journal ISSN', category: 'publication', extract: (a) => a.journalInfo?.issn || '' },
            { key: 'volume', label: 'Volume', category: 'publication', extract: (a) => a.journalInfo?.volume || '' },
            { key: 'issue', label: 'Issue', category: 'publication', extract: (a) => a.journalInfo?.issue || '' },
            { key: 'pages', label: 'Pages', category: 'publication', extract: (a) => a.pageInfo || '' },
            { key: 'articleType', label: 'Article Type', category: 'publication', extract: (a) => a.pubTypeList?.[0] || a.pubType || '' },
            
            // === ACCESS & AVAILABILITY ===
            { key: 'isOpenAccess', label: 'Open Access', category: 'access', extract: (a) => a.isOpenAccess ? 'Yes' : 'No' },
            { key: 'pdfUrl', label: 'PDF URL', category: 'access' },
            { key: 'url', label: 'Source URL', category: 'access' },
            { key: 'fullTextUrls', label: 'Full Text URLs', category: 'access', extract: (a) => {
                if (Array.isArray(a.fullTextUrls)) {
                    return a.fullTextUrls.map(u => typeof u === 'object' ? u.url : u).join('; ');
                }
                return '';
            }},
            
            // === CONTENT ===
            { key: 'abstract', label: 'Abstract', category: 'content' },
            { key: 'abstractWordCount', label: 'Abstract Word Count', category: 'content', extract: (a) => a.abstract ? a.abstract.split(/\s+/).length : 0 },
            { key: 'keywords', label: 'Keywords', category: 'content', extract: (a) => Array.isArray(a.keywords) ? a.keywords.join('; ') : '' },
            
            // === METRICS ===
            { key: 'citations', label: 'Citation Count', category: 'metrics' },
            { key: 'source', label: 'Data Source', category: 'metrics' },
            
            // === AI SUMMARIES ===
            { key: 'aiSummaryText', label: 'AI Summary', category: 'ai', extract: (a) => a.aiSummary?.text || '' },
            { key: 'aiSummaryMethod', label: 'AI Summary Method', category: 'ai', extract: (a) => a.aiSummary?.method || '' },
            { key: 'aiSummaryTimestamp', label: 'AI Summary Timestamp', category: 'ai', extract: (a) => a.aiSummary?.timestamp || '' },
            
            // === TIMESTAMPS ===
            { key: 'loadedAt', label: 'Loaded At', category: 'timestamps', extract: (a) => a.loadedAt || a._loadedAt || '' },
            { key: 'updatedAt', label: 'Updated At', category: 'timestamps', extract: (a) => a.updatedAt || a._updatedAt || '' },
            
            // === FULL AUTHOR LIST (JSON) ===
            { key: 'authorListJSON', label: 'Author List (JSON)', category: 'extended', extract: (a) => {
                if (a.authorList?.length > 0) {
                    return JSON.stringify(a.authorList);
                }
                return '';
            }},
            
            // === RAW DATA ===
            { key: 'rawSourceData', label: 'Raw Source Fields (JSON)', category: 'raw', extract: (a) => {
                // Include any non-standard fields that came from the source
                const standardKeys = new Set([
                    'id', 'title', 'authors', 'authorString', 'authorList', 'year', 'pubYear', 'date',
                    'doi', 'abstract', 'url', 'citations', 'metrics', 'source', 'journalInfo', 'journalTitle',
                    'keywords', 'pdfUrl', 'fullTextUrls', 'isOpenAccess', 'pubTypeList', 'pubType', 'pageInfo',
                    'aiSummary', 'loadedAt', 'updatedAt', '_loadedAt', '_updatedAt'
                ]);
                const extra = {};
                for (const key of Object.keys(a)) {
                    if (!standardKeys.has(key) && a[key] !== undefined && a[key] !== null) {
                        extra[key] = a[key];
                    }
                }
                return Object.keys(extra).length > 0 ? JSON.stringify(extra) : '';
            }}
        ];
    }

    /**
     * Serialize articles to comprehensive CSV
     * @param {Array|Object} data - Articles to export
     * @param {Object} options - Export options
     * @returns {string} CSV content
     */
    serialize(data, options = {}) {
        const items = Array.isArray(data) ? data : [data];
        if (items.length === 0) return '';

        const {
            columns = 'all', // 'all', 'basic', 'extended', or array of column keys
            includeRaw = true,
            includeAI = true,
            includeTimestamps = true
        } = options;

        // Determine which columns to include
        let selectedColumns = this.columnDefinitions;
        
        if (columns === 'basic') {
            selectedColumns = this.columnDefinitions.filter(c => 
                ['identifiers', 'core', 'publication', 'metrics'].includes(c.category)
            );
        } else if (columns === 'extended') {
            selectedColumns = this.columnDefinitions.filter(c => c.category !== 'raw');
        } else if (Array.isArray(columns)) {
            selectedColumns = this.columnDefinitions.filter(c => columns.includes(c.key));
        }

        // Apply additional filters
        if (!includeRaw) {
            selectedColumns = selectedColumns.filter(c => c.category !== 'raw');
        }
        if (!includeAI) {
            selectedColumns = selectedColumns.filter(c => c.category !== 'ai');
        }
        if (!includeTimestamps) {
            selectedColumns = selectedColumns.filter(c => c.category !== 'timestamps');
        }

        // Build CSV with header disclaimer
        const disclaimer = [
            '# VITAI Export - Research Use Only',
            '# DISCLAIMER: VITAI is NOT a medical device. AI summaries are experimental. For research purposes only.',
            '# Copyright © 2025 The Adimension. All rights reserved.',
            '# Export Date: ' + new Date().toISOString(),
            ''
        ].join('\n');
        
        const headers = selectedColumns.map(c => c.label);
        let csv = disclaimer + headers.map(h => this._escapeCSV(h)).join(',') + '\n';

        // Add rows
        items.forEach(item => {
            const row = selectedColumns.map(col => {
                let val;
                
                if (col.extract) {
                    val = col.extract(item);
                } else {
                    val = item[col.key];
                }
                
                // Handle arrays
                if (Array.isArray(val)) {
                    val = val.join('; ');
                }
                
                // Handle null/undefined
                if (val === null || val === undefined) {
                    val = '';
                }

                return this._escapeCSV(String(val));
            });
            csv += row.join(',') + '\n';
        });

        return csv;
    }

    /**
     * Escape and format value for CSV
     * @private
     */
    _escapeCSV(str) {
        if (!str) return '';
        
        // Always wrap in quotes if contains special chars
        if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
            return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
    }

    /**
     * Get available column definitions for UI
     * @returns {Array} Column definitions with metadata
     */
    getColumnDefinitions() {
        return this.columnDefinitions.map(c => ({
            key: c.key,
            label: c.label,
            category: c.category
        }));
    }

    /**
     * Get columns grouped by category
     * @returns {Object} Columns organized by category
     */
    getColumnsByCategory() {
        const grouped = {};
        this.columnDefinitions.forEach(col => {
            if (!grouped[col.category]) {
                grouped[col.category] = [];
            }
            grouped[col.category].push({ key: col.key, label: col.label });
        });
        return grouped;
    }
}

export default CSVSerializer;
