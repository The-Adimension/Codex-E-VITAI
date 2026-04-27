/**
 * @file HardwareMonitor.js
 * @description Privacy-first, comprehensive hardware and platform detection system.
 * Calculates device capabilities and optimal AI configurations.
 * @module Technology/HardwareMonitor
 */

import logger from './Logger.js';

class HardwareMonitor {
    constructor() {
        this.capabilities = {
            detected: false,
            detectionTime: null,
            platform: {
                os: 'Unknown',
                osVersion: '',
                browser: 'Unknown',
                browserVersion: '',
                isMobile: false,
                isTablet: false,
                isDesktop: true,
                deviceType: 'desktop',
                touchEnabled: false
            },
            cpu: {
                cores: navigator.hardwareConcurrency || 4,
                architecture: 'unknown',
                estimatedSpeed: 'medium'
            },
            gpu: {
                webgpu: false,
                webgl: false,
                webgl2: false,
                vendor: 'Unknown',
                renderer: 'Unknown',
                estimatedVRAM: 0,
                tier: 'unknown'
            },
            memory: {
                deviceMemory: navigator.deviceMemory || 4,
                jsHeapLimit: 0,
                estimatedAvailable: 0
            },
            storage: {
                available: 0,
                total: 0,
                persistent: false
            },
            network: {
                effectiveType: '4g',
                downlink: 10,
                saveData: false,
                online: navigator.onLine
            },
            battery: {
                supported: false,
                charging: true,
                level: 1.0
            },
            features: {
                sharedArrayBuffer: typeof SharedArrayBuffer !== 'undefined',
                wasmThreads: false,
                wasmSIMD: false,
                offscreenCanvas: typeof OffscreenCanvas !== 'undefined',
                webWorkers: typeof Worker !== 'undefined'
            },
            tier: 2,
            tierName: 'Balanced',
            tierDescription: '',
            recommended: {
                model: 'onnx-community/gemma-3-1b-it-ONNX',
                modelName: 'Gemma3-1B',
                quantization: 'q8',
                streaming: true,
                contextLimit: 2000,
                threads: 4,
                batchSize: 1
            }
        };

        this.aiConfig = {
            version: '1.0.0',
            _computed: null,
            _lastComputeTime: 0,
            _cacheValidMs: 60000
        };
    }

    /**
     * Initialize hardware detection.
     */
    async initialize() {
        logger.info('Initializing HardwareMonitor...');
        this.detectPlatform();
        this.detectCPU();
        await this.detectGPU();
        this.detectMemory();
        await this.detectStorage();
        this.detectNetwork();
        await this.detectBattery();
        this.detectFeatures();
        this.calculateCapabilityTier();
        
        this.capabilities.detected = true;
        this.capabilities.detectionTime = Date.now();
        
        // Compute initial AI config
        this.getAIConfig();
        
        logger.info('Hardware detection complete', this.capabilities);
        return this.capabilities;
    }

