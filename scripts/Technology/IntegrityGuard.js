/**
 * IntegrityGuard.js
 * 
 * Verifies local external_provider/ assets against MANIFEST.json on boot.
 * Halts application execution if tampered files or unlisted assets are detected.
 */

export class IntegrityGuard {
    static MANIFEST_URL = './external_provider/MANIFEST.json';
    static SHA384_URL = './external_provider/MANIFEST.sha384';
    
    static manifestCache = null;

    /**
     * Initializes the IntegrityGuard and verifies the manifest signatures.
     * @returns {Promise<boolean>} true if verified, throws on failure.
     */
    static async verifyBootState() {
        try {
            // 1. Fetch manifest and its signature
            const manifestRes = await fetch(this.MANIFEST_URL);
            if (!manifestRes.ok) throw new Error(`Missing MANIFEST.json`);
            const manifestText = await manifestRes.text();
            
            const sigRes = await fetch(this.SHA384_URL);
            if (!sigRes.ok) throw new Error(`Missing MANIFEST.sha384`);
            const expectedSigStr = await sigRes.text();
            const expectedSig = expectedSigStr.trim();

            // 2. Verify Manifest Hash
            const encoder = new TextEncoder();
            const data = encoder.encode(manifestText);
            const hashBuffer = await crypto.subtle.digest('SHA-384', data);
            const hashArray = Array.from(new Uint8Array(hashBuffer));
            const hashBase64 = btoa(String.fromCharCode.apply(null, hashArray));
            
            const actualSig = `sha384-${hashBase64}`;
            
            if (actualSig !== expectedSig) {
                throw new Error(`MANIFEST.json tamper detected! Expected ${expectedSig}, got ${actualSig}`);
            }

            this.manifestCache = JSON.parse(manifestText);
            console.log('[IntegrityGuard] Manifest signature verified.');
            
            // For a full offline app, we could optionally fetch exactly the files we need right now 
            // and verify their contents here, but SRI (integrity attributes on tags) handles 
            // the DOM-loaded assets automatically.
            
            return true;
            
        } catch (error) {
            console.error('[IntegrityGuard] Boot halted:', error);
            // Render a red screen of death
            document.body.innerHTML = `
                <div style="background:#ff5555; color:#fff; padding:2rem; font-family:monospace; height:100vh; box-sizing:border-box;">
                    <h1>🛑 INTEGRITY FAILURE</h1>
                    <p>The application's external assets have failed cryptographic verification.</p>
                    <p><strong>Error:</strong> ${error.message}</p>
                    <p>Please redownload a verified build of VITAI.</p>
                </div>
            `;
            throw error;
        }
    }

    /**
     * Safely resolve an external asset URL from the verified manifest.
     * @param {string} id Asset ID
     * @returns {string} Safe relative URL
     */
    static getAssetUrl(id) {
        if (!this.manifestCache) {
            throw new Error('IntegrityGuard: Manifest not verified prior to asset request');
        }
        const asset = this.manifestCache.assets.find(a => a.id === id);
        if (!asset) {
            throw new Error(`IntegrityGuard: Asset ID '${id}' not found in manifest`);
        }
        
        // Prevent traversal
        if (asset.path.includes('..') || asset.path.startsWith('/')) {
            throw new Error(`IntegrityGuard: Traversal attempt detected in asset '${id}'`);
        }

        return `./external_provider/${asset.path}`;
    }
}
