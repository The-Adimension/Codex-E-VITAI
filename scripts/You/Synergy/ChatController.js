/**
 * @file ChatController.js
 * @description Manages the chat interface and interaction with the local AI.
 * Fully integrated with LifecycleManager for AI generation.
 * @module You/Synergy/ChatController
 */

import { contextWindow, agentPersona } from '../Machine/AgentContext.js';
import logger from '../../Technology/Logger.js';
import lifecycleManager from '../Machine/LifecycleManager.js';
import { safeguards } from '../../Ethics/Governance.js';
import auditLogger from '../../Ethics/Audit.js';

export class ChatController {
    constructor() {
        if (ChatController.instance) {
            return ChatController.instance;
        }
        ChatController.instance = this;
        
        this.container = null;
        this.typingIndicator = null;
        this.isGenerating = false;
        this.currentArticleContext = null;
    }

    initialize(containerId) {
        this.container = document.getElementById(containerId);
        if (this.container) {
            this.renderInterface();
        }
        logger.info('ChatController initialized');
    }

    setArticleContext(article) {
        this.currentArticleContext = article;
        logger.debug('ChatController: Article context set', { pmid: article?.pmid });
    }

    renderInterface() {
        if (!this.container) return;

        this.container.innerHTML = `
            <div class="chat-interface d-flex flex-column h-100">
                <div class="chat-messages flex-grow-1 overflow-auto p-3" id="chat-messages">
                    <div class="text-center text-muted small mt-2">
                        <i class="fas fa-robot me-1"></i>
                        ${agentPersona.identity.name} is ready to help with your research.
                    </div>
                </div>
                <div class="chat-status px-3 py-1 small" id="chat-status" style="display: none;"></div>
                <div class="chat-input p-3 border-top">
                    <div class="input-group">
                        <input type="text" class="form-control" id="chat-input-field" 
                               placeholder="Ask about the current article..." autocomplete="off">
                        <button class="btn btn-primary" type="button" id="chat-send-btn">
                            <i class="fas fa-paper-plane"></i>
                        </button>
                    </div>
                </div>
            </div>
        `;

        document.getElementById('chat-send-btn').addEventListener('click', () => this.handleSend());
        document.getElementById('chat-input-field').addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.handleSend();
            }
        });
    }

    async handleSend() {
        if (this.isGenerating) return;

        const input = document.getElementById('chat-input-field');
        const sendBtn = document.getElementById('chat-send-btn');
        const text = input.value.trim();
        if (!text) return;

        const inputValidation = safeguards.validateInput(text);
        if (!inputValidation.valid) {
            this.addMessage('system', inputValidation.reason);
            return;
        }

        const safeText = inputValidation.piiFound.length > 0 ? inputValidation.redacted : text;

        this.addMessage('user', text);
        contextWindow.addMessage('user', safeText);
        input.value = '';
        input.disabled = true;
        sendBtn.disabled = true;
        this.isGenerating = true;

        if (!lifecycleManager.isModelReady) {
            this.addMessage('system', 'AI model not loaded. Please initialize the AI in Settings first.');
            this._resetInputState(input, sendBtn);
            return;
        }

        this.showTypingIndicator();
        this.showStatus('Generating response...');

        auditLogger.log('CHAT_MESSAGE_SENT', { textLength: safeText.length, hasArticleContext: !!this.currentArticleContext }, 'USER');

        try {
            const articleContext = this._getArticleContextString();
            const history = contextWindow.getHistory();
            const conversationContext = history.slice(-6).map(m => 
                `${m.role === 'user' ? 'Human' : 'Assistant'}: ${m.content}`
            ).join('\n');

            let inputText, generateOptions;

            if (lifecycleManager.isSummarizationModel) {
                inputText = `Context: ${articleContext || 'No article selected.'}\n\nQuestion: ${safeText}`;
                generateOptions = { maxLength: 200, minLength: 30 };
            } else {
                inputText = `You are ${agentPersona.identity.name}, an ${agentPersona.identity.role}. Be ${agentPersona.identity.tone}.\n\n${articleContext ? `Current Article Context:\n${articleContext}\n\n` : ''}Previous Conversation:\n${conversationContext}\n\nHuman: ${safeText}\nAssistant:`;
                generateOptions = { maxNewTokens: 256, temperature: 0.7, topP: 0.9 };
            }

            const result = await lifecycleManager.generate(inputText, generateOptions);
            let responseText = result?.output || result?.text || result;

            if (typeof responseText !== 'string') {
                throw new Error('Invalid response from AI model');
            }

            responseText = this._cleanResponse(responseText, safeText);
            const outputValidation = safeguards.validateOutput(responseText);

            this.hideTypingIndicator();
            this.hideStatus();

            if (outputValidation.severity === 'critical' || outputValidation.severity === 'high') {
                this.addMessage('assistant', 'I apologize, but I cannot provide that response. Please rephrase your question.');
                auditLogger.log('CHAT_RESPONSE_BLOCKED', { reason: outputValidation.warnings, severity: outputValidation.severity }, 'SYSTEM');
            } else {
                let finalResponse = responseText;
                if (outputValidation.warnings.length > 0) {
                    finalResponse += `\n\n${safeguards.formatWarningsHTML(outputValidation.warnings)}`;
                }
                finalResponse += `\n\n${safeguards.formatDisclaimerHTML()}`;

                this.addMessage('assistant', finalResponse);
                contextWindow.addMessage('assistant', responseText);
                auditLogger.log('CHAT_RESPONSE_GENERATED', { responseLength: responseText.length, warnings: outputValidation.warnings.length }, 'AI');
            }

        } catch (error) {
            logger.error('ChatController: Generation failed', error);
            this.hideTypingIndicator();
            this.hideStatus();
            this.addMessage('system', `Error generating response: ${error.message}`);
            auditLogger.log('CHAT_ERROR', { error: error.message }, 'SYSTEM');
        } finally {
            this._resetInputState(input, sendBtn);
        }
    }

    _getArticleContextString() {
        if (!this.currentArticleContext) return '';
        const a = this.currentArticleContext;
        return `Title: ${a.title || 'Unknown'}\nAuthors: ${a.authors?.join(', ') || 'Unknown'}\nJournal: ${a.journal || 'Unknown'}\nYear: ${a.year || 'Unknown'}\nAbstract: ${a.abstract || 'Not available'}`;
    }

    _cleanResponse(response, originalQuery) {
        let cleaned = response.trim();
        if (cleaned.startsWith('Assistant:')) cleaned = cleaned.substring(10).trim();
        if (cleaned.includes(originalQuery)) {
            const idx = cleaned.lastIndexOf(originalQuery);
            cleaned = cleaned.substring(idx + originalQuery.length).trim();
        }
        return cleaned || response;
    }

    _resetInputState(input, sendBtn) {
        this.isGenerating = false;
        if (input) input.disabled = false;
        if (sendBtn) sendBtn.disabled = false;
        input?.focus();
    }

    showTypingIndicator() {
        const messages = document.getElementById('chat-messages');
        if (!messages) return;
        this.typingIndicator = document.createElement('div');
        this.typingIndicator.className = 'typing-indicator p-2 text-muted small';
        this.typingIndicator.innerHTML = '<i class="fas fa-spinner fa-spin me-1"></i>Generating...';
        messages.appendChild(this.typingIndicator);
        messages.scrollTop = messages.scrollHeight;
    }

    hideTypingIndicator() {
        if (this.typingIndicator) {
            this.typingIndicator.remove();
            this.typingIndicator = null;
        }
    }

    showStatus(message) {
        const status = document.getElementById('chat-status');
        if (status) {
            status.textContent = message;
            status.style.display = 'block';
        }
    }

    hideStatus() {
        const status = document.getElementById('chat-status');
        if (status) status.style.display = 'none';
    }

    addMessage(role, content) {
        const messages = document.getElementById('chat-messages');
        if (!messages) return;

        const msgDiv = document.createElement('div');
        msgDiv.className = `chat-message mb-2 p-2 rounded ${role === 'user' ? 'bg-primary text-white ms-auto' : role === 'system' ? 'bg-warning text-dark' : 'bg-light'}`;
        msgDiv.style.maxWidth = '85%';
        if (role === 'user') msgDiv.style.marginLeft = 'auto';

        const icon = role === 'user' ? 'fa-user' : role === 'system' ? 'fa-exclamation-triangle' : 'fa-robot';
        msgDiv.innerHTML = `<small class="d-block mb-1"><i class="fas ${icon} me-1"></i>${role === 'user' ? 'You' : role === 'system' ? 'System' : agentPersona.identity.name}</small><div>${content}</div>`;

        messages.appendChild(msgDiv);
        messages.scrollTop = messages.scrollHeight;
    }

    clearChat() {
        const messages = document.getElementById('chat-messages');
        if (messages) {
            messages.innerHTML = `<div class="text-center text-muted small mt-2"><i class="fas fa-robot me-1"></i>${agentPersona.identity.name} is ready to help with your research.</div>`;
        }
        contextWindow.clear();
        logger.info('ChatController: Chat cleared');
    }
}

export const chatController = new ChatController();
export default chatController;