    detectPlatform() {
        const ua = navigator.userAgent;
        const caps = this.capabilities.platform;

        // Detect OS
        if (/Windows/.test(ua)) {
            caps.os = 'Windows';
            const match = ua.match(/Windows NT (\d+\.\d+)/);
            if (match) {
                const ntVersion = parseFloat(match[1]);
                if (ntVersion >= 10.0) caps.osVersion = '10/11';
                else if (ntVersion >= 6.3) caps.osVersion = '8.1';
                else if (ntVersion >= 6.2) caps.osVersion = '8';
                else if (ntVersion >= 6.1) caps.osVersion = '7';
            }
        } else if (/Mac OS X|macOS/.test(ua)) {
            caps.os = 'macOS';
            const match = ua.match(/Mac OS X (\d+[._]\d+)/);
            if (match) caps.osVersion = match[1].replace('_', '.');
        } else if (/CrOS/.test(ua)) {
            caps.os = 'ChromeOS';
        } else if (/Android/.test(ua)) {
            caps.os = 'Android';
            const match = ua.match(/Android (\d+(\.\d+)?)/);
            if (match) caps.osVersion = match[1];
        } else if (/iPhone|iPad|iPod/.test(ua)) {
            caps.os = 'iOS';
            const match = ua.match(/OS (\d+[._]\d+)/);
            if (match) caps.osVersion = match[1].replace('_', '.');
        } else if (/Linux/.test(ua)) {
            caps.os = 'Linux';
        }

        // Detect browser
        if (/Edg\//.test(ua)) {
            caps.browser = 'Edge';
            const match = ua.match(/Edg\/(\d+)/);
            if (match) caps.browserVersion = match[1];
        } else if (/Chrome\//.test(ua) && !/Chromium/.test(ua)) {
            caps.browser = 'Chrome';
            const match = ua.match(/Chrome\/(\d+)/);
            if (match) caps.browserVersion = match[1];
        } else if (/Safari\//.test(ua) && !/Chrome/.test(ua)) {
            caps.browser = 'Safari';
            const match = ua.match(/Version\/(\d+)/);
            if (match) caps.browserVersion = match[1];
        } else if (/Firefox\//.test(ua)) {
            caps.browser = 'Firefox';
            const match = ua.match(/Firefox\/(\d+)/);
            if (match) caps.browserVersion = match[1];
        }

        // Detect device type
        caps.touchEnabled = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

        if (/iPhone|iPod/.test(ua) || (/Android/.test(ua) && /Mobile/.test(ua))) {
            caps.isMobile = true;
            caps.isDesktop = false;
            caps.deviceType = 'phone';
        } else if (/iPad/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua)) ||
            (caps.touchEnabled && window.innerWidth >= 768 && window.innerWidth <= 1366)) {
            caps.isTablet = true;
            caps.isDesktop = false;
            caps.deviceType = 'tablet';
        } else {
            caps.isDesktop = true;
            caps.deviceType = /laptop|notebook/i.test(ua) ? 'laptop' : 'desktop';
        }

        if (caps.isDesktop && (window.screen.width <= 1920 && caps.touchEnabled)) {
            caps.deviceType = 'laptop';
        }
    }

    detectCPU() {
        const caps = this.capabilities.cpu;
        const platform = navigator.platform || '';
        const ua = navigator.userAgent;

        caps.cores = navigator.hardwareConcurrency || 4;

        if (/arm|aarch64/i.test(platform) || /ARM/.test(ua)) {
            caps.architecture = 'ARM';
        } else if (/x86_64|amd64|x64|win64/i.test(platform) || /WOW64|Win64/.test(ua)) {
            caps.architecture = 'x86_64';
        } else if (/x86|i[3-6]86/i.test(platform)) {
            caps.architecture = 'x86';
        } else if (/Mac/.test(platform) && /Safari/.test(ua) && !/Chrome/.test(ua)) {
            caps.architecture = 'ARM';
        }

        if (caps.cores >= 8) {
            caps.estimatedSpeed = 'high';
        } else if (caps.cores >= 4) {
            caps.estimatedSpeed = 'medium';
        } else {
            caps.estimatedSpeed = 'low';
        }
    }

    async detectGPU() {
        const caps = this.capabilities.gpu;

        if (navigator.gpu) {
            try {
                const adapter = await navigator.gpu.requestAdapter();
                if (adapter) {
                    caps.webgpu = true;
                    if (adapter.requestAdapterInfo) {
                        try {
                            const info = await adapter.requestAdapterInfo();
                            if (info.vendor) caps.vendor = info.vendor;
                            if (info.architecture) caps.renderer = info.architecture;
                        } catch (e) { }
                    }
                    try {
                        const device = await adapter.requestDevice();
                        if (device) {
                            const maxBufferSize = device.limits?.maxBufferSize || 0;
                            caps.estimatedVRAM = Math.round(maxBufferSize / (1024 * 1024) / 4);
                        }
                    } catch (deviceError) { }
                }
            } catch (e) {
                logger.warn('WebGPU detection failed:', e);
            }
        }

        try {
            const canvas = document.createElement('canvas');
            const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');

            if (gl) {
                caps.webgl = true;
                caps.webgl2 = !!canvas.getContext('webgl2');

                const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
                if (debugInfo) {
                    const vendor = gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL);
                    const renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);

                    if (!caps.vendor || caps.vendor === 'Unknown') caps.vendor = vendor;
                    if (!caps.renderer || caps.renderer === 'Unknown') caps.renderer = renderer;

                    const rendererLower = renderer.toLowerCase();
                    if (/rtx|radeon rx [67]\d{3}|arc a\d{3}/i.test(rendererLower)) {
                        caps.tier = 'high-end';
                        if (!caps.estimatedVRAM) caps.estimatedVRAM = 8192;
                    } else if (/gtx|radeon rx [45]\d{3}|geforce|radeon pro/i.test(rendererLower)) {
                        caps.tier = 'discrete';
                        if (!caps.estimatedVRAM) caps.estimatedVRAM = 4096;
                    } else if (/intel|iris|uhd|hd graphics|apple|mali|adreno/i.test(rendererLower)) {
                        caps.tier = 'integrated';
                        if (!caps.estimatedVRAM) caps.estimatedVRAM = 1024;
                    }
                }
            }
        } catch (e) {
            logger.warn('WebGL detection failed:', e);
        }
    }

    detectMemory() {
        const caps = this.capabilities.memory;
        caps.deviceMemory = navigator.deviceMemory || 4;

        if (performance.memory) {
            caps.jsHeapLimit = Math.round(performance.memory.jsHeapSizeLimit / (1024 * 1024));
            caps.estimatedAvailable = Math.round((performance.memory.jsHeapSizeLimit - performance.memory.usedJSHeapSize) / (1024 * 1024));
        } else {
            caps.jsHeapLimit = caps.deviceMemory * 256;
            caps.estimatedAvailable = caps.jsHeapLimit * 0.7;
        }
    }

    async detectStorage() {
        const caps = this.capabilities.storage;
        if (navigator.storage && navigator.storage.estimate) {
            try {
                const estimate = await navigator.storage.estimate();
                caps.total = Math.round((estimate.quota || 0) / (1024 * 1024));
                caps.available = Math.round(((estimate.quota || 0) - (estimate.usage || 0)) / (1024 * 1024));
                if (navigator.storage.persist) {
                    caps.persistent = await navigator.storage.persisted();
                }
            } catch (e) {
                logger.warn('Storage estimation failed:', e);
            }
        }
    }

    detectNetwork() {
        const caps = this.capabilities.network;
        caps.online = navigator.onLine;
        if (navigator.connection) {
            caps.effectiveType = navigator.connection.effectiveType || '4g';
            caps.downlink = navigator.connection.downlink || 10;
            caps.saveData = navigator.connection.saveData || false;
        }
    }

    async detectBattery() {
        const caps = this.capabilities.battery;
        if (navigator.getBattery) {
            try {
                const battery = await navigator.getBattery();
                caps.supported = true;
                caps.charging = battery.charging;
                caps.level = battery.level;

                battery.addEventListener('chargingchange', () => {
                    caps.charging = battery.charging;
                });
                battery.addEventListener('levelchange', () => {
                    caps.level = battery.level;
                });
            } catch (e) {
                logger.warn('Battery detection failed:', e);
            }
        }
    }

    detectFeatures() {
        const caps = this.capabilities.features;
        caps.sharedArrayBuffer = typeof SharedArrayBuffer !== 'undefined';
        caps.offscreenCanvas = typeof OffscreenCanvas !== 'undefined';
        caps.webWorkers = typeof Worker !== 'undefined';

        try {
            caps.wasmThreads = caps.sharedArrayBuffer &&
                typeof WebAssembly !== 'undefined' &&
                typeof WebAssembly.Memory === 'function';
        } catch (e) {
            caps.wasmThreads = false;
        }
        caps.wasmSIMD = typeof WebAssembly !== 'undefined';
    }

    calculateCapabilityTier() {
        const cpu = this.capabilities.cpu;
        const gpu = this.capabilities.gpu;
        const memory = this.capabilities.memory;
        const platform = this.capabilities.platform;
        const features = this.capabilities.features;

        let score = 0;

        score += Math.min(cpu.cores * 3, 24);
        if (cpu.estimatedSpeed === 'high') score += 6;
        else if (cpu.estimatedSpeed === 'medium') score += 3;

        if (gpu.webgpu) score += 15;
        else if (gpu.webgl2) score += 8;
        else if (gpu.webgl) score += 4;

        if (gpu.tier === 'high-end') score += 10;
        else if (gpu.tier === 'discrete') score += 6;
        else if (gpu.tier === 'integrated') score += 2;

        score += Math.min(memory.deviceMemory * 3, 24);
        if (memory.estimatedAvailable > 2000) score += 1;

        if (features.sharedArrayBuffer) score += 4;
        if (features.wasmThreads) score += 4;
        if (features.webWorkers) score += 2;

        if (platform.isMobile) score -= 15;
        else if (platform.isTablet) score -= 8;

        if (this.capabilities.battery.supported &&
            !this.capabilities.battery.charging &&
            this.capabilities.battery.level < 0.3) {
            score -= 10;
        }

        let tier, tierName, tierDescription;

        if (score >= 70) {
            tier = 1;
            tierName = 'High Performance';
            tierDescription = 'Optimal for large models and fast inference';
        } else if (score >= 45) {
            tier = 2;
            tierName = 'Balanced';
            tierDescription = 'Good performance with medium models';
        } else if (score >= 25) {
            tier = 3;
            tierName = 'Power Saver';
            tierDescription = 'Optimized for efficiency over speed';
        } else {
            tier = 4;
            tierName = 'Ultra Light';
            tierDescription = 'Minimal resource usage for constrained devices';
        }

        this.capabilities.tier = tier;
        this.capabilities.tierName = tierName;
        this.capabilities.tierDescription = tierDescription;

        return tier;
    }

    getAIConfig() {
        const now = Date.now();
        if (this.aiConfig._computed && (now - this.aiConfig._lastComputeTime) < this.aiConfig._cacheValidMs) {
            return this.aiConfig._computed;
        }

        this.aiConfig._computed = this.computeAIConfig();
        this.aiConfig._lastComputeTime = now;
        return this.aiConfig._computed;
    }

    computeAIConfig() {
        const tier = this.capabilities.detected ? this.capabilities.tier : 2;
        const cores = this.capabilities.cpu?.cores || 4;
        const memoryGB = this.capabilities.memory?.deviceMemory || 4;
        const hasWebGPU = this.capabilities.gpu?.webgpu || false;
        const isMobile = this.capabilities.platform?.deviceType === 'phone' ||
            this.capabilities.platform?.deviceType === 'tablet';
        const isLowPower = this.capabilities.battery?.supported &&
            !this.capabilities.battery?.charging &&
            (this.capabilities.battery?.level || 1) < 0.2;
        const isSlowNetwork = this.capabilities.network?.effectiveType === '2g' ||
            this.capabilities.network?.effectiveType === 'slow-2g';
        const isSingleThreadedWasm = typeof crossOriginIsolated !== 'undefined' ? !crossOriginIsolated : true;

        if (isSingleThreadedWasm && !this.aiConfig._singleThreadWarningShown) {
            logger.warn('[HardwareMonitor] Running in single-threaded WASM mode. AI will be slower.');
            this.aiConfig._singleThreadWarningShown = true;
        }

        return {
            timeouts: this._computeTimeouts(tier, cores, memoryGB, isMobile, isSingleThreadedWasm),
            modelLoading: this._computeModelLoading(tier, cores, memoryGB, isSlowNetwork, isSingleThreadedWasm),
            inference: this._computeInference(tier, cores, memoryGB, hasWebGPU, isMobile, isLowPower),
            cache: this._computeCache(tier, memoryGB, isMobile),
            queue: this._computeQueue(tier, cores),
            memory: this._computeMemory(tier, memoryGB, isMobile),
            retry: this._computeRetry(tier, isMobile),
            throttle: this._computeThrottle(tier, isMobile),
            meta: {
                tier,
                tierName: this.capabilities.tierName || 'Unknown',
                cores,
                memoryGB,
                hasWebGPU,
                isMobile,
                isLowPower,
                isSlowNetwork,
                isSingleThreadedWasm,
                computedAt: Date.now()
            }
        };
    }

    _computeTimeouts(tier, cores, memoryGB, isMobile, isSingleThreadedWasm) {
        const tierMultipliers = { 1: 1.0, 2: 1.5, 3: 2.2, 4: 3.0 };
        const tierMult = tierMultipliers[tier] || 1.5;
        const mobileMult = isMobile ? 1.3 : 1.0;
        const memoryMult = memoryGB < 4 ? 1.4 : (memoryGB < 8 ? 1.1 : 1.0);
        const coreMult = cores < 4 ? 1.3 : (cores < 8 ? 1.1 : 1.0);
        const singleThreadMult = isSingleThreadedWasm ? 3.0 : 1.0;
        const combinedMult = tierMult * mobileMult * Math.max(memoryMult, coreMult) * singleThreadMult;

        return {
            inference: {
                summarize: {
                    baseMs: Math.round(120000 * combinedMult),
                    perTokenMs: Math.round(150 * combinedMult)
                },
                findings: {
                    baseMs: Math.round(90000 * combinedMult),
                    perTokenMs: Math.round(150 * combinedMult)
                }
            },
            modelLoad: Math.round(300000 * combinedMult)
        };
    }

    _computeModelLoading(tier, cores, memoryGB, isSlowNetwork, isSingleThreadedWasm) {
        return {
            maxRetries: isSlowNetwork ? 5 : 3,
            timeoutMs: isSlowNetwork ? 600000 : 300000,
            chunkSize: isSlowNetwork ? 1024 * 1024 : 5 * 1024 * 1024
        };
    }

    _computeInference(tier, cores, memoryGB, hasWebGPU, isMobile, isLowPower) {
        return {
            maxTokens: isMobile ? 512 : 1024,
            temperature: 0.7,
            topP: 0.9
        };
    }

    _computeCache(tier, memoryGB, isMobile) {
        return {
            maxItems: isMobile ? 50 : 200,
            ttlMs: 3600000
        };
    }

    _computeQueue(tier, cores) {
        return {
            concurrency: Math.max(1, Math.floor(cores / 2))
        };
    }

    _computeMemory(tier, memoryGB, isMobile) {
        return {
            warningThreshold: memoryGB * 0.8 * 1024 * 1024 * 1024
        };
    }

    _computeRetry(tier, isMobile) {
        return {
            maxAttempts: 3,
            backoffMs: 1000
        };
    }

    _computeThrottle(tier, isMobile) {
        return {
            minIntervalMs: isMobile ? 500 : 100
        };
    }
}

// Singleton Instance
const hardwareMonitor = new HardwareMonitor();

// Global Exposure
if (typeof window !== 'undefined') {
    window.hardwareMonitor = hardwareMonitor;
    window.DeviceCapabilities = hardwareMonitor.capabilities; // Maintains API compatibility
    window.AILifecycleConfig = { // Compatibility support: wrapper
        get: () => hardwareMonitor.getAIConfig(),
        refresh: () => hardwareMonitor.getAIConfig()
    };
}

export default hardwareMonitor;
