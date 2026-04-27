/**
 * @file ChatInterface.js
 * @description Manages chat and AI-powered summary generation for articles.
 * @module You/Synergy/ChatInterface
 */

import lifecycleManager from '../Machine/LifecycleManager.js';
import logger from '../../Technology/Logger.js';
import { getAISessionManager } from '../Machine/AISessionManager.js';
import { summaryMethodBadge } from '../Human/SummaryMethodBadge.js';
import summaryMethodSelector from '../Human/SummaryMethodSelector.js';
import { abstractExtractor, templateExtractor } from '../../Informatics/TemplateEngine.js';
import { safeguards } from '../../Ethics/Governance.js';
import { NO_ABSTRACT_SENTINEL } from '../../Data/Schema.js';

export class ChatInterface {
  /**
   * Chat history storage - delegates to AISessionManager.
   * @internal Retained for backward compatibility
   */
  static chatHistory = {};

  // Section: Utility Methods
  /**
   * Escape HTML to prevent XSS
   * @param {string} text 
   * @returns {string}
   */
  static escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  /**
   * Format a chat message for safe display
   * @param {string} message 
   * @param {string} sender 
   * @returns {string} Safe HTML
   */
  static formatChatMessage(message, sender) {
    if (!message) return '';
    // Escape HTML first, then apply simple markdown-like formatting
    let safe = ChatInterface.escapeHtml(message);
    // Convert line breaks to <br>
    safe = safe.replace(/\n/g, '<br>');
    return safe;
  }

  /**
   * Clean model output by removing artifacts
   * @param {string} rawOutput 
   * @returns {string}
   */
  static cleanModelOutput(rawOutput) {
    if (!rawOutput || typeof rawOutput !== 'string') return '';
    let cleaned = rawOutput.trim();
    
    // Remove common model artifacts and tokens
    cleaned = cleaned.replace(/^(Assistant:|AI:|Response:)\s*/i, '');
    
    // Remove ChatML tokens (SmolLM2, Qwen)
    cleaned = cleaned.replace(/<\|im_start\|>.*?<\|im_end\|>/gs, '');
    cleaned = cleaned.replace(/<\|im_start\|>.*$/s, '');
    cleaned = cleaned.replace(/<\|im_end\|>/g, '');
    
    // Remove Llama tokens
    cleaned = cleaned.replace(/<\|begin_of_text\|>/g, '');
    cleaned = cleaned.replace(/<\|end_of_text\|>/g, '');
    cleaned = cleaned.replace(/<\|start_header_id\|>.*?<\|end_header_id\|>/g, '');
    cleaned = cleaned.replace(/<\|eot_id\|>/g, '');
    
    // Remove Gemma tokens
    cleaned = cleaned.replace(/<start_of_turn>.*?<end_of_turn>/gs, '');
    cleaned = cleaned.replace(/<start_of_turn>/g, '');
    cleaned = cleaned.replace(/<end_of_turn>/g, '');
    
    // Remove Phi tokens
    cleaned = cleaned.replace(/<\|user\|>/g, '');
    cleaned = cleaned.replace(/<\|assistant\|>/g, '');
    cleaned = cleaned.replace(/<\|system\|>/g, '');
    cleaned = cleaned.replace(/<\|end\|>/g, '');
    
    // Remove generic end tokens
    cleaned = cleaned.replace(/<\|endoftext\|>.*$/s, '');
    cleaned = cleaned.replace(/<\|.*?\|>/g, '');
    cleaned = cleaned.replace(/<eos>/g, '');
    cleaned = cleaned.replace(/<pad>/g, '');
    
    // Remove thinking tokens from DeepSeek R1
    cleaned = cleaned.replace(/<think>.*?<\/think>/gs, '');
    
    // Clean up multiple newlines and spaces
    cleaned = cleaned.replace(/\n{3,}/g, '\n\n');
    cleaned = cleaned.replace(/[ \t]+/g, ' ');
    
    return cleaned.trim();
  }

