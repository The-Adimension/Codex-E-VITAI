/**
 * @file Compliance.js
 * @description Handles regulatory compliance logic (GDPR, HIPAA, CCPA).
 * Manages data export and deletion requests per active regulation.
 * Integrates with RegulationEngine for compliance requirements.
 * @module Ethics/Compliance
 */

import logger from '../Technology/Logger.js';
import auditLogger from './Audit.js';
import fileSaver from '../Technology/FileSaver.js';

class Compliance {
    /**
     * Handle a "Right to Access" / Data Export request.
     * Exports all known user data to a JSON file per regulation requirements.
     */
    async exportUserData() {
        logger.info('Compliance: Processing data export request...');
        
        // Get regulation info
        const regulationEngine = window.regulationEngine;
        const activeRegulation = regulationEngine?.getActiveRegulation() || 'baseline';
        const regulationDetails = regulationEngine?.getActiveRegulationDetails() || null;
        const complianceReport = regulationEngine?.getComplianceReport() || null;
        
        // Gather data from various subsystems
        const exportData = {
            timestamp: new Date().toISOString(),
            application: 'VITAI - Visual Intelligence Tool for AI',
            version: '1.0.0',
            
            // Regulatory Framework
            regulation: {
                active: activeRegulation,
                name: regulationDetails?.name || 'Baseline',
                fullName: regulationDetails?.fullName || 'Baseline Privacy Standards',
                jurisdiction: regulationDetails?.jurisdiction || 'Global',
                version: regulationDetails?.version || '1.0.0',
                complianceStatus: complianceReport?.isCompliant || true,
                template: regulationEngine?.exportTemplate() || null
            },
            
            // User Consent & Preferences
            consent: window.consentManager ? window.consentManager.getPreferences() : {},
            privacyPreferences: window.privacyConsentManager ? window.privacyConsentManager.getPreferences() : {},
            
            // Audit Log (all recorded actions)
            auditLog: window.auditLogger ? window.auditLogger.getHistory() : [],
            
            // Data Inventory (what data we have)
            dataInventory: {
                localStorage: this._getLocalStorageInventory(),
                indexedDB: ['vitai_summaries', 'vitai_search_cache', 'vitai_audit_log']
            },
            
            // Chat History (if available)
            chatHistory: []
        };

        try {
            const filename = `vitai_user_data_${activeRegulation}_${Date.now()}.json`;
            fileSaver.saveJson(exportData, filename);
            auditLogger.log('DATA_EXPORT', { 
                size: JSON.stringify(exportData).length,
                regulation: activeRegulation,
                filename
            }, 'USER');
            return true;
        } catch (error) {
            logger.error('Compliance: Export failed', error);
            return false;
        }
    }

    /**
     * Get inventory of localStorage keys used by VITAI
     * @private
     */
    _getLocalStorageInventory() {
        const inventory = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && (key.startsWith('vitai') || key.startsWith('VITAI'))) {
                inventory.push({
                    key,
                    size: localStorage.getItem(key)?.length || 0
                });
            }
        }
        return inventory;
    }

    /**
     * Handle a "Right to be Forgotten" request.
     * Clears all local storage and resets state per regulation requirements.
     */
    async forgetUser() {
        logger.warn('Compliance: Processing account deletion request...');
        
        const regulationEngine = window.regulationEngine;
        const activeRegulation = regulationEngine?.getActiveRegulation() || 'baseline';
        
        // Check if deletion is allowed by regulation (HIPAA may require retention)
        if (regulationEngine) {
            const deletionCondition = regulationEngine.getCondition('right_deletion');
            if (deletionCondition?.valueType === 'not_applicable') {
                alert(`Data deletion is restricted under ${activeRegulation.toUpperCase()}. Medical records may require retention per law.`);
                auditLogger.log('DATA_DELETION_BLOCKED', { regulation: activeRegulation, reason: 'Regulation restriction' }, 'SYSTEM');
                return false;
            }
        }
        
        if (!confirm('Are you sure? This will delete all local data and cannot be undone.')) {
            return false;
        }

        try {
            // 1. Clear LocalStorage
            localStorage.clear();
            
            // 2. Clear IndexedDB databases
            const databases = ['vitai_summaries', 'vitai_search_cache', 'vitai_audit_log'];
            for (const dbName of databases) {
                try {
                    indexedDB.deleteDatabase(dbName);
                } catch (e) {
                    logger.warn(`Compliance: Failed to delete ${dbName}`, e);
                }
            }

            // 3. Log the final action (this will be lost on reload, but good for session)
            auditLogger.log('DATA_DELETION', { success: true, regulation: activeRegulation }, 'USER');
            
            alert('All data has been cleared. The application will now reload.');
            window.location.reload();
            return true;
        } catch (error) {
            logger.error('Compliance: Deletion failed', error);
            return false;
        }
    }

    /**
     * Get compliance status report
     * @returns {Object}
     */
    getComplianceReport() {
        const regulationEngine = window.regulationEngine;
        if (!regulationEngine) {
            return { isCompliant: true, message: 'Regulation engine not initialized' };
        }
        return regulationEngine.getComplianceReport();
    }

    /**
     * Check if a specific right is supported by current regulation
     * @param {string} rightId - The right to check (e.g., 'right_deletion', 'right_access')
     * @returns {boolean}
     */
    isRightSupported(rightId) {
        const regulationEngine = window.regulationEngine;
        if (!regulationEngine) return true;
        
        const condition = regulationEngine.getCondition(rightId);
        return condition?.valueType !== 'not_applicable';
    }
}

// Export as Singleton
const compliance = new Compliance();
window.compliance = compliance;
export default compliance;
