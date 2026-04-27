// ===== AI Worker (Self-Contained Blob Worker) =====
// This code runs in a Web Worker thread, offloading AI operations from the main UI thread
// Supports both text-generation (LLM) and summarization (BART) pipelines

// Worker state
let pipeline = null;
let generator = null;
let summarizer = null; // Separate reference for summarization models
let modelId = null;
let modelTaskType = null; // 'text-generation' or 'summarization'
let isReady = false;
let transformersModule = null;
let aborted = false;

// Message handling
self.onmessage = async function(e) {
  const { id, type, payload } = e.data;
  
  try {
    switch (type) {
      case 'INIT':
        await handleInit(id, payload);
        break;
      case 'LOAD_MODEL':
        await handleLoadModel(id, payload);
        break;
      case 'GENERATE':
        await handleGenerate(id, payload);
        break;
      case 'CANCEL':
        handleCancel(id);
        break;
      case 'PING':
        sendMessage(id, 'PONG', { timestamp: Date.now() });
        break;
      case 'GET_STATUS':
        sendMessage(id, 'STATUS', getStatus());
        break;
      default:
        sendMessage(id, 'ERROR', { error: 'Unknown message type: ' + type });
    }
  } catch (error) {
    sendMessage(id, 'ERROR', { 
      error: error.message,
      stack: error.stack,
      type: type
    });
  }
};

// Send message back to main thread
function sendMessage(id, type, payload, transfer = []) {
  self.postMessage({ id, type, payload }, transfer);
}

// Initialize worker with Transformers.js
async function handleInit(id, payload) {
  sendMessage(id, 'PROGRESS', { phase: 'init', message: 'Loading Transformers.js library...' });
  
  try {
    // Dynamic import to local hardened version
    try {
      transformersModule = await import('../../../external_provider/huggingface-transformers/3.8.0/transformers.min.js');
    } catch (importError) {
      throw new Error(`Failed to load Transformers.js from local provider. Error: ${importError.message}`);
    }

    pipeline = transformersModule.pipeline;
    
    // Configure environment
    const env = transformersModule.env;
    env.allowLocalModels = false;  // Disable local model paths to prevent 404 errors
    env.allowRemoteModels = true;  // Always load from HuggingFace Hub
    env.useBrowserCache = true;    // Cache in browser for faster subsequent loads
    env.localModelPath = '';       // Clear any default local path
    
    // Configure threading based on device capabilities
    if (payload.threads && env.backends?.onnx?.wasm) {
      try {
        env.backends.onnx.wasm.numThreads = payload.threads;
      } catch (e) {
        console.warn('Failed to set threads, using default', e);
      }
    }
    
    isReady = true;
    sendMessage(id, 'READY', { 
      message: 'Transformers.js loaded successfully',
      version: '3.8.0'
    });
  } catch (error) {
    sendMessage(id, 'ERROR', { 
      error: 'Failed to load Transformers.js: ' + error.message,
      phase: 'init'
    });
  }
}