  /**
   * Extract article data from a DOM article card
   * @param {HTMLElement} articleCard 
   * @returns {Object} Article data
   */
  static extractArticleData(articleCard) {
    if (!articleCard) {
      return { title: 'No Title', abstract: '', authors: '', journal: '', year: '', keywords: '', pmcid: 'N/A', pmid: 'N/A' };
    }

    const titleElement = articleCard.querySelector('.article-title');
    const title = titleElement?.textContent?.trim() || 'No Title';

    const abstractElement = articleCard.querySelector('.abstract-content');
    const abstract = abstractElement?.textContent?.trim() || '';

    const authorMeta = articleCard.querySelector('.article-meta')?.textContent || '';
    const authorBadges = Array.from(articleCard.querySelectorAll('.author-badge span:first-child'))
      .map(badge => badge.textContent.trim())
      .join(', ');
    const authors = authorBadges || authorMeta.match(/Authors?[:\s]+([^\.]+)/i)?.[1] || '';

    const journalElement = articleCard.querySelector('.article-meta .metadata-item:nth-child(1) span:last-child');
    const journal = journalElement?.textContent?.trim() || '';

    const yearElement = articleCard.querySelector('.article-meta .metadata-item:nth-child(4) span:last-child');
    const year = yearElement?.textContent?.match(/(\d{4})/)?.[1] ||
                 articleCard.querySelector('.article-meta')?.textContent?.match(/(\d{4})/)?.[1] || '';

    const keywordBadges = Array.from(articleCard.querySelectorAll('.badge.bg-light.text-dark'))
      .map(badge => badge.textContent.trim())
      .filter(keyword => keyword.length > 0);
    const keywords = keywordBadges.join(', ');

    const pmcid = articleCard.getAttribute('data-pmcid') || 'N/A';
    const pmid = articleCard.getAttribute('data-pmid') || 'N/A';

    return { title, abstract, authors, journal, year, keywords, pmcid, pmid };
  }

  // Section: Chat Methods
  /**
   * Add message to chat container
   * @param {HTMLElement} chatContainer 
   * @param {string} sender 'user' or 'ai'
   * @param {string} message 
   */
  static addMessageToChat(chatContainer, sender, message) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `${sender}-message mb-2`;

    const senderLabel = sender === 'user' ? 'You:' : 'AI:';
    const labelClass = sender === 'user' ? 'text-primary' : 'text-success';

    // Use safe HTML formatting
    const safeContent = ChatInterface.formatChatMessage(message, sender);

    messageDiv.innerHTML = `
      <small class="${labelClass} fw-bold">${ChatInterface.escapeHtml(senderLabel)}</small>
      <div class="message-content mt-1">${safeContent}</div>
    `;

