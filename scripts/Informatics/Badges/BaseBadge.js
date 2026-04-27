/**
 * BaseBadge.js
 * Abstract base class for badge providers.
 */
export class BaseBadge {
    constructor(name) {
        if (this.constructor === BaseBadge) {
            throw new Error("Abstract classes can't be instantiated.");
        }
        this.name = name;
    }

    /**
     * Render the badge into a container.
     * @param {HTMLElement} container 
     * @param {string} doi 
     */
    async render(container, doi) {
        throw new Error("Method 'render()' must be implemented.");
    }
}
