/**
 * AISessionManager - Single source of truth for AI conversation state
 * Location: scripts/You/Machine/Memory/AISessionManager.js
 * 
 * DEITY Framework: You > Machine > Memory
 * 
 * Responsibilities:
 * 1. Store conversation history per article (keyed by pmid)
 * 2. Track active/pending AI tasks
 * 3. Provide session recovery for navigation state
 * 4. Emit events when tasks complete/fail
 * 5. Sync state between ArticleCard and ChatInterface
 */

import logger from '../../Technology/Logger.js';

export class AISessionManager extends EventTarget {
    /**
     * @type {Map<string, SessionData>}
     * Session data structure: {
     *   messages: Array<{role: string, content: string, timestamp: number}>,
     *   lastAccessed: number,
     *   taskStatus: 'pending' | 'completed' | 'error' | null
     * }
     */
    #sessions = new Map();

    /**
     * @type {Map<string, PendingTask>}
     * Pending task structure: {
     *   type: string,
     *   startedAt: number,
     *   articleTitle: string
     * }
     */
    #pendingTasks = new Map();

    /**
     * Storage key for localStorage persistence
     */
    static STORAGE_KEY = 'vitai_ai_sessions';

    constructor() {
        super();
        this._loadFromStorage();
    }

    /**
     * Start a new AI task for an article
     * @param {string} pmid - Article identifier
     * @param {string} taskType - Type of task (e.g., 'summarize', 'chat')
     * @param {string} articleTitle - Title of the article for display
     * @returns {boolean} True if task started, false if already pending
     */
    startTask(pmid, taskType, articleTitle = '') {
        if (this.#pendingTasks.has(pmid)) {
            logger.warn(`[AISessionManager] Task already pending for ${pmid}`);
            return false;
        }

        const task = {
            type: taskType,
            startedAt: Date.now(),
            articleTitle
        };

        this.#pendingTasks.set(pmid, task);
        
        // Ensure session exists
        if (!this.#sessions.has(pmid)) {
            this.#sessions.set(pmid, {
                messages: [],
                lastAccessed: Date.now(),
                taskStatus: 'pending'
            });
        } else {
            const session = this.#sessions.get(pmid);
            session.taskStatus = 'pending';
            session.lastAccessed = Date.now();
        }

        this._saveToStorage();
        
        this.dispatchEvent(new CustomEvent('task-started', {
            detail: { pmid, taskType, articleTitle }
        }));

        logger.info(`[AISessionManager] Task started: ${taskType} for ${pmid}`);
        return true;
    }

    /**
     * Add a message to an article's conversation
     * @param {string} pmid - Article identifier
     * @param {Object} message - Message object
     * @param {string} message.role - 'user' or 'ai'
     * @param {string} message.content - Message content
     */
    addMessage(pmid, message) {
        let session = this.#sessions.get(pmid);
        
        if (!session) {
            session = {
                messages: [],
                lastAccessed: Date.now(),
                taskStatus: null
            };
            this.#sessions.set(pmid, session);
        }

        const fullMessage = {
            ...message,
            timestamp: Date.now()
        };

        session.messages.push(fullMessage);
        session.lastAccessed = Date.now();

        this._saveToStorage();

        this.dispatchEvent(new CustomEvent('message-added', {
            detail: { pmid, message: fullMessage }
        }));

        logger.debug(`[AISessionManager] Message added to ${pmid}: ${message.role}`);
    }

    /**
     * Update the last AI message content (for streaming)
     * @param {string} pmid - Article identifier
     * @param {string} content - New content to set
     */
    updateLastAIMessage(pmid, content) {
        const session = this.#sessions.get(pmid);
        if (!session || session.messages.length === 0) return;

        const lastMessage = session.messages[session.messages.length - 1];
        if (lastMessage.role === 'ai') {
            lastMessage.content = content;
            lastMessage.timestamp = Date.now();
            this._saveToStorage();
            
            this.dispatchEvent(new CustomEvent('message-updated', {
                detail: { pmid, message: lastMessage }
            }));
        }
    }

    /**
     * Complete a pending task
     * @param {string} pmid - Article identifier
     * @param {boolean} success - Whether task completed successfully
     * @param {string} [errorMessage] - Error message if failed
     */
    completeTask(pmid, success = true, errorMessage = null) {
        const task = this.#pendingTasks.get(pmid);
        if (!task) {
            logger.warn(`[AISessionManager] No pending task for ${pmid}`);
            return;
        }

        this.#pendingTasks.delete(pmid);

        const session = this.#sessions.get(pmid);
        if (session) {
            session.taskStatus = success ? 'completed' : 'error';
            session.lastAccessed = Date.now();
        }

        this._saveToStorage();

        if (success) {
            this.dispatchEvent(new CustomEvent('task-completed', {
                detail: { pmid, taskType: task.type, duration: Date.now() - task.startedAt }
            }));
        } else {
            this.dispatchEvent(new CustomEvent('task-failed', {
                detail: { pmid, taskType: task.type, error: errorMessage }
            }));
        }

        logger.info(`[AISessionManager] Task ${success ? 'completed' : 'failed'}: ${task.type} for ${pmid}`);
    }

    /**
     * Get session data for an article
     * @param {string} pmid - Article identifier
     * @returns {SessionData|null} Session data or null if not found
     */
    getSession(pmid) {
        const session = this.#sessions.get(pmid);
        if (session) {
            session.lastAccessed = Date.now();
        }
        return session || null;
    }

    /**
     * Check if an article has a pending task
     * @param {string} pmid - Article identifier
     * @returns {PendingTask|null} Pending task or null
     */
    getPendingTask(pmid) {
        return this.#pendingTasks.get(pmid) || null;
    }

    /**
     * Check if any task is pending
     * @returns {boolean}
     */
    hasAnyPendingTask() {
        return this.#pendingTasks.size > 0;
    }

    /**
     * Get all pending tasks
     * @returns {Map<string, PendingTask>}
     */
    getAllPendingTasks() {
        return new Map(this.#pendingTasks);
    }

    /**
     * Clear session for an article
     * @param {string} pmid - Article identifier
     */
    clearSession(pmid) {
        this.#sessions.delete(pmid);
        this.#pendingTasks.delete(pmid);
        this._saveToStorage();

        this.dispatchEvent(new CustomEvent('session-cleared', {
            detail: { pmid }
        }));
    }

    /**
     * Check if session exists for an article
     * @param {string} pmid - Article identifier
     * @returns {boolean}
     */
    hasSession(pmid) {
        return this.#sessions.has(pmid);
    }

    /**
     * Get all messages for an article
     * @param {string} pmid - Article identifier
     * @returns {Array} Messages array or empty array
     */
    getMessages(pmid) {
        const session = this.#sessions.get(pmid);
        return session ? [...session.messages] : [];
    }

    /**
     * Load sessions from localStorage
     * @private
     */
    _loadFromStorage() {
        try {
            const stored = localStorage.getItem(AISessionManager.STORAGE_KEY);
            if (stored) {
                const data = JSON.parse(stored);
                // Convert plain object back to Map
                if (data.sessions) {
                    for (const [key, value] of Object.entries(data.sessions)) {
                        this.#sessions.set(key, value);
                    }
                }
                // Pending tasks are not restored (they would be stale)
                logger.debug(`[AISessionManager] Loaded ${this.#sessions.size} sessions from storage`);
            }
        } catch (error) {
            logger.warn('[AISessionManager] Failed to load from storage:', error);
        }
    }

    /**
     * Save sessions to localStorage
     * @private
     */
    _saveToStorage() {
        try {
            const data = {
                sessions: Object.fromEntries(this.#sessions),
                savedAt: Date.now()
            };
            localStorage.setItem(AISessionManager.STORAGE_KEY, JSON.stringify(data));
        } catch (error) {
            logger.warn('[AISessionManager] Failed to save to storage:', error);
        }
    }

    /**
     * Clean up old sessions (older than maxAge)
     * @param {number} maxAgeMs - Maximum age in milliseconds (default: 24 hours)
     */
    cleanupOldSessions(maxAgeMs = 24 * 60 * 60 * 1000) {
        const now = Date.now();
        let cleaned = 0;

        for (const [pmid, session] of this.#sessions.entries()) {
            if (now - session.lastAccessed > maxAgeMs) {
                this.#sessions.delete(pmid);
                cleaned++;
            }
        }

        if (cleaned > 0) {
            this._saveToStorage();
            logger.info(`[AISessionManager] Cleaned up ${cleaned} old sessions`);
        }
    }
}

// Singleton instance
let instance = null;

/**
 * Get the singleton AISessionManager instance
 * @returns {AISessionManager}
 */
export function getAISessionManager() {
    if (!instance) {
        instance = new AISessionManager();
    }
    return instance;
}

export default AISessionManager;
