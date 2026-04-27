import sourceRegistry from '../../Data/SourceRegistry.js';
import repository from '../../Data/Repository.js';
import searchCache from '../../Data/SearchCache.js';
import { articleCard } from '../Synergy/ArticleCard.js';
import { toastNotification } from './ToastNotification.js';
import logger from '../../Technology/Logger.js';

/**
 * Publication type category mappings
 * Maps consolidated UI categories to actual EuropePMC publication types
 */
const PUBTYPE_MAPPING = {
    'original': ['research-article', 'clinical-trial'],
    'review': ['review', 'systematic-review', 'meta-analysis', 'editorial', 'guideline'],
    'case': ['case-report', 'case-reports']
};

/**
 * SearchController.js
 * Handles search interactions, data fetching, and result rendering.
 * Uses Query Builder UI to construct EuropePMC queries.
 */
export class SearchController {
    constructor() {
        if (SearchController.instance) {
            return SearchController.instance;
        }
        SearchController.instance = this;
        
        // Availability filter mappings
        this.availabilityMapping = {
            'open-access': 'OPEN_ACCESS:Y',
            'has-fulltext': 'HAS_FT:Y',
            'abstract-only': 'HAS_FT:N'
        };
        
        // Track last searched query to avoid duplicate API calls
        this.lastSearchedQuery = null;
        this.lastTotalHits = null;
    }

    initialize() {
        this._attachSearchListeners();
        this._attachDisplayOptionListeners();
        this._attachQueryBuilderListeners();
        
        // Auto-run preview search on load to show initial total hits
        this._runInitialPreview();
        
        logger.info('SearchController initialized');
    }

    _attachSearchListeners() {
        const loadBtn = document.getElementById('load-publications-btn');
        if (loadBtn) {
            loadBtn.addEventListener('click', () => this.handleSearch());
        }
    }

    _attachDisplayOptionListeners() {
        const toggleBtn = document.getElementById('toggle-all-display-btn');
        if (toggleBtn) {
            toggleBtn.addEventListener('click', () => this.toggleAllDisplayOptions());
        }
    }
    
    /**
     * Attach listeners for Query Builder changes
     */
    _attachQueryBuilderListeners() {
        // Journal checkboxes
        document.querySelectorAll('.journal-checkbox').forEach(cb => {
            cb.addEventListener('change', (e) => {
                // Update chip active state
                const chip = e.target.closest('.filter-chip');
                if (chip) {
                    chip.classList.toggle('active', e.target.checked);
                }
                this._debouncePreviewSearch();
            });
        });
        
        // Publication type checkboxes
        document.querySelectorAll('.pubtype-checkbox').forEach(cb => {
            cb.addEventListener('change', (e) => {
                // Update chip active state
                const chip = e.target.closest('.filter-chip');
                if (chip) {
                    chip.classList.toggle('active', e.target.checked);
                }
                this._debouncePreviewSearch();
            });
        });
        
        // Availability checkboxes
        document.querySelectorAll('.availability-checkbox').forEach(cb => {
            cb.addEventListener('change', (e) => {
                // Update chip active state if applicable
                const chip = e.target.closest('.filter-chip');
                if (chip) {
                    chip.classList.toggle('active', e.target.checked);
                }
                this._debouncePreviewSearch();
            });
        });
        
        // Display option checkboxes (feature toggles)
        document.querySelectorAll('.display-option').forEach(cb => {
            cb.addEventListener('change', (e) => {
                // Update toggle active state - supports both old and new structures
                const toggle = e.target.closest('.feature-toggle');
                if (toggle) {
                    toggle.classList.toggle('active', e.target.checked);
                }
                // Support new badge-chip structure
                const chip = e.target.closest('.badge-chip');
                if (chip) {
                    chip.classList.toggle('active', e.target.checked);
                }
            });
        });
        
        // Article count input
        const articleCountInput = document.getElementById('article-count');
        if (articleCountInput) {
            articleCountInput.addEventListener('change', () => {
                // Update selection counts on change
                if (window.updateSelectionCounts) {
                    window.updateSelectionCounts();
                }
            });
        }
    }
    
