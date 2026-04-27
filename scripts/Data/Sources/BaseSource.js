/**
 * @file BaseSource.js
 * @description Abstract base class for data source adapters.
 * Defines the interface that all sources must implement.
 * @module Data/Acquisition/Sources/BaseSource
 */

class BaseSource {
    constructor(name) {
        this.name = name;
        this.isEnabled = true;
    }

    /**
     * Fetch data from the source.
     * @param {string} query - The search query.
     * @param {Object} options - Additional options (limit, page).
     * @returns {Promise<Array>} Array of raw article objects.
     */
    async fetch(query, options = {}) {
        throw new Error('Method "fetch" must be implemented by subclass.');
    }

    /**
     * Normalize a single item from the source format to the standard Schema.
     * @param {Object} item - The raw item from the API.
     * @returns {Object} The normalized article object.
     */
    normalize(item) {
        throw new Error('Method "normalize" must be implemented by subclass.');
    }
}

export default BaseSource;
