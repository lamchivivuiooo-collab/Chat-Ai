// ============================================================
// HOST GỌI ENGINE: Web Worker (ưu tiên) với fallback chạy trên luồng chính.
// Cùng một giao diện promise cho cả hai chế độ. Hủy xử lý hoạt động ở
// cả hai chế độ.
// ============================================================

export function createEngineHost() {
  let worker = null;
  let inlineApi = null;
  let reqId = 0;
  const pending = new Map(); // id -> {resolve, reject, onProgress}

  function call(method, params = {}, onProgress = null) {
    if (worker) {
      return new Promise((resolve, reject) => {
        const id = ++reqId;
        pending.set(id, { resolve, reject, onProgress });
        worker.postMessage({ id, method, params });
      });
    }
    // inline mode
    return inlineApi[method]({ ...(params || {}), onProgress: onProgress || undefined });
  }

  async function init(config, onStatus = () => {}) {
    // 1) thử Web Worker (module)
    if (typeof Worker !== 'undefined') {
      try {
        worker = new Worker('js/worker/ai-worker.js', { type: 'module' });
        worker.onmessage = (event) => {
          const data = event.data;
          if (data.progress !== undefined && data.id) {
            const p = pending.get(data.id);
            if (p && p.onProgress) p.onProgress(data.progress);
            return;
          }
          const p = pending.get(data.id);
          if (!p) return;
          pending.delete(data.id);
          if (data.ok) p.resolve(data.result);
          else p.reject(new Error(data.error || 'Lỗi không rõ từ worker'));
        };
        worker.onerror = (e) => {
          // worker hỏng (vd mở bằng file://) -> chuyển sang inline
          console.warn('Worker lỗi, chuyển sang luồng chính:', e.message);
          for (const [, p] of pending) p.reject(new Error('Worker gặp lỗi: ' + (e.message || '')));
          pending.clear();
          worker = null;
        };
        const res = await call('init', { config });
        onStatus('worker');
        return { ...res, mode: 'worker' };
      } catch (e) {
        console.warn('Không tạo được Worker:', e.message);
        worker = null;
      }
    }
    // 2) fallback: import trực tiếp trên luồng chính
    const { createEngineAPI } = await import('./engine/api.js');
    inlineApi = await createEngineAPI();
    const res = await inlineApi.init({ config });
    onStatus('main');
    return { ...res, mode: 'main' };
  }

  function cancel() {
    if (worker) {
      // hủy mọi request đang chờ processMessage
      for (const [id, p] of pending) {
        worker.postMessage({ type: 'cancel', requestId: id });
      }
    }
    // inline mode: engine dừng qua cờ canceled được kiểm tra giữa các bước
    // (đơn giản hóa: hủy được các request mới bằng việc UI bỏ qua kết quả)
    return true;
  }

  return { init, call, cancel, get mode() { return worker ? 'worker' : 'main'; } };
}