    /**
     * Debounced preview search
     */
    _debouncePreviewSearch() {
        if (this._previewTimeout) {
            clearTimeout(this._previewTimeout);
        }
        this._previewTimeout = setTimeout(() => {
            this.previewSearch();
        }, 500);
    }
    
    /**
     * Run initial preview search on app load
     */
    async _runInitialPreview() {
        // Small delay to ensure UI is ready
        await new Promise(resolve => setTimeout(resolve, 500));
        await this.previewSearch();
    }
    
    /**
     * Build EuropePMC query from Query Builder UI selections
     * @returns {string|null} The constructed query, or null if no journals selected
     */
    _buildQueryFromUI() {
        // Journal selection is REQUIRED - no journals = no query
        const selectedJournals = Array.from(document.querySelectorAll('.journal-checkbox:checked')).map(cb => cb.value);
        if (selectedJournals.length === 0) {
            return null; // No query without journal selection
        }
        
        const parts = [];
        
        // Add journal filter
        if (selectedJournals.length === 1) {
            parts.push(selectedJournals[0]);
        } else {
            parts.push('(' + selectedJournals.join(' OR ') + ')');
        }
        
        // Publication type (checkboxes) - expand category values to actual pub types
        const selectedCategories = Array.from(document.querySelectorAll('.pubtype-checkbox:checked')).map(cb => cb.value);
        if (selectedCategories.length > 0) {
            // Expand categories to individual publication types
            const expandedTypes = [];
            selectedCategories.forEach(category => {
                const types = PUBTYPE_MAPPING[category];
                if (types) {
                    types.forEach(t => expandedTypes.push(`PUB_TYPE:${t}`));
                } else {
                    // Fallback: use value directly if not in mapping
                    expandedTypes.push(`PUB_TYPE:${category}`);
                }
            });
            
            if (expandedTypes.length === 1) {
                parts.push(expandedTypes[0]);
            } else {
                parts.push('(' + expandedTypes.join(' OR ') + ')');
            }
        }
        // No default - empty selection means no type filter (broader search)
        
        // Availability filter (checkboxes) - build OR condition for selected availability options
        const selectedAvailability = Array.from(document.querySelectorAll('.availability-checkbox:checked')).map(cb => cb.value);
        if (selectedAvailability.length > 0 && selectedAvailability.length < 3) {
            // Only add filter if some but not all options are selected
            const availabilityConditions = [];
            selectedAvailability.forEach(availability => {
                const condition = this.availabilityMapping[availability];
                if (condition) {
                    availabilityConditions.push(condition);
                }
            });
            
            if (availabilityConditions.length === 1) {
                parts.push(availabilityConditions[0]);
            } else if (availabilityConditions.length > 1) {
                parts.push('(' + availabilityConditions.join(' OR ') + ')');
            }
        }
        // If all 3 or none selected, don't add availability filter (show all)
        
        const query = parts.join(' AND ');
        logger.debug('[QueryBuilder] Final query:', query);
        return query;
    }
    
    /**
     * Get the current search query from Query Builder
     */
    _getCurrentQuery() {
        return this._buildQueryFromUI();
    }
    
    /**
     * Generate a human-readable summary of active filters
     * @returns {string} Filter summary text
     */
    _getFilterSummary() {
        const journalCount = document.querySelectorAll('.journal-checkbox:checked').length;
        const pubTypeCount = document.querySelectorAll('.pubtype-checkbox:checked').length;
        const availabilityCount = document.querySelectorAll('.availability-checkbox:checked').length;
        
        // No journals = prompt user to select
        if (journalCount === 0) {
            return 'Select journals to search';
        }
        
        const journalText = journalCount === 1 ? '1 journal' : `${journalCount} journals`;
        
        const typeText = pubTypeCount === 0 ? 'All types' :
                        pubTypeCount === 1 ? '1 type' :
                        `${pubTypeCount} types`;
        
        const availText = availabilityCount === 0 || availabilityCount === 3 ? '' :
                         availabilityCount === 1 ? ' • 1 access' :
                         ` • ${availabilityCount} access`;
        
        return `${journalText} • ${typeText}${availText}`;
    }
    
