/**
 * @file FilterBar.js
 * @description Component for filtering articles by keyword, year, and other criteria.
 * @module You/Human/FilterBar
 */

import repository from '../../Data/Repository.js';
import { articleCard } from '../Synergy/ArticleCard.js';
import logger from '../../Technology/Logger.js';

class FilterBar {
    constructor() {
        if (FilterBar.instance) {
            return FilterBar.instance;
        }
        FilterBar.instance = this;
        
        this.container = null;
        this.filters = {
            keyword: '',
            yearFrom: null,
            yearTo: null,
            openAccess: false,
            hasFullText: false
        };
        this.isVisible = false;
    }

    /**
     * Initialize the filter bar.
     */
    initialize() {
        this.container = document.getElementById('filter-bar-container');
        if (!this.container) {
            // Create the filter bar container if it doesn't exist
            // Look for it in the articles results section (now part of search/discover tab)
            const resultsSection = document.querySelector('.articles-results-section');
            if (resultsSection) {
                const filterContainer = document.createElement('div');
                filterContainer.id = 'filter-bar-container';
                filterContainer.style.display = 'none';
                
                // Insert after the header
                const header = resultsSection.querySelector('.articles-header');
                if (header) {
                    header.after(filterContainer);
                }
                this.container = filterContainer;
            }
        }
        
        logger.info('FilterBar initialized');
    }

    /**
     * Show the filter bar.
     */
    show() {
        if (!this.container) return;
        
        this.container.innerHTML = this._createFilterBarHTML();
        this.container.style.display = 'block';
        this.isVisible = true;
        
        // Attach event listeners
        this._attachEventListeners();
    }

    /**
     * Hide the filter bar.
     */
    hide() {
        if (!this.container) return;
        this.container.style.display = 'none';
        this.isVisible = false;
    }

    /**
     * Toggle the filter bar visibility.
     */
    toggle() {
        if (this.isVisible) {
            this.hide();
        } else {
            this.show();
        }
    }