// Load AI model
async function handleLoadModel(id, payload) {
  if (!pipeline) {
    sendMessage(id, 'ERROR', { error: 'Worker not initialized. Call INIT first.' });
    return;
  }
  
  // Support both 'model' and 'repo' keys for flexibility
  let { model, repo, modelId: payloadModelId, quantization, streaming, device, taskType } = payload;
  const modelPath = repo || model || payloadModelId;
  
  if (!modelPath) {
    sendMessage(id, 'ERROR', { error: 'No model path provided.' });
    return;
  }
  
  // Determine task type (summarization for BART, text-generation for LLMs)
  const effectiveTaskType = taskType || 'text-generation';
  modelTaskType = effectiveTaskType;
  
  aborted = false;
  
  sendMessage(id, 'PROGRESS', { 
    phase: 'load', 
    message: `Starting ${effectiveTaskType} model download...`, 
    progress: 0 
  });
  
  const loadPipeline = async (useDevice) => {
    const pipelineConfig = {
      progress_callback: (progress) => {
        if (aborted) throw new Error('Operation cancelled');
        
        if (progress.status === 'progress') {
          const percent = Math.round(progress.progress);
          const loadedMB = (progress.loaded / 1024 / 1024).toFixed(1);
          const totalMB = (progress.total / 1024 / 1024).toFixed(1);
          sendMessage(id, 'PROGRESS', {
            phase: 'download',
            file: progress.file,
            loaded: progress.loaded,
            total: progress.total,
            percent: percent,
            message: progress.file + ': ' + loadedMB + 'MB / ' + totalMB + 'MB'
          });
        } else if (progress.status === 'initiate') {
          sendMessage(id, 'PROGRESS', {
            phase: 'download',
            message: 'Starting: ' + progress.file,
            progress: 0
          });
        } else if (progress.status === 'ready') {
          sendMessage(id, 'PROGRESS', {
            phase: 'download',
            message: 'Cached: ' + progress.file,
            progress: 100
          });
        } else if (progress.status === 'done') {
          sendMessage(id, 'PROGRESS', {
            phase: 'ready',
            message: 'Model loaded successfully',
            progress: 100
          });
        }
      }
    };
    
    // Add dtype/quantization only for text-generation models
    if (effectiveTaskType === 'text-generation') {
      pipelineConfig.dtype = quantization || 'q8';
      pipelineConfig.device = useDevice;
    } else if (effectiveTaskType === 'summarization') {
      // BART models use 'quantized' boolean instead of dtype string
      pipelineConfig.quantized = true;
    }
    
    return await pipeline(effectiveTaskType, modelPath, pipelineConfig);
  };

  try {
    // Explicitly dispose of existing models to free WebGPU/WASM memory
    // Critical for preventing 2041583456 WASM OOM and browser crashes when switching models
    if (generator && typeof generator.dispose === 'function') {
      try { await generator.dispose(); } catch (e) { console.warn("Error disposing generator:", e); }
    }
    if (summarizer && typeof summarizer.dispose === 'function') {
      try { await summarizer.dispose(); } catch (e) { console.warn("Error disposing summarizer:", e); }
    }
    
    // Clear references before downloading new
    generator = null;
    summarizer = null;

    try {
      // Try with requested device (defaulting to webgpu if supported)
      const loadedModel = await loadPipeline(device || 'webgpu');
      
      // Store in appropriate variable based on task type
      if (effectiveTaskType === 'summarization') {
        summarizer = loadedModel;
        generator = null; // Clear text-generation reference
      } else {
        generator = loadedModel;
        summarizer = null; // Clear summarization reference
      }
    } catch (error) {
      // Fallback to WASM if WebGPU fails
      if ((device === 'webgpu' || !device) && error.message) {
        console.warn('WebGPU load failed, falling back to WASM:', error);
        sendMessage(id, 'PROGRESS', { phase: 'load', message: 'WebGPU failed, falling back to CPU (WASM)...', progress: 0 });
        
        const loadedModel = await loadPipeline('wasm');
        
        if (effectiveTaskType === 'summarization') {
          summarizer = loadedModel;
          generator = null;
        } else {
          generator = loadedModel;
          summarizer = null;
        }
      } else {
        throw error;
      }
    }
    
    modelId = model;
    sendMessage(id, 'COMPLETE', { 
      success: true,
      model: model,
      taskType: effectiveTaskType,
      message: `${effectiveTaskType === 'summarization' ? 'Summarization' : 'Text generation'} model ready for inference`
    });
  } catch (error) {
    if (error.message && error.message.includes('2041583456')) {
       sendMessage(id, 'ERROR', { 
        error: 'WASM Memory Error (2041583456). Try reloading the page or using a smaller model.',
        phase: 'load',
        code: 'WASM_ERR'
      });
    } else if (error.message === 'Operation cancelled') {
      sendMessage(id, 'CANCELLED', { message: 'Model loading cancelled' });
    } else {
      sendMessage(id, 'ERROR', { 
        error: error.message,
        phase: 'load'
      });
    }
  }
}