    /**
     * Update the filter summary display in the UI
     */
    _updateFilterSummary() {
        const summaryEl = document.getElementById('filter-summary');
        if (summaryEl) {
            summaryEl.textContent = this._getFilterSummary();
        }
    }
    
    /**
     * Update search status indicator
     */
    _updateSearchStatus(status) {
        const totalHitsCount = document.getElementById('total-hits-count');
        
        switch (status) {
            case 'searching':
                if (totalHitsCount) {
                    totalHitsCount.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
                }
                break;
            case 'typing':
                if (totalHitsCount && this.lastTotalHits !== null) {
                    totalHitsCount.innerHTML = `<span class="text-muted">${this.lastTotalHits.toLocaleString()}</span>`;
                }
                break;
            case 'ready':
                break;
            case 'error':
                if (totalHitsCount) {
                    totalHitsCount.innerHTML = '<span class="text-danger">—</span>';
                }
                break;
        }
    }
    
    /**
     * Preview search - lightweight query to get total hits count
     * without loading actual articles
     */
    async previewSearch() {
        const query = this._getCurrentQuery();
        
        // If no query (no journals selected), show prompt instead of searching
        if (!query) {
            const totalHitsDisplay = document.getElementById('total-hits-count');
            if (totalHitsDisplay) {
                totalHitsDisplay.textContent = '—';
                totalHitsDisplay.title = 'Select at least one journal to search';
                totalHitsDisplay.classList.remove('text-primary');
                totalHitsDisplay.classList.add('text-muted');
            }
            
            // Update empty state in article list container
            const listContainer = document.getElementById('article-list-container');
            if (listContainer) {
                const emptyState = listContainer.querySelector('.articles-empty-state');
                if (emptyState) {
                    emptyState.innerHTML = `
                        <i class="fas fa-filter text-warning"></i>
                        <p class="text-warning">No Journals Selected</p>
                        <span class="text-muted small">Please select at least one journal from the Journals dropdown</span>
                    `;
                }
            }
            
            this._updateFilterSummary();
            this.lastSearchedQuery = null;
            this.lastTotalHits = null;
            return;
        }
        
        // Update status to searching
        this._updateSearchStatus('searching');
        
        // Reset empty state to positive message when we have a valid query
        const listContainer = document.getElementById('article-list-container');
        if (listContainer) {
            const emptyState = listContainer.querySelector('.articles-empty-state');
            if (emptyState) {
                emptyState.innerHTML = `
                    <i class="fas fa-microscope"></i>
                    <p>Ready to Search</p>
                    <span class="text-muted small">Click <strong>LOAD</strong> to fetch articles</span>
                `;
            }
        }
        
        try {
            // Fetch with limit=1 just to get totalHits
            const response = await sourceRegistry.fetchAll(query, { limit: 1 });
            const totalHits = response.totalHits || 0;
            
            // Update UI
            const totalHitsDisplay = document.getElementById('total-hits-count');
            if (totalHitsDisplay) {
                totalHitsDisplay.textContent = totalHits.toLocaleString();
                totalHitsDisplay.title = `${totalHits.toLocaleString()} articles match your filters`;
                totalHitsDisplay.classList.remove('text-danger', 'text-muted');
                totalHitsDisplay.classList.add('text-primary');
            }
            
            // Update filter summary display
            this._updateFilterSummary();
            
            // Store for reference
            this.lastSearchedQuery = query;
            this.lastTotalHits = totalHits;
            
            logger.debug(`Preview search: ${totalHits.toLocaleString()} total hits for query`);
            
        } catch (error) {
            logger.error('Preview search failed:', error);
            this._updateSearchStatus('error');
        }
    }

    /**
     * Get selected display fields from checkboxes.
     * @returns {Array} Array of selected field names.
     */
    getSelectedFields() {
        const checkboxes = document.querySelectorAll('.display-option:checked');
        return Array.from(checkboxes).map(c => c.value);
    }

