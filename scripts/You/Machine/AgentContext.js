/**
 * @file AgentContext.js
 * @description Unified AI conversation context - combines agent identity/persona with conversation history.
 * @module You/Machine/AgentContext
 * 
 * Consolidates:
 * - AgentPersona: AI identity, tone, system prompts
 * - ContextWindow: Conversation history with sliding window
 */

// ============================================================================
// AGENT PERSONA - AI Identity & System Prompts
// ============================================================================

export class AgentPersona {
    constructor() {
        if (AgentPersona.instance) {
            return AgentPersona.instance;
        }
        AgentPersona.instance = this;

        this.identity = {
            name: "VITAI",
            role: "Academic Research Assistant",
            tone: "Professional, Objective, Concise"
        };

        this.systemPrompt = `You are VITAI, an advanced academic research assistant. 
        Your goal is to help researchers analyze scientific literature.
        Always cite your sources based on the provided context.
        Be concise and objective.`;
    }

    getSystemPrompt() {
        return this.systemPrompt;
    }
}

// ============================================================================
// CONTEXT WINDOW - Conversation History Management
// ============================================================================

export class ContextWindow {
    constructor() {
        if (ContextWindow.instance) {
            return ContextWindow.instance;
        }
        ContextWindow.instance = this;

        this.messages = [];
        this.maxMessages = 20; // Sliding window size
    }

    addMessage(role, content) {
        this.messages.push({ role, content, timestamp: Date.now() });
        if (this.messages.length > this.maxMessages) {
            this.messages.shift(); // Remove oldest
        }
    }

    getHistory() {
        return [...this.messages];
    }

    clear() {
        this.messages = [];
    }
}

// ============================================================================
// SINGLETON EXPORTS
// ============================================================================

export const agentPersona = new AgentPersona();
export const contextWindow = new ContextWindow();

// Global exposure for debugging
window.agentPersona = agentPersona;
window.contextWindow = contextWindow;
