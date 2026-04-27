/**
 * @file JSONSerializer.js
 * @description Comprehensive JSON serializer with full metadata, timestamps, and export context.
 * Produces structured exports with complete provenance information.
 * @module Data/Serialization/Formats/JSONSerializer
 * 
 * DEITY Framework: Data > Serialization
 */

import BaseSerializer from './BaseSerializer.js';

class JSONSerializer extends BaseSerializer {
    constructor() {
        super('json', 'application/json');
        this.version = '2.0.0';
    }

    /**
     * Serialize data to comprehensive JSON with full metadata
     * @param {Array|Object} data - Articles or data to export
     * @param {Object} options - Export options
     * @returns {string} JSON string
     */
    serialize(data, options = {}) {
        const items = Array.isArray(data) ? data : [data];
        const timestamp = new Date().toISOString();
        
        const {
            includeMetadata = true,
            includeStatistics = true,
            includeRawData = true,
            searchQuery = null,
            searchFilters = null,
            prettyPrint = true,
            sessionInfo = null,
            mode = 'complete'
        } = options;

        // Build the export document
        const exportDocument = {
            // === LEGAL DISCLAIMER ===
            _disclaimer: {
                notice: 'VITAI Export - Research Use Only',
                warnings: [
                    'VITAI is NOT a medical device and is not intended for clinical decision-making.',
                    'AI-generated summaries are experimental and should be verified against original sources.',
                    'This export is for research and educational purposes only.',
                    'No personal data was collected or transmitted during this session.'
                ],
                copyright: '© 2025 The Adimension. All rights reserved.',
                version: 'VITAI 3.0 Pre-release'
            },
            
            // === EXPORT METADATA ===
            _export: {
                version: this.version,
                format: 'VITAI-JSON',
                timestamp: timestamp,
                generator: 'VITAI Research Platform',
                totalRecords: items.length,
                mode: mode,
                exportOptions: {
                    includeMetadata,
                    includeStatistics,
                    includeRawData
                }
            }
        };

        // === SESSION INFO (if provided) ===
        if (sessionInfo) {
            exportDocument._session = {
                searchQuery: sessionInfo.searchQuery || null,
                exportDate: sessionInfo.exportDate || timestamp,
                userNotes: sessionInfo.userNotes || null,
                vitaiVersion: sessionInfo.vitaiVersion || '3.0',
                totalArticlesInSession: sessionInfo.totalArticles || items.length,
                articlesExported: sessionInfo.selectedCount > 0 ? sessionInfo.selectedCount : items.length
            };
        }

        // === SEARCH CONTEXT (if provided) ===
        if (searchQuery || searchFilters) {
            exportDocument._searchContext = {
                query: searchQuery,
                filters: searchFilters,
                resultsCount: items.length,
                executedAt: timestamp
            };
        }

        // === STATISTICS ===
        if (includeStatistics && items.length > 0) {
            exportDocument._statistics = this._generateStatistics(items);
        }

        // === DATA SCHEMA ===
        if (includeMetadata) {
            exportDocument._schema = {
                type: 'article',
                version: '2.0',
                fields: this._getSchemaDescription()
            };
        }

        // === ARTICLES ===
        exportDocument.articles = items.map(article => {
            const enriched = this._enrichArticle(article, { includeRawData });
            return enriched;
        });

        // Serialize
        return prettyPrint 
            ? JSON.stringify(exportDocument, null, 2)
            : JSON.stringify(exportDocument);
    }

