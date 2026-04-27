/**
 * @file Clipboard.js
 * @description Low-level utility for interacting with the system clipboard.
 * Handles reading and writing text to the clipboard.
 * @module Technology/Clipboard
 */

import logger from './Logger.js';

class Clipboard {
    /**
     * Write text to the clipboard.
     * @param {string} text - The text to copy.
     * @returns {Promise<void>}
     */
    async writeText(text) {
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(text);
                logger.info('Clipboard: Text copied successfully.');
            } else {
                // Fallback for older browsers or non-secure contexts
                this._fallbackCopy(text);
            }
        } catch (error) {
            logger.error('Clipboard: Failed to copy text', error);
            throw error;
        }
    }

    /**
     * Read text from the clipboard.
     * @returns {Promise<string>} The text from the clipboard.
     */
    async readText() {
        try {
            if (navigator.clipboard && navigator.clipboard.readText) {
                const text = await navigator.clipboard.readText();
                logger.info('Clipboard: Text read successfully.');
                return text;
            } else {
                throw new Error('Clipboard reading not supported in this context.');
            }
        } catch (error) {
            logger.error('Clipboard: Failed to read text', error);
            throw error;
        }
    }

    /**
     * Fallback method using textarea and execCommand.
     * @param {string} text 
     */
    _fallbackCopy(text) {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        
        // Ensure it's not visible but part of the DOM
        textArea.style.position = "fixed";
        textArea.style.left = "-9999px";
        textArea.style.top = "0";
        
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();

        try {
            const successful = document.execCommand('copy');
            if (successful) {
                logger.info('Clipboard: Text copied using fallback.');
            } else {
                throw new Error('Fallback copy failed.');
            }
        } catch (err) {
            logger.error('Clipboard: Fallback copy error', err);
            throw err;
        } finally {
            document.body.removeChild(textArea);
        }
    }
}

// Export as Singleton
const clipboard = new Clipboard();
window.clipboard = clipboard;
export default clipboard;
