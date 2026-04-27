/**
 * @file FileSaver.js
 * @description Low-level utility for saving files to the client's device.
 * Handles Blob creation and download triggering.
 * @module Technology/FileSaver
 */

import logger from './Logger.js';

class FileSaver {
    /**
     * Save text content as a file.
     * @param {string} content - The text content to save.
     * @param {string} filename - The name of the file.
     * @param {string} [mimeType='text/plain'] - The MIME type.
     */
    saveText(content, filename, mimeType = 'text/plain') {
        try {
            const blob = new Blob([content], { type: mimeType });
            this.saveBlob(blob, filename);
        } catch (error) {
            logger.error('FileSaver: Failed to save text file', error);
            throw error;
        }
    }

    /**
     * Save a JSON object as a file.
     * @param {Object} data - The data to save.
     * @param {string} filename - The name of the file.
     */
    saveJson(data, filename) {
        try {
            const content = JSON.stringify(data, null, 2);
            this.saveText(content, filename, 'application/json');
        } catch (error) {
            logger.error('FileSaver: Failed to save JSON file', error);
            throw error;
        }
    }

    /**
     * Save a Blob object as a file.
     * @param {Blob} blob - The blob to save.
     * @param {string} filename - The name of the file.
     */
    saveBlob(blob, filename) {
        try {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            logger.info(`FileSaver: Saved file ${filename}`);
        } catch (error) {
            logger.error('FileSaver: Failed to save blob', error);
            throw error;
        }
    }
}

// Export as Singleton
const fileSaver = new FileSaver();
window.fileSaver = fileSaver;
export default fileSaver;