    /**
     * Enrich article with computed fields and proper structure
     * @private
     */
    _enrichArticle(article, options) {
        const { includeRawData } = options;
        
        // Standard fields in a consistent order
        const enriched = {
            // Identifiers
            id: article.id,
            identifiers: {
                pmid: article.metrics?.pmid || article.pmid || null,
                pmcid: article.metrics?.pmcid || article.pmcid || null,
                doi: article.doi || null
            },
            
            // Core metadata
            title: article.title || null,
            authors: {
                string: article.authorString || article.authors?.join(', ') || null,
                count: article.authorList?.length || article.authors?.length || 0,
                list: article.authorList || null
            },
            
            // Publication info
            publication: {
                year: article.pubYear || article.year || null,
                date: article.journalInfo?.printPublicationDate || article.date || null,
                journal: {
                    title: article.journalTitle || article.journalInfo?.journal || null,
                    issn: article.journalInfo?.issn || null,
                    volume: article.journalInfo?.volume || null,
                    issue: article.journalInfo?.issue || null
                },
                pages: article.pageInfo || null,
                type: article.pubTypeList?.[0] || article.pubType || null
            },
            
            // Content
            content: {
                abstract: article.abstract || null,
                abstractWordCount: article.abstract ? article.abstract.split(/\s+/).length : 0,
                keywords: article.keywords || []
            },
            
            // Access
            access: {
                isOpenAccess: article.isOpenAccess || false,
                pdfUrl: article.pdfUrl || null,
                sourceUrl: article.url || null,
                fullTextUrls: article.fullTextUrls || []
            },
            
            // Metrics
            metrics: {
                citations: article.citations || 0,
                source: article.source || null,
                ...article.metrics
            },
            
            // AI Data
            ai: article.aiSummary ? {
                summary: {
                    text: article.aiSummary.text,
                    method: article.aiSummary.method,
                    methodLabel: article.aiSummary.methodLabel || null,
                    source: article.aiSummary.source || 'abstract',
                    generatedAt: article.aiSummary.timestamp
                }
            } : null,
            
            // Timestamps
            timestamps: {
                loadedAt: article.loadedAt || article._loadedAt || null,
                updatedAt: article.updatedAt || article._updatedAt || null,
                summarizedAt: article.aiSummary?.timestamp || null
            }
        };

        // Include raw source data if requested
        if (includeRawData) {
            const standardKeys = new Set([
                'id', 'title', 'authors', 'authorString', 'authorList', 'year', 'pubYear', 'date',
                'doi', 'abstract', 'url', 'citations', 'metrics', 'source', 'journalInfo', 'journalTitle',
                'keywords', 'pdfUrl', 'fullTextUrls', 'isOpenAccess', 'pubTypeList', 'pubType', 'pageInfo',
                'aiSummary', 'loadedAt', 'updatedAt', '_loadedAt', '_updatedAt', 'pmid', 'pmcid'
            ]);
            
            const rawFields = {};
            for (const key of Object.keys(article)) {
                if (!standardKeys.has(key) && article[key] !== undefined && article[key] !== null) {
                    rawFields[key] = article[key];
                }
            }
            
            if (Object.keys(rawFields).length > 0) {
                enriched._rawSourceFields = rawFields;
            }
        }

        return enriched;
    }

    /**
     * Generate statistics for the export
     * @private
     */
    _generateStatistics(articles) {
        const years = articles.map(a => a.pubYear || a.year).filter(Boolean);
        const citations = articles.map(a => a.citations || 0);
        const sources = articles.map(a => a.source).filter(Boolean);
        const journals = articles.map(a => a.journalTitle || a.journalInfo?.journal).filter(Boolean);
        
        // Count by source
        const sourceCount = {};
        sources.forEach(s => {
            sourceCount[s] = (sourceCount[s] || 0) + 1;
        });

        // Count by year
        const yearCount = {};
        years.forEach(y => {
            yearCount[y] = (yearCount[y] || 0) + 1;
        });

        // Top journals
        const journalCount = {};
        journals.forEach(j => {
            journalCount[j] = (journalCount[j] || 0) + 1;
        });
        const topJournals = Object.entries(journalCount)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .map(([name, count]) => ({ name, count }));

        return {
            totalArticles: articles.length,
            openAccess: articles.filter(a => a.isOpenAccess).length,
            withAbstract: articles.filter(a => a.abstract).length,
            withAISummary: articles.filter(a => a.aiSummary?.text).length,
            withFullText: articles.filter(a => a.metrics?.pmcid || a.pmcid).length,
            citations: {
                total: citations.reduce((a, b) => a + b, 0),
                average: citations.length > 0 ? Math.round(citations.reduce((a, b) => a + b, 0) / citations.length * 10) / 10 : 0,
                max: Math.max(...citations, 0),
                min: Math.min(...citations.filter(c => c > 0), 0)
            },
            yearRange: years.length > 0 ? {
                earliest: Math.min(...years.map(Number).filter(n => !isNaN(n))),
                latest: Math.max(...years.map(Number).filter(n => !isNaN(n)))
            } : null,
            bySource: sourceCount,
            byYear: yearCount,
            topJournals: topJournals,
            uniqueJournals: new Set(journals).size
        };
    }

    /**
     * Get schema description for documentation
     * @private
     */
    _getSchemaDescription() {
        return {
            identifiers: 'PMID, PMCID, DOI identifiers',
            authors: 'Author information including full list with affiliations',
            publication: 'Journal, year, volume, issue, pages',
            content: 'Abstract and keywords',
            access: 'Open access status and URLs',
            metrics: 'Citation counts and source information',
            ai: 'AI-generated summaries with method and timestamp',
            timestamps: 'Data loading and processing timestamps',
            _rawSourceFields: 'Additional fields from original data source'
        };
    }

    /**
     * Parse a VITAI JSON export back to articles array
     * @param {string} jsonString - JSON export content
     * @returns {Array} Articles array
     */
    parse(jsonString) {
        try {
            const data = JSON.parse(jsonString);
            
            // Handle VITAI export format
            if (data._export && data.articles) {
                return data.articles;
            }
            
            // Handle plain array
            if (Array.isArray(data)) {
                return data;
            }
            
            // Single object
            return [data];
        } catch (error) {
            throw new Error(`Failed to parse JSON: ${error.message}`);
        }
    }
}

export default JSONSerializer;