    /**
     * Create the filter bar HTML.
     * Compatible with both Bootstrap and ATRIOM OS.
     * @private
     */
    _createFilterBarHTML() {
        const currentYear = new Date().getFullYear();
        
        return `
            <div class="filter-bar" style="padding: 12px; margin-bottom: 12px; background: var(--bg-input, #f8f9fa); border-radius: 8px; border: 1px solid var(--border-color, #dee2e6);">
                <div class="d-flex justify-between align-center mb-2" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                    <h6 style="margin: 0; font-size: 0.9rem; font-weight: 600;"><i class="fas fa-filter" style="margin-right: 8px;"></i>Filter Articles</h6>
                    <button class="btn btn-ghost btn-sm" onclick="window.filterBar.hide()" title="Close filter bar" style="padding: 4px 8px;">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                
                <div style="display: flex; flex-wrap: wrap; gap: 8px;">
                    <!-- Keyword Filter -->
                    <div style="flex: 1; min-width: 200px;">
                        <div class="input-group" style="display: flex;">
                            <span style="padding: 6px 10px; background: var(--border-color, #dee2e6); border: 1px solid var(--border-color, #dee2e6); border-radius: 4px 0 0 4px; font-size: 0.8rem;"><i class="fas fa-search"></i></span>
                            <input type="text" class="form-control form-input" id="filter-keyword" 
                                   placeholder="Filter by keyword..." 
                                   value="${this.filters.keyword}"
                                   style="border-radius: 0 4px 4px 0; flex: 1;">
                        </div>
                    </div>
                    
                    <!-- Year Range -->
                    <div style="display: flex; gap: 8px;">
                        <div class="input-group" style="display: flex; width: 120px;">
                            <span style="padding: 6px 8px; background: var(--border-color, #dee2e6); border: 1px solid var(--border-color, #dee2e6); border-radius: 4px 0 0 4px; font-size: 0.75rem;">From</span>
                            <input type="number" class="form-control form-input" id="filter-year-from" 
                                   placeholder="Year" min="1900" max="${currentYear}"
                                   value="${this.filters.yearFrom || ''}"
                                   style="border-radius: 0 4px 4px 0; width: 70px;">
                        </div>
                        <div class="input-group" style="display: flex; width: 120px;">
                            <span style="padding: 6px 8px; background: var(--border-color, #dee2e6); border: 1px solid var(--border-color, #dee2e6); border-radius: 4px 0 0 4px; font-size: 0.75rem;">To</span>
                            <input type="number" class="form-control form-input" id="filter-year-to" 
                                   placeholder="Year" min="1900" max="${currentYear}"
                                   value="${this.filters.yearTo || ''}"
                                   style="border-radius: 0 4px 4px 0; width: 70px;">
                        </div>
                    </div>
                </div>
                
                <!-- Checkboxes -->
                <div style="display: flex; flex-wrap: wrap; gap: 12px; margin-top: 10px;">
                    <label class="form-checkbox" style="display: flex; align-items: center; gap: 6px; cursor: pointer; font-size: 0.8rem;">
                        <input type="checkbox" id="filter-open-access" ${this.filters.openAccess ? 'checked' : ''} style="width: 14px; height: 14px;">
                        <span><i class="fas fa-lock-open" style="color: var(--accent-secondary, #28a745); margin-right: 4px;"></i>Open Access Only</span>
                    </label>
                    <label class="form-checkbox" style="display: flex; align-items: center; gap: 6px; cursor: pointer; font-size: 0.8rem;">
                        <input type="checkbox" id="filter-full-text" ${this.filters.hasFullText ? 'checked' : ''} style="width: 14px; height: 14px;">
                        <span><i class="fas fa-file-alt" style="color: var(--accent-primary, #007bff); margin-right: 4px;"></i>Has Full Text</span>
                    </label>
                </div>
                
                <!-- Action Buttons -->
                <div style="display: flex; gap: 8px; margin-top: 12px;">
                    <button class="btn btn-primary btn-sm" id="apply-filters-btn" style="flex: 1;">
                        <i class="fas fa-check" style="margin-right: 4px;"></i>Apply Filters
                    </button>
                    <button class="btn btn-ghost btn-sm" id="clear-filters-btn">
                        <i class="fas fa-undo" style="margin-right: 4px;"></i>Clear
                    </button>
                </div>
                
                <!-- Active Filters Summary -->
                <div id="active-filters-summary" style="margin-top: 8px; font-size: 0.8rem; color: var(--text-muted, #6c757d); display: none;">
                    <i class="fas fa-info-circle" style="margin-right: 4px;"></i>
                    <span id="filter-count">0</span> filter(s) active
                </div>
            </div>
        `;
    }