// Generate text with streaming support
async function handleGenerate(id, payload) {
  // Check which model is loaded
  const activeModel = generator || summarizer;
  const isSummarization = !!summarizer && !generator;
  
  if (!activeModel) {
    sendMessage(id, 'ERROR', { error: 'Model not loaded' });
    return;
  }
  
  // Route to appropriate handler based on model type
  if (isSummarization) {
    await handleSummarization(id, payload);
  } else {
    await handleTextGeneration(id, payload);
  }
}

// Handle summarization for BART models
async function handleSummarization(id, payload) {
  const {
    prompt, // Input text to summarize
    maxLength = 500,
    minLength = 30,
    doSample = false
  } = payload;
  
  aborted = false;
  const startTime = Date.now();
  
  sendMessage(id, 'PROGRESS', { phase: 'generate', message: 'Generating summary with BART...' });
  
  try {
    const genConfig = {
      max_length: maxLength,
      min_length: minLength,
      do_sample: doSample
    };
    
    // BART summarization doesn't support streaming - single call
    const result = await summarizer(prompt, genConfig);
    
    if (aborted) {
      sendMessage(id, 'CANCELLED', { message: 'Summarization cancelled' });
      return;
    }
    
    // Extract summary text from result
    const output = result?.[0]?.summary_text || result?.summary_text || result;
    const totalTime = (Date.now() - startTime) / 1000;
    
    sendMessage(id, 'COMPLETE', {
      output: output,
      tokensGenerated: output.split(/\s+/).length,
      totalTime: totalTime.toFixed(2),
      taskType: 'summarization'
    });
    
  } catch (error) {
    if (error.message === 'Operation cancelled') {
      sendMessage(id, 'CANCELLED', { message: 'Summarization cancelled' });
    } else {
      sendMessage(id, 'ERROR', {
        error: error.message,
        phase: 'generate',
        taskType: 'summarization'
      });
    }
  }
}

