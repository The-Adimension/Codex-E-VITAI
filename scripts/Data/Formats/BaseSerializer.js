/**
 * @file BaseSerializer.js
 * @description Abstract base class for data serializers.
 * @module Data/Serialization/Formats/BaseSerializer
 */

class BaseSerializer {
    constructor(extension, mimeType) {
        this.extension = extension;
        this.mimeType = mimeType;
    }

    /**
     * Serialize data to string.
     * @param {Array|Object} data 
     * @returns {string}
     */
    serialize(data) {
        throw new Error('Method "serialize" must be implemented.');
    }
}

export default BaseSerializer;