    chatContainer.appendChild(messageDiv);
    chatContainer.scrollTop = chatContainer.scrollHeight;
  }

  /**
   * Add typing indicator
   * @param {HTMLElement} chatContainer 
   * @returns {HTMLElement} The typing indicator element
   */
  static addTypingIndicator(chatContainer) {
    const typingDiv = document.createElement('div');
    typingDiv.className = 'ai-message mb-2 typing-indicator';
    typingDiv.innerHTML = `
      <small class="text-muted">AI:</small>
      <div class="message-content">
        <div class="d-flex align-items-center">
          <div class="spinner-border spinner-border-sm me-2" role="status">
            <span class="visually-hidden">Thinking...</span>
          </div>
          <small class="text-muted">Analyzing medical content...</small>
        </div>
      </div>
    `;

    chatContainer.appendChild(typingDiv);
    chatContainer.scrollTop = chatContainer.scrollHeight;
    return typingDiv;
  }

  /**
   * Add progress indicator
   * @param {HTMLElement} chatContainer 
   * @returns {HTMLElement} The progress indicator element
   */
  static addProgressIndicator(chatContainer) {
    const progressDiv = document.createElement('div');
    progressDiv.className = 'ai-message mb-2 progress-indicator';
    progressDiv.innerHTML = `
      <small class="text-muted">AI:</small>
      <div class="message-content">
        <div class="d-flex align-items-center justify-content-between">
          <div class="d-flex align-items-center">
            <div class="spinner-border spinner-border-sm me-2 text-primary" role="status">
              <span class="visually-hidden">Generating response...</span>
            </div>
            <small class="text-muted generation-status-text">Generating response...</small>
            <div class="progress ms-3" style="width: 100px; height: 6px;">
              <div class="progress-bar progress-bar-striped progress-bar-animated bg-primary" 
                   role="progressbar" 
                   style="width: 0%"></div>
            </div>
          </div>
          <button class="btn btn-sm btn-outline-danger cancel-generation-btn" 
                  title="Cancel Generation"
                  onclick="if(window.VITAI?.lifecycleManager) window.VITAI.lifecycleManager.cancel();"
                  style="border-radius: 50%; width: 28px; height: 28px; padding: 0; display: flex; align-items: center; justify-content: center;">
            <i class="fas fa-times"></i>
          </button>
        </div>
      </div>
    `;

    chatContainer.appendChild(progressDiv);
    chatContainer.scrollTop = chatContainer.scrollHeight;
    return progressDiv;
  }

  /**
   * Generate summary for article using the AI model.
   * The prompt is automatically formatted based on the loaded model's family.
   * @param {HTMLElement} aiContainer 
   */
  static async generateSummaryForArticle(aiContainer) {
    const pmid = aiContainer.getAttribute('data-pmid');
    const articleCard = aiContainer.closest('.article-card');
    const summaryContent = aiContainer.querySelector('.ai-summary-text');

    if (!summaryContent || summaryContent.textContent.trim()) return;

    aiContainer.setAttribute('data-summary-generated', 'true');

    try {
      const articleData = ChatInterface.extractArticleData(articleCard);
      
      // Check for cached summary
      const cacheKey = `summary_${pmid}`;
      const cachedSummary = localStorage.getItem(cacheKey);
      if (cachedSummary) {
        logger.debug('Using cached summary for article:', pmid);

        // Remove loading indicator
        const loadingDiv = aiContainer.querySelector('.ai-summary-content .d-flex');
        if (loadingDiv) loadingDiv.remove();

        // Add cached summary with safe HTML formatting
        summaryContent.innerHTML = ChatInterface.formatSummaryForWeb(cachedSummary);
        summaryContent.style.display = 'block';
        return;
      }
      
      // Check if AI model is ready
      if (!lifecycleManager.isModelReady) {
        logger.warn('ChatInterface: AI model not ready, cannot generate summary');
        const confirmation = confirm("VITAI requires downloading a ~400MB+ AI model to your device to run inferences locally with absolute privacy. Do you want to proceed and download it now?");
        if (confirmation) {
             summaryContent.innerHTML = '<em class="text-muted">Downloading AI Model securely... Please wait.</em>';
             summaryContent.style.display = 'block';
             if (window.initializeAIModel) {
                 window.initializeAIModel();
             }
        } else {
             summaryContent.innerHTML = '<em class="text-muted">AI model download cancelled. Click "Initialize Local AI" in Codex panel when ready.</em>';
             summaryContent.style.display = 'block';
        }
        return;
      }

      // Check if using BART (summarization) or LLM (text-generation)
      const isSummarization = lifecycleManager.isSummarizationModel;
      let inputText, generateOptions;
      
      if (isSummarization) {
        // BART models: Send raw content directly
        // BART is trained for summarization - no instruction prompts needed
        const rawContent = [
          articleData.title && articleData.title !== 'No Title' ? `TITLE: ${articleData.title}` : '',
          articleData.abstract && articleData.abstract !== NO_ABSTRACT_SENTINEL ? articleData.abstract : ''
        ].filter(Boolean).join('\n\n');
        
        inputText = rawContent;
        generateOptions = {
          maxLength: 500,
          minLength: 30,
          context: {
            title: articleData.title,
            authors: articleData.authors,
            journal: articleData.journal,
            year: articleData.year
          }
        };
        logger.info(`ChatInterface: Using BART summarization for PMID ${pmid}`);
      } else {
        // LLM models: Use instruction-formatted prompt
        inputText = `Summarize this medical article in 3-5 bullet points focusing on: objective, methods, key findings.

Title: ${articleData.title}

Abstract: ${articleData.abstract || NO_ABSTRACT_SENTINEL}`;
        generateOptions = {
          maxTokens: 350,
          temperature: 0.3,
          repetitionPenalty: 1.2,
          context: {
            title: articleData.title,
            authors: articleData.authors,
            journal: articleData.journal
          }
        };
        logger.info(`ChatInterface: Using LLM text-generation for PMID ${pmid}`);
      }
      
      // Generate using LifecycleManager (automatic prompt formatting based on model family)
      const result = await lifecycleManager.generate(inputText, generateOptions);
      
      // Extract text from result
      let summary = '';
      if (typeof result === 'string') {
        summary = result;
      } else if (result?.output) {
        summary = result.output;
      } else if (result?.text) {
        summary = result.text;
      }
      
      // Clean the output
      summary = ChatInterface.cleanModelOutput(summary);

      // Validate output safety
      const validation = safeguards.validateOutput(summary);
      let safetyNotice = '';
      if (validation.severity === 'critical' || validation.severity === 'high') {
        logger.warn('ChatInterface: AI output blocked due to safety concerns', { warnings: validation.warnings });
        summary = 'Summary could not be displayed due to content safety concerns.';
      } else if (validation.warnings.length > 0) {
        safetyNotice = safeguards.formatWarningsHTML(validation.warnings);
      }

      // Cache the summary if valid
      if (summary && summary.length > 20) {
        try {
          localStorage.setItem(cacheKey, summary);
        } catch (storageError) {
          logger.warn('ChatInterface: Failed to cache summary', storageError);
        }
      }

      // Remove loading indicator
      const loadingDiv = aiContainer.querySelector('.ai-summary-content .d-flex');
      if (loadingDiv) loadingDiv.remove();

      // Add summary with safe HTML formatting, safety notice, and disclaimer
      const formattedSummary = ChatInterface.formatSummaryForWeb(summary);
      const disclaimer = safeguards.formatDisclaimerHTML();
      summaryContent.innerHTML = formattedSummary + safetyNotice + disclaimer;
      summaryContent.style.display = 'block';
      
      logger.info(`ChatInterface: Summary generated successfully for PMID ${pmid}`);
    } catch (error) {
      logger.error('ChatInterface: Error generating summary', error);
      
      // Remove loading indicator
      const loadingDiv = aiContainer.querySelector('.ai-summary-content .d-flex');
      if (loadingDiv) loadingDiv.remove();
      
      // Show user-friendly error
      const errorMessage = error.message?.includes('not ready') 
        ? 'AI model not ready. Please initialize the AI model first.'
        : 'Unable to generate summary. Please try again.';
      summaryContent.innerHTML = `<em class="text-danger">${ChatInterface.escapeHtml(errorMessage)}</em>`;
      summaryContent.style.display = 'block';
    }
  }

  /**
   * Format summary for web display with method badge
   * @param {string} rawOutput 
   * @param {string} [methodId] - The method used to generate the summary
   * @param {number} [timestamp] - When the summary was generated
   * @returns {string} Safe HTML
   */
  static formatSummaryForWeb(rawOutput, methodId = null, timestamp = null) {
    if (!rawOutput || typeof rawOutput !== 'string') {
      return '<em class="text-muted">Summary not available</em>';
    }

    // Clean the output
    let cleaned = ChatInterface.cleanModelOutput(rawOutput);

    // Escape HTML first
    let html = ChatInterface.escapeHtml(cleaned);

    // Detect format type
    const hasBullets = /^[•*-]\s/m.test(cleaned);
    const hasNumberedList = /^\d+\.\s/m.test(cleaned);
    const hasSectionHeaders = /^(OBJECTIVE|METHODS|FINDINGS|IMPLICATIONS|LIMITATIONS):/mi.test(cleaned);

    if (hasSectionHeaders) {
      // Structured output
      html = html.replace(/^(OBJECTIVE|METHODS|FINDINGS|IMPLICATIONS|LIMITATIONS|CONCLUSION|RESULTS):\s*/gmi, 
        '<strong class="summary-section-header text-primary">$1:</strong> ');
      html = html.replace(/\n\n/g, '</p><p class="mb-2">');
      html = html.replace(/\n/g, '<br>');
      html = '<p class="mb-2">' + html + '</p>';
    } else if (hasBullets || hasNumberedList) {
      // Bullet/numbered list format
      html = html.replace(/^[•*-]\s+(.+)$/gm, '<li>$1</li>');
      html = html.replace(/^\d+\.\s+(.+)$/gm, '<li>$1</li>');
      html = html.replace(/(<li>.*<\/li>\n?)+/gs, match => {
        return '<ul class="summary-bullet-list mb-0 ps-3">' + match.replace(/\n/g, '') + '</ul>';
      });
      // Handle any remaining text
      html = html.replace(/\n/g, '<br>');
    } else {
      // Plain paragraph format
      html = html.replace(/\n\n/g, '</p><p class="mb-2">');
      html = html.replace(/\n/g, '<br>');
      html = '<p class="mb-2">' + html + '</p>';
    }

    // Clean up
    html = html.replace(/<p[^>]*>\s*<\/p>/g, '');
    html = html.replace(/<br>\s*<br>/g, '<br>');

    // Add method badge if provided. Surfacing the method-selection rationale
    // (C8) is critical for clinical transparency — the tooltip explains
    // exactly why this summarisation method was chosen.
    let badgeHTML = '';
    if (methodId) {
      let resolutionReason = null;
      try { resolutionReason = summaryMethodSelector.getResolutionReason(); }
      catch { /* selector optional */ }
      badgeHTML = summaryMethodBadge.render(methodId, { timestamp, compact: true, resolutionReason });
    }

    return `${badgeHTML}<div class="ai-summary-formatted">${html}</div>`;
  }

  /**
   * Restore chat history for an article from AISessionManager
   * @param {HTMLElement} aiContainer 
   */
  static restoreChatHistory(aiContainer) {
    const pmid = aiContainer.getAttribute('data-pmid');
    const chatMessages = aiContainer.querySelector('.ai-chat-messages');

    if (!chatMessages) return;

    // Get session from AISessionManager (single source of truth)
    const sessionManager = getAISessionManager();
    const session = sessionManager.getSession(pmid);
    
    // Compatibility support: Fall back to chatHistory if no session in AISessionManager
    const messages = session?.messages || ChatInterface.chatHistory[pmid];
    
    if (!messages || messages.length === 0) {
      logger.debug(`No chat history to restore for PMID ${pmid}`);
      return;
    }

    logger.info(`Restoring chat history for PMID ${pmid} (${messages.length} messages)`);

    // Clear existing messages except the welcome message
    const welcomeMessage = chatMessages.querySelector('.ai-message');
    chatMessages.innerHTML = '';
    if (welcomeMessage) {
      chatMessages.appendChild(welcomeMessage);
    }

    // Add saved messages
    messages.forEach(msg => {
      // Compatibility support: Handle both old format (role, message) and new format (role, content)
      const role = msg.role;
      const content = msg.content || msg.message;
      ChatInterface.addMessageToChat(chatMessages, role, content);
    });

    // Check for pending task and show indicator
    const pendingTask = sessionManager.getPendingTask(pmid);
    if (pendingTask) {
      ChatInterface.addTypingIndicator(chatMessages);
    }

    // Update save button visibility
    ChatInterface.updateSaveButtonVisibility(pmid);

    // Scroll to bottom
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  /**
   * Update save button visibility based on chat history
   * @param {string} pmid 
   */
  static updateSaveButtonVisibility(pmid) {
    const saveButton = document.querySelector(`.save-chat-btn[data-pmid="${pmid}"]`);
    if (!saveButton) return;
    
    // Check AISessionManager first (single source of truth)
    const sessionManager = getAISessionManager();
    const session = sessionManager.getSession(pmid);
    const hasMessages = session?.messages?.length > 0 || 
                        (ChatInterface.chatHistory[pmid] && ChatInterface.chatHistory[pmid].length > 0);
    
    if (hasMessages) {
      saveButton.style.display = 'inline-block';
    }
  }
}