// Handle text generation for LLM models (SmolLM2, Qwen, Gemma, etc.)
async function handleTextGeneration(id, payload) {
  
  const { 
    prompt, 
    maxTokens = 300,
    temperature = 0.3,
    topP = 0.9,
    doSample = true,
    repetitionPenalty = 1.2,
    streaming = true,
    stopTokens = [],
    eosTokenId = null, // CRITICAL: Token ID for proper stopping
    modelFamily = 'default'
  } = payload;
  
  aborted = false;
  let tokensGenerated = 0;
  let fullOutput = '';
  const startTime = Date.now();
  
  sendMessage(id, 'PROGRESS', { phase: 'generate', message: `Starting generation (${modelFamily})...` });
  
  try {
    const genConfig = {
      max_new_tokens: maxTokens,
      do_sample: doSample,
      temperature: temperature,
      top_p: topP,
      repetition_penalty: repetitionPenalty,
      return_full_text: false
    };
    
    // CRITICAL: Set eos_token_id for proper generation termination
    // This tells Transformers.js when to stop generating
    if (eosTokenId !== null && eosTokenId !== undefined) {
      genConfig.eos_token_id = eosTokenId;
    }
    
    // String-based stop tokens are kept as backup for post-processing
    // but eos_token_id is the primary termination mechanism
    
    // Helper to check for stop sequences in text
    const containsStopToken = (text) => {
      if (!stopTokens || stopTokens.length === 0) return { found: false, index: -1, token: null };
      for (const token of stopTokens) {
        const idx = text.indexOf(token);
        if (idx !== -1) {
          return { found: true, index: idx, token: token };
        }
      }
      return { found: false, index: -1, token: null };
    };
    
    // Helper to truncate at stop token
    const truncateAtStopToken = (text) => {
      const check = containsStopToken(text);
      if (check.found) {
        return text.substring(0, check.index);
      }
      return text;
    };
    
    let stoppedEarly = false;
    
    // Add streaming callback if enabled
    if (streaming) {
      genConfig.callback_function = (output) => {
        if (aborted || stoppedEarly) throw new Error('Operation cancelled');
        
        if (output && output[0] && output[0].generated_text !== undefined) {
          const currentText = output[0].generated_text;
          const newToken = currentText.slice(fullOutput.length);
          fullOutput = currentText;
          
          // Check for stop tokens (e.g., <end_of_turn> for Gemma)
          const stopCheck = containsStopToken(fullOutput);
          if (stopCheck.found) {
            fullOutput = fullOutput.substring(0, stopCheck.index);
            stoppedEarly = true;
            throw new Error('Operation cancelled'); // Stop generation cleanly
          }
          
          if (newToken) {
            tokensGenerated++;
            const elapsedSec = (Date.now() - startTime) / 1000;
            const tokensPerSecond = tokensGenerated / elapsedSec;
            
            sendMessage(id, 'TOKEN', {
              token: newToken,
              fullText: fullOutput,
              tokensGenerated: tokensGenerated,
              tokensPerSecond: tokensPerSecond.toFixed(1),
              done: false
            });
          }
        }
      };
    }
    
    // Periodically check abort flag
    const checkAbort = setInterval(() => {
      if (aborted) {
        clearInterval(checkAbort);
      }
    }, 100);
    
    const result = await generator(prompt, genConfig);
    clearInterval(checkAbort);
    
    if (aborted && !stoppedEarly) {
      sendMessage(id, 'CANCELLED', { 
        partialOutput: fullOutput,
        tokensGenerated: tokensGenerated 
      });
      return;
    }
    
    // Get output - use fullOutput if we stopped early, otherwise use result
    let output = stoppedEarly ? fullOutput : result[0].generated_text;
    
    // Final cleanup: truncate at any remaining stop tokens
    output = truncateAtStopToken(output);
    
    const totalTime = (Date.now() - startTime) / 1000;
    
    sendMessage(id, 'COMPLETE', {
      output: output,
      tokensGenerated: tokensGenerated || output.split(/\s+/).length,
      totalTime: totalTime.toFixed(2),
      tokensPerSecond: (tokensGenerated / totalTime).toFixed(1),
      stoppedAtToken: stoppedEarly
    });
    
  } catch (error) {
    // If we stopped early due to finding a stop token, return success with truncated output
    if (stoppedEarly) {
      const totalTime = (Date.now() - startTime) / 1000;
      sendMessage(id, 'COMPLETE', {
        output: truncateAtStopToken(fullOutput),
        tokensGenerated: tokensGenerated,
        totalTime: totalTime.toFixed(2),
        tokensPerSecond: (tokensGenerated / totalTime).toFixed(1),
        stoppedAtToken: true
      });
      return;
    }
    
    if (error.message === 'Operation cancelled') {
      sendMessage(id, 'CANCELLED', { 
        partialOutput: fullOutput,
        tokensGenerated: tokensGenerated 
      });
    } else {
      sendMessage(id, 'ERROR', { 
        error: error.message,
        phase: 'generate'
      });
    }
  }
}

// Handle cancellation
function handleCancel(id) {
  aborted = true;
  sendMessage(id, 'ACK', { message: 'Cancellation requested' });
}

// Get worker status
function getStatus() {
  const hasModel = !!generator || !!summarizer;
  const taskType = summarizer ? 'summarization' : (generator ? 'text-generation' : null);
  
  return {
    isReady: isReady,
    modelLoaded: hasModel,
    modelId: modelId,
    taskType: taskType,
    pipelineType: taskType === 'summarization' ? 'bart' : 'llm',
    timestamp: Date.now()
  };
}

// Worker error handler
self.onerror = function(error) {
  console.error('[AI Worker Error]', error);
  self.postMessage({ 
    id: 'error', 
    type: 'WORKER_ERROR', 
    payload: { error: error.message || 'Unknown worker error' }
  });
};