    /**
     * Attach event listeners to filter controls.
     * @private
     */
    _attachEventListeners() {
        // Apply filters button
        const applyBtn = document.getElementById('apply-filters-btn');
        if (applyBtn) {
            applyBtn.addEventListener('click', () => this.applyFilters());
        }
        
        // Clear filters button
        const clearBtn = document.getElementById('clear-filters-btn');
        if (clearBtn) {
            clearBtn.addEventListener('click', () => this.clearFilters());
        }
        
        // Enter key on keyword input
        const keywordInput = document.getElementById('filter-keyword');
        
        let debounceTimer;
        const autoApply = () => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => this.applyFilters(), 400); // 400ms debounce
        };

        if (keywordInput) {
            keywordInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    clearTimeout(debounceTimer);
                    this.applyFilters();
                }
            });
            keywordInput.addEventListener('input', autoApply);
        }

        // Year inputs auto-apply
        const yearFrom = document.getElementById('filter-year-from');
        const yearTo = document.getElementById('filter-year-to');
        if (yearFrom) yearFrom.addEventListener('input', autoApply);
        if (yearTo) yearTo.addEventListener('input', autoApply);

        // Checkboxes auto-apply instantly
        const openAccessCheck = document.getElementById('filter-open-access');
        const fullTextCheck = document.getElementById('filter-full-text');
        if (openAccessCheck) openAccessCheck.addEventListener('change', () => this.applyFilters());
        if (fullTextCheck) fullTextCheck.addEventListener('change', () => this.applyFilters());
    }

    /**
     * Apply the current filters.
     */
    async applyFilters() {
        // Read filter values
        this.filters.keyword = document.getElementById('filter-keyword')?.value.trim().toLowerCase() || '';
        this.filters.yearFrom = parseInt(document.getElementById('filter-year-from')?.value) || null;
        this.filters.yearTo = parseInt(document.getElementById('filter-year-to')?.value) || null;
        this.filters.openAccess = document.getElementById('filter-open-access')?.checked || false;
        this.filters.hasFullText = document.getElementById('filter-full-text')?.checked || false;
        
        // Get all articles from repository
        const allArticles = repository.getAll();
        
        // Apply filters
        const filtered = allArticles.filter(article => {
            // Keyword filter
            if (this.filters.keyword) {
                const searchText = [
                    article.title,
                    article.abstract,
                    article.authorString,
                    ...(article.keywords || [])
                ].join(' ').toLowerCase();
                
                if (!searchText.includes(this.filters.keyword)) {
                    return false;
                }
            }
            
            // Year range filter
            const year = article.pubYear || article.year;
            if (this.filters.yearFrom && year < this.filters.yearFrom) {
                return false;
            }
            if (this.filters.yearTo && year > this.filters.yearTo) {
                return false;
            }
            
            // Open access filter
            if (this.filters.openAccess && !article.isOpenAccess) {
                return false;
            }
            
            // Full text filter
            if (this.filters.hasFullText && !article.metrics?.pmcid) {
                return false;
            }
            
            return true;
        });
        
        // Update active filters summary
        this._updateFilterSummary();
        
        // Re-render the list
        const listContainer = document.getElementById('article-list-container');
        if (listContainer) {
            await articleCard.renderList(listContainer, filtered);
            
            // Update count display
            const countDisplay = document.getElementById('article-count-display');
            if (countDisplay) {
                countDisplay.innerHTML = `<span class="text-info"><i class="fas fa-filter me-1"></i>${filtered.length} of ${allArticles.length} articles</span>`;
            }
        }
        
        logger.info(`Filters applied: ${filtered.length} of ${allArticles.length} articles shown`);
    }

    /**
     * Clear all filters.
     */
    async clearFilters() {
        this.filters = {
            keyword: '',
            yearFrom: null,
            yearTo: null,
            openAccess: false,
            hasFullText: false
        };
        
        // Reset form inputs
        const keywordInput = document.getElementById('filter-keyword');
        if (keywordInput) keywordInput.value = '';
        
        const yearFromInput = document.getElementById('filter-year-from');
        if (yearFromInput) yearFromInput.value = '';
        
        const yearToInput = document.getElementById('filter-year-to');
        if (yearToInput) yearToInput.value = '';
        
        const openAccessCheck = document.getElementById('filter-open-access');
        if (openAccessCheck) openAccessCheck.checked = false;
        
        const fullTextCheck = document.getElementById('filter-full-text');
        if (fullTextCheck) fullTextCheck.checked = false;
        
        // Show all articles
        const allArticles = repository.getAll();
        const listContainer = document.getElementById('article-list-container');
        if (listContainer) {
            await articleCard.renderList(listContainer, allArticles);
            
            const countDisplay = document.getElementById('article-count-display');
            if (countDisplay) {
                countDisplay.innerHTML = `<span class="text-success"><i class="fas fa-check-circle me-1"></i>${allArticles.length} articles loaded</span>`;
            }
        }
        
        this._updateFilterSummary();
        logger.info('Filters cleared');
    }

    /**
     * Update the active filters summary.
     * @private
     */
    _updateFilterSummary() {
        const summary = document.getElementById('active-filters-summary');
        const countSpan = document.getElementById('filter-count');
        
        if (!summary || !countSpan) return;
        
        let activeCount = 0;
        if (this.filters.keyword) activeCount++;
        if (this.filters.yearFrom || this.filters.yearTo) activeCount++;
        if (this.filters.openAccess) activeCount++;
        if (this.filters.hasFullText) activeCount++;
        
        countSpan.textContent = activeCount;
        summary.style.display = activeCount > 0 ? 'block' : 'none';
    }
}

export const filterBar = new FilterBar();
window.filterBar = filterBar;