    /**
     * Load publications - fetches actual articles and renders them
     */
    async handleSearch() {
        const btn = document.getElementById('load-publications-btn');
        if (!btn) return;

        // Check if query is valid (journals selected)
        const query = this._getCurrentQuery();
        if (!query) {
            toastNotification.show('Please select at least one journal to search', 'warning');
            return;
        }

        // Store original button content
        const originalHTML = btn.innerHTML || '<i class="fas fa-search"></i><span>Search Publications</span>';
        
        // Show loading state
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i><span>Loading...</span>';
        btn.disabled = true;

        // Show skeleton loading cards immediately for better perceived performance
        const listContainer = document.getElementById('article-list-container');
        const countInput = document.getElementById('article-count');
        const requestedCount = countInput ? parseInt(countInput.value) : 10;
        
        if (listContainer) {
            articleCard.renderSkeletonList(listContainer, Math.min(requestedCount, 10));
        }

        // Update count display to show loading
        const countDisplay = document.getElementById('article-count-display');
        if (countDisplay) {
            countDisplay.innerHTML = '<i class="fas fa-spinner fa-spin me-1"></i>Loading...';
        }

        try {
            const count = requestedCount;
            
            logger.debug(`Fetching ${count} articles for query: ${query}`);
            
            // Initialize cache if needed
            if (!searchCache.db) {
                await searchCache.initialize();
            }
            
            // Use cache-aware fetching with progress callback
            const response = await searchCache.fetchWithCache(
                (q, opts) => sourceRegistry.fetchAll(q, opts),
                query,
                { limit: count },
                (progress) => {
                    // Update UI with progress
                    if (countDisplay && progress.phase === 'fetching') {
                        countDisplay.innerHTML = `<i class="fas fa-spinner fa-spin me-1"></i>${progress.message}`;
                    }
                }
            );
            
            const articles = response.results || [];
            const totalHits = response.totalHits || articles.length;
            const fromCache = response.fromCache;
            
            // Store articles in the repository for later retrieval
            repository.clear();
            repository.add(articles);
            
            // Get selected display fields
            const displayOptions = this.getSelectedFields();
            
            // Replace skeletons with actual article cards
            if (listContainer) {
                await articleCard.renderList(listContainer, articles, displayOptions);
            }
            
            // Update total hits display (in case it wasn't from preview)
            const totalHitsDisplay = document.getElementById('total-hits-count');
            if (totalHitsDisplay) {
                totalHitsDisplay.textContent = totalHits.toLocaleString();
            }
            this.lastTotalHits = totalHits;
            
            // Update count display with clear message including cache status
            if (countDisplay) {
                const cacheIcon = fromCache ? '<i class="fas fa-database me-1" title="From cache"></i>' : '';
                countDisplay.innerHTML = `<span class="text-success">${cacheIcon}<i class="fas fa-check-circle me-1"></i>${articles.length} loaded</span>`;
            }
            
            // Update ATRIOM OS status bar article count
            const statusBarCount = document.getElementById('articles-status-text');
            if (statusBarCount) {
                statusBarCount.textContent = `${articles.length} articles`;
            }
            
            // Update dock badge with article count
            const articlesDockItem = document.querySelector('[data-window="articles"]');
            if (articlesDockItem && articles.length > 0) {
                articlesDockItem.setAttribute('data-badge', articles.length);
            }
            
            // Show/hide Load More button based on whether there are more results
            this._updateLoadMoreVisibility(articles.length, totalHits);
            
            // Show success toast with cache indicator
            const cacheMsg = fromCache ? ' (cached)' : '';
            toastNotification.show(`Loaded ${articles.length} of ${totalHits.toLocaleString()} publications${cacheMsg}`, 'success', 3000);

            // Open Articles and AI windows for ATRIOM OS workflow
            if (window.VITAI_OS?.openWindow) {
                window.VITAI_OS.openWindow('articles');
                window.VITAI_OS.openWindow('ai');
            }

            // Scroll to results section if not already visible
            const resultsSection = document.querySelector('.articles-results-section');
            if (resultsSection) {
                resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        } catch (e) {
            logger.error('SearchController: Failed to load publications', e);
            
            // Provide more specific error messages
            let errorMsg = 'Failed to load publications.';
            if (e.message === 'RATE_LIMIT_EXCEEDED') {
                errorMsg = 'API rate limit reached. Please wait a moment and try again.';
            } else if (!navigator.onLine) {
                errorMsg = 'No internet connection. Check your network and try again.';
            }
            
            toastNotification.show(errorMsg, 'error');
            
            // Update count display with error
            if (countDisplay) {
                countDisplay.innerHTML = `<span class="text-danger"><i class="fas fa-exclamation-circle me-1"></i>Load failed</span>`;
            }
            
            // Clear skeleton loaders on error
            if (listContainer) {
                listContainer.innerHTML = `
                    <div class="articles-empty-state">
                        <i class="fas fa-exclamation-triangle"></i>
                        <p>${errorMsg}</p>
                        <button class="btn btn-sm btn-outline-primary mt-2" onclick="window.VITAI?.searchController?.handleSearch()">
                            <i class="fas fa-redo me-1"></i>Retry
                        </button>
                    </div>
                `;
            }
        }
        
        // ALWAYS reset button state (outside try-catch to guarantee execution)
        btn.innerHTML = originalHTML;
        btn.disabled = false;
    }

    /**
     * Load more articles (pagination)
     */
    async loadMoreArticles() {
        const query = this._getCurrentQuery();
        if (!query) return;
        
        const additionalCount = 10;
        const loadMoreBtn = document.getElementById('load-more-btn');
        
        // Show loading state on button
        if (loadMoreBtn) {
            loadMoreBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i><span>Loading...</span>';
            loadMoreBtn.disabled = true;
        }
        
        try {
            const result = await searchCache.loadMore(
                (q, opts) => sourceRegistry.fetchAll(q, opts),
                query,
                {},
                additionalCount
            );
            
            if (result.results.length > 0) {
                repository.add(result.results);
                
                // Re-render the list with all articles
                const listContainer = document.getElementById('article-list-container');
                if (listContainer) {
                    const allArticles = repository.getAll();
                    await articleCard.renderList(listContainer, allArticles, this.getSelectedFields());
                }
                
                const countDisplay = document.getElementById('article-count-display');
                if (countDisplay) {
                    const allArticles = repository.getAll();
                    countDisplay.innerHTML = `<span class="text-success"><i class="fas fa-check-circle me-1"></i>${allArticles.length} loaded</span>`;
                }
                
                toastNotification.show(`Loaded ${result.results.length} more articles`, 'success', 2000);
                
                // Update load more visibility
                const allArticles = repository.getAll();
                this._updateLoadMoreVisibility(allArticles.length, this.lastTotalHits);
            }
            
            if (!result.hasMore) {
                toastNotification.show('All available articles loaded', 'info', 2000);
                this._updateLoadMoreVisibility(this.lastTotalHits, this.lastTotalHits);
            }
        } catch (e) {
            logger.error('SearchController: Failed to load more articles', e);
            toastNotification.show('Failed to load more articles', 'error');
        }
        
        // Reset button state
        if (loadMoreBtn) {
            loadMoreBtn.innerHTML = '<i class="fas fa-plus-circle"></i><span>Load More</span>';
            loadMoreBtn.disabled = false;
        }
    }

    /**
     * Update Load More button visibility
     * @param {number} loadedCount - Currently loaded articles
     * @param {number} totalHits - Total available articles
     */
    _updateLoadMoreVisibility(loadedCount, totalHits) {
        const container = document.getElementById('load-more-container');
        if (!container) return;
        
        if (loadedCount > 0 && loadedCount < totalHits) {
            container.classList.remove('d-none');
        } else {
            container.classList.add('d-none');
        }
    }

    /**
     * Clear the search cache
     */
    async clearCache() {
        await searchCache.clearAll();
        toastNotification.show('Search cache cleared', 'success', 2000);
    }

    toggleAllDisplayOptions() {
        const checkboxes = document.querySelectorAll('.display-option');
        if (checkboxes.length > 0) {
            const allChecked = Array.from(checkboxes).every(c => c.checked);
            checkboxes.forEach(c => c.checked = !allChecked);
        }
    }
}

export const searchController = new SearchController();
window.searchController = searchController;
